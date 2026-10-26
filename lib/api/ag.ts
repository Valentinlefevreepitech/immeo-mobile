import { supabase } from '@/lib/supabase';
import type { ChoixVote, ErreurVote, StatutVote } from '@/lib/ag';
import type { Database } from '@/types/database';

type AssembleeRow = Database['public']['Tables']['assemblees']['Row'];
type ResolutionRow = Database['public']['Tables']['resolutions']['Row'];
type DocumentRow = Database['public']['Tables']['documents']['Row'];

export type Assemblee = Pick<
  AssembleeRow,
  | 'id'
  | 'titre'
  | 'type'
  | 'date_assemblee'
  | 'heure'
  | 'lieu'
  | 'statut'
  | 'convocations_envoyees'
  | 'convocation_url'
  | 'pv_url'
>;

export type Resolution = Pick<
  ResolutionRow,
  'id' | 'numero' | 'titre' | 'description' | 'majorite_requise' | 'resultat' | 'amendee_en_seance'
>;

export type DocumentAg = Pick<DocumentRow, 'id' | 'nom' | 'date_document' | 'file_url'>;

export type EtatVoteAg = {
  votant: boolean;
  tantiemes: number | null;
  ouvert: boolean;
  statut: StatutVote;
  cloture: string;
  represente_par: string | null;
  votes: { resolution_id: string; choix: ChoixVote; non_pris_en_compte: boolean }[];
};

export type VoterResult =
  | {
      ok: true;
      vote: { resolution_id: string; choix: ChoixVote; tantiemes: number; updated_at: string };
    }
  | { ok: false; erreur: ErreurVote };

export type RecapVotesAg = {
  resolution_id: string;
  amendee_en_seance: boolean;
  totaux: Record<ChoixVote, { votes: number; tantiemes: number }>;
  votes: { coproprietaire: string; choix: ChoixVote; tantiemes: number; updated_at: string }[];
}[];

function client() {
  if (!supabase) throw new Error('Supabase non disponible');
  return supabase;
}

/**
 * AG visibles pour l'utilisateur (RLS : brouillons et annulées exclues pour les
 * résidents). On retient la prochaine AG à venir, sinon la dernière terminée.
 */
export async function fetchAssembleeCourante(
  coproprieteId: string | null,
): Promise<Assemblee | null> {
  let query = client()
    .from('assemblees')
    .select(
      'id, titre, type, date_assemblee, heure, lieu, statut, convocations_envoyees, convocation_url, pv_url',
    )
    .in('statut', ['planifiee', 'en_cours', 'terminee'])
    .order('date_assemblee', { ascending: true });
  if (coproprieteId) query = query.eq('copropriete_id', coproprieteId);
  const { data, error } = await query;
  if (error) throw error;
  return choisirAssembleeCourante(data);
}

export function choisirAssembleeCourante(ags: Assemblee[]): Assemblee | null {
  const aVenir = ags.find((ag) => ag.statut === 'planifiee' || ag.statut === 'en_cours');
  if (aVenir) return aVenir;
  const terminees = ags.filter((ag) => ag.statut === 'terminee');
  return terminees.length > 0 ? terminees[terminees.length - 1] : null;
}

export async function fetchResolutions(assembleeId: string): Promise<Resolution[]> {
  const { data, error } = await client()
    .from('resolutions')
    .select('id, numero, titre, description, majorite_requise, resultat, amendee_en_seance')
    .eq('assemblee_id', assembleeId)
    .order('numero', { ascending: true });
  if (error) throw error;
  return data;
}

export async function fetchDocumentsAg(assembleeId: string): Promise<DocumentAg[]> {
  const { data, error } = await client()
    .from('documents')
    .select('id, nom, date_document, file_url')
    .eq('assemblee_id', assembleeId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

export async function fetchEtatVote(assembleeId: string): Promise<EtatVoteAg> {
  const { data, error } = await client().rpc('etat_vote_ag', { p_assemblee_id: assembleeId });
  if (error) throw error;
  return data as unknown as EtatVoteAg;
}

export async function voter(resolutionId: string, choix: ChoixVote): Promise<VoterResult> {
  const { data, error } = await client().rpc('voter_par_correspondance', {
    p_resolution_id: resolutionId,
    p_choix: choix,
  });
  if (error) throw error;
  return data as unknown as VoterResult;
}

export async function fetchRecapVotes(assembleeId: string): Promise<RecapVotesAg> {
  const { data, error } = await client().rpc('recap_votes_ag', { p_assemblee_id: assembleeId });
  if (error) throw error;
  return data as unknown as RecapVotesAg;
}

export async function marquerAmendee(resolutionId: string, amendee: boolean): Promise<void> {
  const { error } = await client().rpc('marquer_resolution_amendee', {
    p_resolution_id: resolutionId,
    p_amendee: amendee,
  });
  if (error) throw error;
}
