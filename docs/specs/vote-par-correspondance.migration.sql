-- Vote par correspondance aux AG (spec docs/specs/vote-par-correspondance.md, ADR 0001).
-- Migration additive : aucune policy ni colonne existante n'est modifiée ou supprimée.

-- 1. Données ---------------------------------------------------------------

alter table public.resolutions
  add column if not exists amendee_en_seance boolean not null default false;

create table if not exists public.votes_correspondance (
  id uuid primary key default gen_random_uuid(),
  resolution_id uuid not null references public.resolutions(id) on delete cascade,
  assemblee_id uuid not null references public.assemblees(id) on delete cascade,
  coproprietaire_id uuid not null references public.coproprietaires(id) on delete cascade,
  choix text not null check (choix in ('pour', 'contre', 'abstention')),
  tantiemes integer not null check (tantiemes > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (resolution_id, coproprietaire_id)
);

create index if not exists votes_correspondance_assemblee_idx on public.votes_correspondance (assemblee_id);
create index if not exists votes_correspondance_coproprietaire_idx on public.votes_correspondance (coproprietaire_id);

alter table public.votes_correspondance enable row level security;

-- 2. Lecture (RLS) ---------------------------------------------------------

create policy "votes_correspondance_select_self" on public.votes_correspondance
  for select to authenticated
  using (coproprietaire_id = get_user_coproprietaire_id());

create policy "votes_correspondance_select_cabinet" on public.votes_correspondance
  for select to authenticated
  using (exists (
    select 1 from assemblees a join coproprietes c on c.id = a.copropriete_id
    where a.id = votes_correspondance.assemblee_id and c.cabinet_id = get_user_cabinet_id()
  ));
-- Aucune policy insert/update/delete : toute écriture passe par voter_par_correspondance.

create policy "assemblees_select_resident" on public.assemblees
  for select to authenticated
  using (copropriete_id = get_user_copropriete_id() and statut in ('planifiee', 'en_cours', 'terminee'));

create policy "assemblees_select_cabinet" on public.assemblees
  for select to authenticated
  using (exists (
    select 1 from coproprietes c
    where c.id = assemblees.copropriete_id and c.cabinet_id = get_user_cabinet_id()
  ));

create policy "resolutions_select_resident" on public.resolutions
  for select to authenticated
  using (exists (
    select 1 from assemblees a
    where a.id = resolutions.assemblee_id
      and a.copropriete_id = get_user_copropriete_id()
      and a.statut in ('planifiee', 'en_cours', 'terminee')
  ));

create policy "resolutions_select_cabinet" on public.resolutions
  for select to authenticated
  using (exists (
    select 1 from assemblees a join coproprietes c on c.id = a.copropriete_id
    where a.id = resolutions.assemblee_id and c.cabinet_id = get_user_cabinet_id()
  ));

-- 3. Fonctions -------------------------------------------------------------

-- Trois jours francs avant la séance : fin du 4e jour calendaire avant l'AG, heure de Paris.
create or replace function public.cloture_vote(p_date_assemblee date)
returns timestamptz
language sql
stable
set search_path to 'public'
as $$
  select ((p_date_assemblee - 4) + time '23:59:59') at time zone 'Europe/Paris';
$$;

create or replace function public.voter_par_correspondance(p_resolution_id uuid, p_choix text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_copro coproprietaires%rowtype;
  v_res resolutions%rowtype;
  v_ag assemblees%rowtype;
  v_vote votes_correspondance%rowtype;
begin
  if p_choix is null or p_choix not in ('pour', 'contre', 'abstention') then
    raise exception 'choix_invalide';
  end if;

  select * into v_copro from coproprietaires where auth_user_id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'non_votant');
  end if;

  select * into v_res from resolutions where id = p_resolution_id;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'hors_copropriete');
  end if;

  select * into v_ag from assemblees where id = v_res.assemblee_id;
  if v_ag.copropriete_id is distinct from v_copro.copropriete_id then
    return jsonb_build_object('ok', false, 'erreur', 'hors_copropriete');
  end if;

  if v_ag.statut is distinct from 'planifiee' or coalesce(v_ag.convocations_envoyees, false) = false then
    return jsonb_build_object('ok', false, 'erreur', 'vote_non_ouvert');
  end if;

  if now() > cloture_vote(v_ag.date_assemblee) then
    return jsonb_build_object('ok', false, 'erreur', 'vote_clos');
  end if;

  if exists (
    select 1 from procurations p
    where p.assemblee_id = v_ag.id and p.mandant_id = v_copro.id and coalesce(p.validee, false)
  ) then
    return jsonb_build_object('ok', false, 'erreur', 'represente');
  end if;

  if coalesce(v_copro.tantiemes, 0) <= 0 then
    return jsonb_build_object('ok', false, 'erreur', 'tantiemes_absents');
  end if;

  insert into votes_correspondance (resolution_id, assemblee_id, coproprietaire_id, choix, tantiemes)
  values (v_res.id, v_ag.id, v_copro.id, p_choix, v_copro.tantiemes)
  on conflict (resolution_id, coproprietaire_id)
  do update set choix = excluded.choix, tantiemes = excluded.tantiemes, updated_at = now()
  returning * into v_vote;

  return jsonb_build_object('ok', true, 'vote', jsonb_build_object(
    'resolution_id', v_vote.resolution_id,
    'choix', v_vote.choix,
    'tantiemes', v_vote.tantiemes,
    'updated_at', v_vote.updated_at
  ));
end;
$$;

