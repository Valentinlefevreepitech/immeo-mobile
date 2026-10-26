import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import {
  fetchAssembleeCourante,
  fetchResolutions,
  fetchDocumentsAg,
  fetchEtatVote,
  fetchRecapVotes,
  voter,
  marquerAmendee,
  type EtatVoteAg,
} from '@/lib/api/ag';
import type { ChoixVote } from '@/lib/ag';

/**
 * Données de l'écran AG. Pas de repli sur des fixtures : un vote affiché doit
 * toujours venir du serveur (spec vote-par-correspondance, EC-11).
 */
export function useAg() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const role = user?.role ?? null;
  const coproprieteId = user?.coproprieteId ?? null;
  const estResident = role === 'coproprietaire' || role === 'locataire';
  const estGestionnaire = role === 'gestionnaire';

  const agQuery = useQuery({
    queryKey: ['ag', 'courante', coproprieteId],
    queryFn: () => fetchAssembleeCourante(coproprieteId),
    enabled: !!user && (estGestionnaire || !!coproprieteId),
  });
  const ag = agQuery.data ?? null;

  const resolutionsQuery = useQuery({
    queryKey: ['ag', 'resolutions', ag?.id],
    queryFn: () => fetchResolutions(ag!.id),
    enabled: !!ag,
  });

  const documentsQuery = useQuery({
    queryKey: ['ag', 'documents', ag?.id],
    queryFn: () => fetchDocumentsAg(ag!.id),
    enabled: !!ag,
  });

  const etatQuery = useQuery({
    queryKey: ['ag', 'etat', ag?.id],
    queryFn: () => fetchEtatVote(ag!.id),
    enabled: !!ag && estResident,
  });

  const recapQuery = useQuery({
    queryKey: ['ag', 'recap', ag?.id],
    queryFn: () => fetchRecapVotes(ag!.id),
    enabled: !!ag && estGestionnaire,
  });

  const queries = [agQuery, resolutionsQuery, documentsQuery, etatQuery, recapQuery];

  return {
    ag,
    resolutions: resolutionsQuery.data ?? [],
    documents: documentsQuery.data ?? [],
    etat: etatQuery.data ?? null,
    recap: recapQuery.data ?? null,
    estGestionnaire,
    isLoading: queries.some((q) => q.isLoading),
    error: queries.find((q) => q.error)?.error ?? null,
    refetch: () => queryClient.invalidateQueries({ queryKey: ['ag'] }),
  };
}

export function useVoter(assembleeId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ resolutionId, choix }: { resolutionId: string; choix: ChoixVote }) =>
      voter(resolutionId, choix),
    onSuccess: (result) => {
      if (!result.ok) {
        // L'état serveur a pu changer (clôture, procuration) : on le relit.
        queryClient.invalidateQueries({ queryKey: ['ag', 'etat', assembleeId] });
        return;
      }
      const { resolution_id, choix } = result.vote;
      queryClient.setQueryData<EtatVoteAg>(['ag', 'etat', assembleeId], (etat) =>
        etat
          ? {
              ...etat,
              votes: [
                ...etat.votes.filter((v) => v.resolution_id !== resolution_id),
                { resolution_id, choix, non_pris_en_compte: false },
              ],
            }
          : etat,
      );
    },
  });
}

export function useMarquerAmendee(assembleeId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ resolutionId, amendee }: { resolutionId: string; amendee: boolean }) =>
      marquerAmendee(resolutionId, amendee),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ag', 'resolutions', assembleeId] });
      queryClient.invalidateQueries({ queryKey: ['ag', 'recap', assembleeId] });
    },
  });
}
