# Spec — Vote par correspondance aux AG

| | |
|---|---|
| **Statut** | Approved (26 octobre 2026) |
| **Auteur** | Claude Code, à partir du cadrage avec Valentin Lefevre |
| **Date** | 26 octobre 2026 |
| **Relecteurs** | Valentin Lefevre ; syndic pour les points juridiques marqués « à confirmer » |
| **Glossaire** | [CONTEXT.md](../../CONTEXT.md) |
| **Décisions liées** | [ADR 0001](../adr/0001-votes-par-correspondance-separes-des-totaux-de-seance.md) |

Les mots-clés MUST, MUST NOT, SHOULD et MAY suivent la RFC 2119.

---

## 1. Context

L'écran AG d'Imméo (`app/(app)/ag.tsx`) affiche aujourd'hui un bloc de vote factice : une seule résolution codée en dur, trois boutons Pour / Contre / Abstention qui ne sont envoyés nulle part, et un badge « BIENTÔT ». Les données de l'écran viennent de `fixtures/ag.ts`.

La base Supabase partagée contient déjà les assemblées (`assemblees`), leurs résolutions (`resolutions`) et les procurations (`procurations`), gérées par le cabinet depuis l'application de gestion. Il n'existe aucune table pour enregistrer le vote d'un copropriétaire, et les résidents n'ont aucun droit de lecture sur ces tables (policies réservées au staff).

Le cadrage du 26 octobre 2026 a fixé le périmètre de la v1 : un **Vote par correspondance** numérique avant la séance, qui remplace le formulaire papier de l'article 17-1 A de la loi du 10 juillet 1965. Les votes sont stockés un par un et ne sont jamais ajoutés automatiquement aux totaux de séance (ADR 0001).

## 2. Functional Requirements

### Consultation

- **FR-1** — L'app MUST afficher à tout résident rattaché (locataire ou copropriétaire) les AG de sa copropriété dont le statut est `planifiee`, `en_cours` ou `terminee`, avec leur date, heure, lieu et la liste de leurs résolutions triées par `numero`.
- **FR-2** — L'app MUST NOT afficher les AG au statut `brouillon` ou `annulee` aux résidents.
- **FR-3** — Pour chaque AG `planifiee`, l'app MUST afficher l'état du vote : « pas encore ouvert », « ouvert jusqu'au [date de **Clôture du vote**] » ou « clôturé ».

### Vote

- **FR-4** — Un **Votant** MUST pouvoir choisir Pour, Contre ou Abstention sur chaque résolution d'une AG dont le vote est ouvert.
- **FR-5** — Le vote est ouvert MUST si et seulement si : l'AG a le statut `planifiee`, `convocations_envoyees = true`, et l'heure serveur est antérieure ou égale à la **Clôture du vote**.
- **FR-6** — La **Clôture du vote** MUST être calculée par la base comme le jour `date_assemblee - 4` à 23:59:59, heure de Paris (`Europe/Paris`), soit trois jours francs avant la séance.
- **FR-7** — Un **Votant** MUST pouvoir modifier son choix sur une résolution tant que le vote est ouvert ; seul le dernier choix est conservé.
- **FR-8** — Chaque vote MUST être pondéré par les **Tantièmes** de la fiche du **Votant** au moment du dernier enregistrement (valeur copiée dans le vote).
- **FR-9** — L'enregistrement d'un vote MUST passer par une fonction serveur qui vérifie l'identité, la copropriété, la fenêtre de vote et l'absence de **Procuration**. L'app MUST NOT pouvoir écrire directement dans la table des votes.
- **FR-10** — Un locataire, un gestionnaire ou un compte non rattaché MUST NOT pouvoir voter ; l'app MUST NOT leur afficher les contrôles de vote.

### Procurations

- **FR-11** — Si une **Procuration** validée (`validee = true`) existe pour le **Votant** comme mandant sur une AG, l'app MUST afficher « Vous êtes représenté par [prénom nom du mandataire] » et MUST NOT permettre de voter sur cette AG. La fonction serveur MUST refuser le vote.
- **FR-12** — Une **Procuration** validée après qu'un **Vote par correspondance** a été émis MUST NOT supprimer ni modifier ce vote. *(Règle à confirmer avec le syndic, décret du 17 mars 1967, art. 9 bis.)*

### Visibilité

