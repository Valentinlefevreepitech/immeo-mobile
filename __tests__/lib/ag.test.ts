import {
  formatDateAg,
  libelleCloture,
  libelleStatutVote,
  libelleResultat,
  messageErreurVote,
  ERREUR_RESEAU,
} from '@/lib/ag';
import { choisirAssembleeCourante, type Assemblee } from '@/lib/api/ag';

describe('formatDateAg', () => {
  it('formats the day and the hour in French', () => {
    expect(formatDateAg('2027-04-15', '18:30:00')).toBe('Jeudi 15 avril · 18 h 30');
  });

  it('omits the hour when unknown', () => {
    expect(formatDateAg('2027-04-15', null)).toBe('Jeudi 15 avril');
  });
});

describe('libelleCloture', () => {
  it('shows the Paris day of the server closing time (summer time)', () => {
    // AG du jeudi 15 avril 2027 : clôture le dimanche 11 à 23:59:59 Paris.
    expect(libelleCloture('2027-04-11T21:59:59+00:00')).toBe('dimanche 11 avril, 23 h 59');
  });

  it('shows the Paris day of the server closing time (winter time)', () => {
    expect(libelleCloture('2027-01-10T22:59:59+00:00')).toBe('dimanche 10 janvier, 23 h 59');
  });
});

describe('libelleStatutVote', () => {
  const cloture = '2027-04-11T21:59:59+00:00';

  it('labels each vote state', () => {
    expect(libelleStatutVote('ouvert', cloture)).toBe(
      "Vote ouvert jusqu'au dimanche 11 avril, 23 h 59",
    );
    expect(libelleStatutVote('clos', cloture)).toBe('Vote clôturé');
    expect(libelleStatutVote('pas_ouvert', cloture)).toBe('Vote pas encore ouvert');
  });
});

describe('libelleResultat', () => {
  it('maps known results and ignores the rest', () => {
    expect(libelleResultat('adoptee')).toBe('Adoptée');
    expect(libelleResultat(null)).toBeNull();
    expect(libelleResultat('inconnu')).toBeNull();
  });
});

describe('messageErreurVote', () => {
  it('explains missing tantiemes', () => {
    expect(messageErreurVote('tantiemes_absents')).toBe(
      'Vos tantièmes ne sont pas renseignés. Contactez votre syndic pour pouvoir voter.',
    );
  });

  it('falls back to the network message', () => {
    expect(messageErreurVote(undefined)).toBe(ERREUR_RESEAU);
    expect(messageErreurVote('autre')).toBe(ERREUR_RESEAU);
  });
});

describe('choisirAssembleeCourante', () => {
  const ag = (id: string, statut: string, date: string): Assemblee => ({
    id,
    titre: id,
    type: 'ordinaire',
    date_assemblee: date,
    heure: null,
    lieu: null,
    statut,
    convocations_envoyees: true,
    convocation_url: null,
    pv_url: null,
  });

  it('prefers the next upcoming AG', () => {
    const ags = [ag('a', 'terminee', '2026-01-01'), ag('b', 'planifiee', '2027-04-15')];
    expect(choisirAssembleeCourante(ags)?.id).toBe('b');
  });

  it('falls back to the latest finished AG', () => {
    const ags = [ag('a', 'terminee', '2025-01-01'), ag('b', 'terminee', '2026-01-01')];
    expect(choisirAssembleeCourante(ags)?.id).toBe('b');
  });

  it('returns null when nothing is visible', () => {
    expect(choisirAssembleeCourante([])).toBeNull();
  });
});