create or replace function public.etat_vote_ag(p_assemblee_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_ag assemblees%rowtype;
  v_copro coproprietaires%rowtype;
  v_votant boolean := false;
  v_cloture timestamptz;
  v_statut text;
  v_represente text;
  v_votes jsonb := '[]'::jsonb;
begin
  select * into v_ag from assemblees where id = p_assemblee_id;
  if not found or v_ag.copropriete_id is distinct from get_user_copropriete_id() then
    raise exception 'non_autorise';
  end if;

  select * into v_copro from coproprietaires
  where auth_user_id = auth.uid() and copropriete_id = v_ag.copropriete_id;
  v_votant := found;

  v_cloture := cloture_vote(v_ag.date_assemblee);
  v_statut := case
    when v_ag.statut in ('en_cours', 'terminee') or now() > v_cloture then 'clos'
    when v_ag.statut = 'planifiee' and coalesce(v_ag.convocations_envoyees, false) then 'ouvert'
    else 'pas_ouvert'
  end;

  if v_votant then
    select trim(coalesce(m.prenom, '') || ' ' || m.nom) into v_represente
    from procurations p join coproprietaires m on m.id = p.mandataire_id
    where p.assemblee_id = v_ag.id and p.mandant_id = v_copro.id and coalesce(p.validee, false)
    limit 1;

    select coalesce(jsonb_agg(jsonb_build_object(
      'resolution_id', v.resolution_id,
      'choix', v.choix,
      'non_pris_en_compte', r.amendee_en_seance
    )), '[]'::jsonb) into v_votes
    from votes_correspondance v join resolutions r on r.id = v.resolution_id
    where v.assemblee_id = v_ag.id and v.coproprietaire_id = v_copro.id;
  end if;

  return jsonb_build_object(
    'votant', v_votant,
    'tantiemes', case when v_votant then v_copro.tantiemes else null end,
    'ouvert', v_statut = 'ouvert',
    'statut', v_statut,
    'cloture', v_cloture,
    'represente_par', v_represente,
    'votes', v_votes
  );
end;
$$;

create or replace function public.marquer_resolution_amendee(p_resolution_id uuid, p_amendee boolean)
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if not exists (
    select 1 from resolutions r
    join assemblees a on a.id = r.assemblee_id
    join coproprietes c on c.id = a.copropriete_id
    where r.id = p_resolution_id and c.cabinet_id is not null and c.cabinet_id = get_user_cabinet_id()
  ) then
    raise exception 'non_autorise';
  end if;

  update resolutions set amendee_en_seance = coalesce(p_amendee, false), updated_at = now()
  where id = p_resolution_id;
end;
$$;

create or replace function public.recap_votes_ag(p_assemblee_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if not exists (
    select 1 from assemblees a join coproprietes c on c.id = a.copropriete_id
    where a.id = p_assemblee_id and c.cabinet_id is not null and c.cabinet_id = get_user_cabinet_id()
  ) then
    raise exception 'non_autorise';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'resolution_id', r.id,
      'amendee_en_seance', r.amendee_en_seance,
      'totaux', t.totaux,
      'votes', l.votes
    ) order by r.numero)
    from resolutions r
    cross join lateral (
      select jsonb_build_object(
        'pour', jsonb_build_object(
          'votes', count(*) filter (where v.choix = 'pour'),
          'tantiemes', coalesce(sum(v.tantiemes) filter (where v.choix = 'pour'), 0)),
        'contre', jsonb_build_object(
          'votes', count(*) filter (where v.choix = 'contre'),
          'tantiemes', coalesce(sum(v.tantiemes) filter (where v.choix = 'contre'), 0)),
        'abstention', jsonb_build_object(
          'votes', count(*) filter (where v.choix = 'abstention'),
          'tantiemes', coalesce(sum(v.tantiemes) filter (where v.choix = 'abstention'), 0))
      ) as totaux
      from votes_correspondance v where v.resolution_id = r.id
    ) t
    cross join lateral (
      select coalesce(jsonb_agg(jsonb_build_object(
        'coproprietaire', trim(coalesce(cp.prenom, '') || ' ' || cp.nom),
        'choix', v.choix,
        'tantiemes', v.tantiemes,
        'updated_at', v.updated_at
      ) order by cp.nom), '[]'::jsonb) as votes
      from votes_correspondance v join coproprietaires cp on cp.id = v.coproprietaire_id
      where v.resolution_id = r.id
    ) l
    where r.assemblee_id = p_assemblee_id
  ), '[]'::jsonb);
end;
$$;

-- 4. Protection des votes en cours (OQ-3) ---------------------------------

create or replace function public.empecher_suppression_votant()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if exists (
    select 1 from votes_correspondance v join assemblees a on a.id = v.assemblee_id
    where v.coproprietaire_id = old.id and a.statut not in ('terminee', 'annulee')
  ) then
    raise exception 'Ce copropriétaire a voté par correspondance à une AG qui n''est pas terminée : suppression impossible avant la fin de l''AG.';
  end if;
  return old;
end;
$$;

create trigger empecher_suppression_votant
  before delete on public.coproprietaires
  for each row execute function public.empecher_suppression_votant();

-- 5. Droits d'exécution ----------------------------------------------------

revoke execute on function public.voter_par_correspondance(uuid, text) from public, anon;
revoke execute on function public.etat_vote_ag(uuid) from public, anon;
revoke execute on function public.marquer_resolution_amendee(uuid, boolean) from public, anon;
revoke execute on function public.recap_votes_ag(uuid) from public, anon;
revoke execute on function public.empecher_suppression_votant() from public, anon, authenticated;
grant execute on function public.voter_par_correspondance(uuid, text) to authenticated;
grant execute on function public.etat_vote_ag(uuid) to authenticated;
grant execute on function public.marquer_resolution_amendee(uuid, boolean) to authenticated;
grant execute on function public.recap_votes_ag(uuid) to authenticated;
grant execute on function public.cloture_vote(date) to authenticated;