- **FR-13** — Un **Votant** MUST voir son propre choix sur chaque résolution, et MUST NOT voir le choix d'un autre copropriétaire ni de total partiel avant ou pendant l'AG.
- **FR-14** — Un gestionnaire, membre du cabinet de la copropriété, MUST pouvoir lire chaque vote nominativement (copropriétaire, choix, tantièmes, date du dernier enregistrement).
- **FR-15** — L'app SHOULD proposer au gestionnaire un récapitulatif par résolution : nombre de votes et somme des tantièmes pour chaque choix, et la liste nominative.
- **FR-16** — Après l'AG, l'app MUST afficher à tous les résidents le résultat de chaque résolution (`resultat` : adoptée, rejetée, reportée) quand le cabinet l'a renseigné.

### Résolution amendée

- **FR-17** — Un gestionnaire MUST pouvoir marquer une résolution comme **Résolution amendée** (et annuler ce marquage).
- **FR-18** — Pour une **Résolution amendée**, l'app MUST afficher les votes par correspondance concernés comme « Non pris en compte (résolution amendée en séance) », au **Votant** comme dans le récapitulatif du gestionnaire. Les votes MUST rester stockés sans modification.

### Intégrité

- **FR-19** — L'app MUST NOT écrire dans `resolutions.votes_pour`, `votes_contre`, `abstentions`, `tantiemes_pour` ni `tantiemes_contre` (ADR 0001).

## 3. Non-Functional Requirements

- **NFR-1 (sécurité)** — Toutes les règles de FR-5, FR-9, FR-10 et FR-11 MUST être appliquées côté base (fonction `SECURITY DEFINER` et policies RLS). L'app ne fait qu'afficher ; un client modifié MUST NOT pouvoir voter hors fenêtre, pour un autre copropriétaire, ou sur une autre copropriété.
- **NFR-2 (sécurité)** — Les policies existantes de l'application de gestion MUST NOT être modifiées ni supprimées ; la migration est uniquement additive.
- **NFR-3 (temps)** — L'heure de référence MUST être l'heure du serveur Postgres (`now()`), jamais celle du téléphone.
- **NFR-4 (performance)** — L'enregistrement d'un vote SHOULD répondre en moins de 1 s (p95) sur une connexion 4G ; le chargement de l'écran AG SHOULD afficher les résolutions en moins de 2 s.
- **NFR-5 (fiabilité)** — L'app MUST NOT afficher un vote comme enregistré tant que la fonction serveur n'a pas confirmé. En cas d'échec réseau, l'app MUST afficher une erreur et garder l'ancien choix affiché.
- **NFR-6 (accessibilité)** — Les trois choix MUST être exposés comme un groupe radio (`role="radiogroup"`, `role="radio"`, `aria-checked`) avec des libellés lisibles par un lecteur d'écran, et le contraste MUST respecter WCAG AA en thème clair et sombre.
- **NFR-7 (traçabilité)** — Chaque vote MUST conserver `created_at` et `updated_at`.

## 4. Acceptance Criteria

