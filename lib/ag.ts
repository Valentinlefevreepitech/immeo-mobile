export type ChoixVote = 'pour' | 'contre' | 'abstention';

export type ErreurVote =
  | 'non_votant'
  | 'hors_copropriete'
  | 'vote_non_ouvert'
  | 'vote_clos'
  | 'represente'
  | 'tantiemes_absents';

export const CHOIX_VOTE: { value: ChoixVote; label: string }[] = [
  { value: 'pour', label: 'Pour' },
  { value: 'contre', label: 'Contre' },
  { value: 'abstention', label: 'Abstention' },
];

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

// Dates civiles calculées en UTC pour ne pas dépendre du fuseau du téléphone.
function parseDateCivile(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function libelleDate(d: Date): string {
  return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
}

/**
 * Clôture renvoyée par le serveur (23:59:59 heure de Paris, soit 21:59:59 ou
 * 22:59:59 UTC) : sa date UTC est donc toujours le bon jour civil parisien.
 */
export function libelleCloture(clotureIso: string): string {
  return `${libelleDate(new Date(clotureIso))}, 23 h 59`;
}

export type StatutVote = 'pas_ouvert' | 'ouvert' | 'clos';

export function libelleStatutVote(statut: StatutVote, clotureIso: string): string {
  if (statut === 'ouvert') return `Vote ouvert jusqu'au ${libelleCloture(clotureIso)}`;
  if (statut === 'clos') return 'Vote clôturé';
  return 'Vote pas encore ouvert';
}

/** « Jeudi 15 avril · 18 h 30 » */
export function formatDateAg(dateAssemblee: string, heure: string | null): string {
  const date = libelleDate(parseDateCivile(dateAssemblee));
  const jour = date.charAt(0).toUpperCase() + date.slice(1);
  if (!heure) return jour;
  const [h, min] = heure.split(':');
  return `${jour} · ${Number(h)} h ${min}`;
}

const TYPES_AG: Record<string, string> = {
  ordinaire: 'AG ordinaire',
  extraordinaire: 'AG extraordinaire',
  budgetaire: 'AG budgétaire',
};

export function libelleTypeAg(type: string): string {
  return TYPES_AG[type] ?? 'Assemblée générale';
}

const MAJORITES: Record<string, string> = {
  art24: 'Majorité simple (art. 24)',
  art25: 'Majorité absolue (art. 25)',
  art26: 'Double majorité (art. 26)',
  unanimite: 'Unanimité',
};

export function libelleMajorite(majorite: string | null): string | null {
  return majorite ? (MAJORITES[majorite] ?? null) : null;
}

const RESULTATS: Record<string, string> = {
  adoptee: 'Adoptée',
  rejetee: 'Rejetée',
  reportee: 'Reportée',
};

export function libelleResultat(resultat: string | null): string | null {
  return resultat ? (RESULTATS[resultat] ?? null) : null;
}

const ERREURS: Record<ErreurVote, string> = {
  non_votant: 'Seuls les copropriétaires peuvent voter.',
  hors_copropriete: "Cette résolution n'appartient pas à votre copropriété.",
  vote_non_ouvert: "Le vote n'est pas encore ouvert pour cette AG.",
  vote_clos: 'Le vote est clôturé.',
  represente: 'Vous êtes représenté à cette AG : votre mandataire vote pour vous.',
  tantiemes_absents:
    'Vos tantièmes ne sont pas renseignés. Contactez votre syndic pour pouvoir voter.',
};

export const ERREUR_RESEAU =
  "Votre vote n'a pas pu être enregistré. Vérifiez votre connexion et réessayez.";

export function messageErreurVote(code: string | null | undefined): string {
  return code && code in ERREURS ? ERREURS[code as ErreurVote] : ERREUR_RESEAU;
}