- **AC-1** (FR-1, FR-2) — **Given** une copropriété avec une AG `planifiee` et une AG `brouillon`, **When** un locataire de cette copropriété ouvre l'écran AG, **Then** il voit l'AG planifiée avec ses résolutions dans l'ordre des numéros, et ne voit pas l'AG en brouillon.
- **AC-2** (FR-3, FR-5) — **Given** une AG `planifiee` avec `convocations_envoyees = false`, **When** un copropriétaire ouvre l'écran AG, **Then** il voit « Vote pas encore ouvert » et aucun contrôle de vote actif.
- **AC-3** (FR-4, FR-5, FR-6) — **Given** une AG le jeudi 15 avril, convocation envoyée, et l'heure serveur le samedi 10 avril à 12:00 (Paris), **When** le copropriétaire choisit « Pour » sur la résolution n°4, **Then** le vote est enregistré avec le choix `pour` et l'écran affiche « Vote ouvert jusqu'au dimanche 11 avril, 23 h 59 ».
- **AC-4** (FR-6) — **Given** la même AG et l'heure serveur le lundi 12 avril à 00:00:01 (Paris), **When** le copropriétaire tente de voter, **Then** la fonction serveur refuse avec le code `vote_clos` et l'écran affiche « Vote clôturé ».
- **AC-5** (FR-7) — **Given** un vote `pour` enregistré sur une résolution et le vote ouvert, **When** le copropriétaire choisit « Contre », **Then** il n'existe qu'un seul vote pour ce copropriétaire et cette résolution, avec le choix `contre` et un `updated_at` mis à jour.
- **AC-6** (FR-8) — **Given** un copropriétaire avec 250 tantièmes, **When** il vote, **Then** le vote enregistré porte `tantiemes = 250`.
- **AC-7** (FR-9, NFR-1) — **Given** un copropriétaire connecté, **When** il tente un `insert` ou `update` direct sur la table des votes via l'API Supabase, **Then** l'opération est refusée par RLS.
- **AC-8** (FR-9, NFR-1) — **Given** un copropriétaire de la copropriété A, **When** il appelle la fonction de vote avec une résolution de la copropriété B, **Then** la fonction refuse avec le code `hors_copropriete`.
- **AC-9** (FR-10) — **Given** un locataire connecté, **When** il ouvre l'écran AG, **Then** aucun contrôle de vote n'est affiché ; **And** s'il appelle la fonction de vote, elle refuse avec le code `non_votant`.
- **AC-10** (FR-11) — **Given** une procuration validée où le copropriétaire est mandant pour l'AG, **When** il ouvre l'écran AG, **Then** il voit « Vous êtes représenté par [mandataire] » et aucun contrôle de vote ; **And** la fonction de vote refuse avec le code `represente`.
- **AC-11** (FR-12) — **Given** un vote `pour` déjà enregistré, **When** le cabinet valide ensuite une procuration pour ce copropriétaire sur la même AG, **Then** le vote `pour` existe toujours, inchangé.
- **AC-12** (FR-13) — **Given** deux copropriétaires ayant voté sur la même résolution, **When** le premier lit la table des votes, **Then** il ne reçoit que sa propre ligne.
- **AC-13** (FR-14, FR-15) — **Given** un gestionnaire membre du cabinet de la copropriété, **When** il ouvre le récapitulatif d'une résolution, **Then** il voit la liste nominative des votes et, pour chaque choix, le nombre de votes et la somme des tantièmes.
- **AC-14** (FR-14) — **Given** un gestionnaire d'un autre cabinet, **When** il lit la table des votes, **Then** il ne reçoit aucune ligne de cette copropriété.
- **AC-15** (FR-16) — **Given** une AG `terminee` dont la résolution n°4 a `resultat = 'adoptee'`, **When** un résident ouvre l'écran AG, **Then** il voit « Adoptée » sur la résolution n°4.
- **AC-16** (FR-17, FR-18) — **Given** une résolution sur laquelle un copropriétaire a voté, **When** le gestionnaire la marque amendée, **Then** le copropriétaire voit « Non pris en compte (résolution amendée en séance) » à la place de son choix, et la ligne de vote est inchangée en base.
- **AC-17** (FR-19) — **Given** 10 votes enregistrés sur une résolution, **When** on relit la résolution, **Then** `votes_pour`, `votes_contre`, `abstentions`, `tantiemes_pour` et `tantiemes_contre` ont les mêmes valeurs qu'avant les votes.
- **AC-18** (NFR-5) — **Given** le réseau coupé, **When** le copropriétaire choisit « Contre », **Then** l'écran affiche « Votre vote n'a pas pu être enregistré. Vérifiez votre connexion et réessayez. » et garde le choix précédent.
- **AC-19** (NFR-6) — **Given** un lecteur d'écran actif, **When** le focus arrive sur les choix de la résolution n°4, **Then** il annonce un groupe radio de trois options et l'option cochée.

## 5. Edge Cases

- **EC-1** — Copropriétaire sans tantièmes (`tantiemes` null ou 0) : la fonction refuse avec le code `tantiemes_absents` ; l'écran affiche « Vos tantièmes ne sont pas renseignés. Contactez votre syndic pour pouvoir voter. »
- **EC-2** — Date de l'AG modifiée par le cabinet après l'ouverture : la **Clôture du vote** est recalculée à partir de la nouvelle `date_assemblee` ; les votes déjà émis restent valides.
- **EC-3** — AG passée au statut `annulee` : l'AG disparaît de l'écran des résidents (FR-2) ; les votes restent en base.
- **EC-4** — Résolution ajoutée après l'ouverture : elle est votable tant que le vote est ouvert.
- **EC-5** — Résolution supprimée par le cabinet : ses votes sont supprimés avec elle (`ON DELETE CASCADE`).
- **EC-6** — Double appui ou deux appareils en même temps : l'enregistrement est un upsert sur (résolution, copropriétaire) ; il ne crée jamais de doublon.
- **EC-7** — Vote envoyé à 23:59:59 et reçu par le serveur après minuit : c'est l'heure serveur à la réception qui compte ; le vote est refusé (`vote_clos`).
- **EC-8** — Téléphone avec une mauvaise date ou un autre fuseau : sans effet, la fenêtre est calculée côté serveur (NFR-3) ; l'écran affiche la date de clôture fournie par le serveur.
- **EC-9** — Tantièmes modifiés par le cabinet après un vote : le vote garde la valeur copiée au dernier enregistrement (FR-8) ; un nouvel enregistrement prend la nouvelle valeur.
- **EC-10** — Fiche copropriétaire supprimée par le cabinet : comportement à décider (voir Open questions, OQ-3).
- **EC-11** — Supabase indisponible : l'écran AG affiche un message d'erreur avec un bouton « Réessayer », sans retomber sur des fixtures (un faux vote ne doit jamais s'afficher comme réel).

## 6. API Contracts

### Fonctions RPC (Postgres, appelées via `supabase.rpc`)

```ts
type ChoixVote = 'pour' | 'contre' | 'abstention';

type ErreurVote =
  | 'non_votant'        // compte non rattaché à une fiche copropriétaire
  | 'hors_copropriete'  // résolution d'une autre copropriété
  | 'vote_non_ouvert'   // convocation pas envoyée ou AG pas planifiée
  | 'vote_clos'         // après la clôture
  | 'represente'        // procuration validée comme mandant
  | 'tantiemes_absents';

// voter_par_correspondance(p_resolution_id uuid, p_choix text) returns jsonb
type VoterResult =
  | { ok: true; vote: { resolution_id: string; choix: ChoixVote; tantiemes: number; updated_at: string } }
  | { ok: false; erreur: ErreurVote };

// etat_vote_ag(p_assemblee_id uuid) returns jsonb — lecture pour l'écran du votant
type EtatVoteAg = {
  votant: boolean;               // true si le compte est une fiche copropriétaire de la copropriété
  tantiemes: number | null;      // tantièmes de la fiche du votant
  ouvert: boolean;
  statut: 'pas_ouvert' | 'ouvert' | 'clos';
  cloture: string;               // ISO 8601 avec fuseau, calculée par le serveur
  represente_par: string | null; // prénom nom du mandataire si procuration validée
  votes: { resolution_id: string; choix: ChoixVote; non_pris_en_compte: boolean }[];
};

// marquer_resolution_amendee(p_resolution_id uuid, p_amendee boolean) returns void
// réservée aux membres du cabinet de la copropriété ; sinon exception 'non_autorise'

// recap_votes_ag(p_assemblee_id uuid) returns jsonb — récapitulatif du gestionnaire (FR-14, FR-15)
// réservée aux membres du cabinet ; sinon exception 'non_autorise'
type RecapVotesAg = {
  resolution_id: string;
  amendee_en_seance: boolean;
  totaux: Record<ChoixVote, { votes: number; tantiemes: number }>;
  votes: { coproprietaire: string; choix: ChoixVote; tantiemes: number; updated_at: string }[];
}[];
```

### Lectures directes (PostgREST, sous RLS)

- `assemblees` : `select id, titre, type, date_assemblee, heure, lieu, statut, convocations_envoyees` filtré par la copropriété du résident.
- `resolutions` : `select id, assemblee_id, numero, titre, description, majorite_requise, resultat, amendee_en_seance` filtré par `assemblee_id`.
- `votes_correspondance` : lecture du récapitulatif par le gestionnaire (FR-14, FR-15).

## 7. Data Models

### Nouvelle table `votes_correspondance`

| Champ | Type | Contraintes |
|---|---|---|
| `id` | uuid | PK, `default gen_random_uuid()` |
| `resolution_id` | uuid | NOT NULL, FK `resolutions(id)` ON DELETE CASCADE |
| `assemblee_id` | uuid | NOT NULL, FK `assemblees(id)` ON DELETE CASCADE (dénormalisé pour RLS et requêtes) |
| `coproprietaire_id` | uuid | NOT NULL, FK `coproprietaires(id)` ON DELETE CASCADE, protégé par trigger (voir plus bas) |
| `choix` | text | NOT NULL, CHECK `choix in ('pour','contre','abstention')` |
| `tantiemes` | integer | NOT NULL, CHECK `tantiemes > 0` |
| `created_at` | timestamptz | NOT NULL, `default now()` |
| `updated_at` | timestamptz | NOT NULL, `default now()` |

Contrainte : UNIQUE (`resolution_id`, `coproprietaire_id`). Index : (`assemblee_id`), (`coproprietaire_id`).

RLS :
- SELECT pour le votant : `coproprietaire_id = get_user_coproprietaire_id()`.
- SELECT pour le cabinet : l'AG appartient à une copropriété dont `cabinet_id = get_user_cabinet_id()`.
- Aucune policy INSERT, UPDATE ni DELETE pour `authenticated` : toute écriture passe par `voter_par_correspondance`.

### Colonne ajoutée à `resolutions`

| Champ | Type | Contraintes |
|---|---|---|
| `amendee_en_seance` | boolean | NOT NULL, `default false` |

### Fonction `cloture_vote(p_assemblee_id uuid) returns timestamptz`

`((date_assemblee - 4) + time '23:59:59') at time zone 'Europe/Paris'`, utilisée par `voter_par_correspondance` et `etat_vote_ag`.

### Nouvelles policies de lecture (additives, NFR-2)

- `assemblees_select_resident` : `copropriete_id = get_user_copropriete_id() and statut in ('planifiee','en_cours','terminee')`.
- `resolutions_select_resident` : la résolution appartient à une AG visible par la policy précédente.
- `assemblees_select_cabinet` et `resolutions_select_cabinet` : l'AG appartient à une copropriété dont `cabinet_id = get_user_cabinet_id()`. Les policies existantes du staff sont liées au créateur de l'AG, pas au cabinet ; sans ces deux policies, un gestionnaire ne verrait rien dans l'app mobile.
- Les noms des votants ne sont exposés au gestionnaire que via `recap_votes_ag` : aucune policy de lecture générale sur `coproprietaires` n'est ajoutée.

### Suppression d'une fiche copropriétaire (OQ-3, recommandation approuvée)

FK `votes_correspondance.coproprietaire_id` en `ON DELETE CASCADE`, plus un trigger `BEFORE DELETE` sur `coproprietaires` qui refuse la suppression si la fiche a un vote sur une AG dont le statut n'est ni `terminee` ni `annulee`.

## 8. Out of Scope

- **OS-1** — Vote en direct pendant la séance : décision du cadrage, v1 limitée au vote avant séance.
- **OS-2** — Création ou annulation d'une procuration dans l'app : gérée par le cabinet (plafonds légaux, validation).
- **OS-3** — Retrait d'un vote (revenir à « pas de vote ») : le copropriétaire peut changer de choix ou s'abstenir, pas effacer.
- **OS-4** — Calcul des majorités (art. 24, 25, 25-1, 26) et du quorum : fait par le syndic en séance (ADR 0001).
- **OS-5** — Report automatique dans les totaux de séance : écarté par l'ADR 0001.
- **OS-6** — Accusé de réception PDF, export au format du formulaire légal (arrêté du 2 juillet 2020) et signature électronique : à étudier selon la réponse à OQ-1.
- **OS-7** — Rappels par notification avant la clôture : utile, mais spec séparée.
- **OS-8** — Vote par lot ou par co-indivisaire : un seul **Votant** par fiche (cadrage).

## Open questions

- **OQ-1 (juridique, bloquant pour la mise en production)** — Le vote dans l'app vaut-il formulaire de vote par correspondance au sens de l'arrêté du 2 juillet 2020, ou faut-il générer et transmettre le formulaire officiel ? À valider avec le syndic ou un juriste.
- **OQ-2 (juridique)** — Confirmer le calcul des trois jours francs (FR-6) et la règle de l'art. 9 bis (FR-12).
- **OQ-3 (données)** — Si le cabinet supprime une fiche copropriétaire qui a voté : supprimer ses votes (`ON DELETE CASCADE`, simple mais efface une trace du scrutin) ou bloquer la suppression (`ON DELETE RESTRICT`, conserve la trace mais peut gêner l'application de gestion). Recommandation : `RESTRICT` tant que l'AG n'est pas `terminee`, à confirmer avec l'équipe de l'application de gestion.
