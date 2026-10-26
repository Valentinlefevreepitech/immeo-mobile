import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, View as RNView } from 'react-native';
import { useRouter } from 'expo-router';
import { YStack, XStack, Text, View } from 'tamagui';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Download } from 'lucide-react-native';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useAg, useVoter, useMarquerAmendee } from '@/hooks/useAg';
import type { EtatVoteAg, RecapVotesAg, Resolution } from '@/lib/api/ag';
import {
  CHOIX_VOTE,
  ERREUR_RESEAU,
  formatDateAg,
  libelleMajorite,
  libelleResultat,
  libelleStatutVote,
  libelleTypeAg,
  messageErreurVote,
  type ChoixVote,
} from '@/lib/ag';
import { GradientCard } from '@/components/ui/GradientCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { ListRow, RowSeparator } from '@/components/ui/ListRow';
import { PageTransition } from '@/components/ui/PageTransition';

const NON_PRIS_EN_COMPTE = 'Non pris en compte (résolution amendée en séance)';

function ouvrirLien(url: string | null, nom: string) {
  if (!url) {
    Alert.alert(nom, "Ce document n'est pas encore disponible.");
    return;
  }
  Linking.openURL(url).catch(() => Alert.alert(nom, "Impossible d'ouvrir le document."));
}

function Message({ children, color }: { children: React.ReactNode; color: string }) {
  return (
    <Text fontFamily="$body" fontSize={13} fontWeight="500" color={color}>
      {children}
    </Text>
  );
}

function ChoixRadio({
  titre,
  choix,
  actif,
  enCours,
  onChoisir,
}: {
  titre: string;
  choix: ChoixVote | null;
  actif: boolean;
  enCours: boolean;
  onChoisir: (choix: ChoixVote) => void;
}) {
  const colors = useThemeColors();
  return (
    <XStack gap={8} role="radiogroup" aria-label={`Votre vote : ${titre}`}>
      {CHOIX_VOTE.map((option) => {
        const coche = choix === option.value;
        return (
          <View
            key={option.value}
            flex={1}
            paddingVertical={12}
            borderRadius={999}
            alignItems="center"
            backgroundColor={coche ? colors.primary[500] : colors.white}
            opacity={actif || coche ? 1 : 0.5}
            pressStyle={actif ? { scale: 0.96 } : undefined}
            onPress={actif && !enCours && !coche ? () => onChoisir(option.value) : undefined}
            role="radio"
            aria-label={option.label}
            aria-checked={coche}
            aria-disabled={!actif || enCours}
          >
            <Text
              fontFamily="$heading"
              fontSize={13}
              fontWeight={coche ? '700' : '600'}
              color={coche ? colors.white : colors.text.secondary}
            >
              {option.label}
            </Text>
          </View>
        );
      })}
    </XStack>
  );
}

function RecapResolution({
  recap,
  amendee,
  enCours,
  onBasculerAmendee,
}: {
  recap: RecapVotesAg[number] | undefined;
  amendee: boolean;
  enCours: boolean;
  onBasculerAmendee: () => void;
}) {
  const colors = useThemeColors();
  return (
    <YStack gap={10} borderTopWidth={1} borderTopColor={colors.background} paddingTop={12}>
      <Text fontFamily="$heading" fontSize={12} fontWeight="700" color={colors.text.muted}>
        VOTES PAR CORRESPONDANCE
      </Text>
      {amendee && <Message color={colors.warningText}>{NON_PRIS_EN_COMPTE}</Message>}
      <XStack gap={8}>
        {CHOIX_VOTE.map((option) => {
          const total = recap?.totaux[option.value] ?? { votes: 0, tantiemes: 0 };
          return (
            <YStack key={option.value} flex={1} gap={2}>
              <Text fontFamily="$body" fontSize={12} color={colors.text.muted}>
                {option.label}
              </Text>
              <Text
                fontFamily="$heading"
                fontSize={15}
                fontWeight="700"
                color={colors.text.primary}
              >
                {total.votes}
              </Text>
              <Text fontFamily="$body" fontSize={11} color={colors.text.muted}>
                {total.tantiemes} tantièmes
              </Text>
            </YStack>
          );
        })}
      </XStack>
      {recap && recap.votes.length > 0 ? (
        <YStack gap={4}>
          {recap.votes.map((vote) => (
            <XStack
              key={`${vote.coproprietaire}-${vote.updated_at}`}
              justifyContent="space-between"
            >
              <Text fontFamily="$body" fontSize={13} color={colors.text.primary} flex={1}>
                {vote.coproprietaire}
              </Text>
              <Text fontFamily="$body" fontSize={13} color={colors.text.secondary}>
                {CHOIX_VOTE.find((c) => c.value === vote.choix)?.label} · {vote.tantiemes}
              </Text>
            </XStack>
          ))}
        </YStack>
      ) : (
        <Message color={colors.text.muted}>Aucun vote par correspondance.</Message>
      )}
      <XStack>
        <View
          paddingVertical={8}
          paddingHorizontal={14}
          borderRadius={999}
          backgroundColor={colors.white}
          opacity={enCours ? 0.5 : 1}
          pressStyle={{ scale: 0.96 }}
          onPress={enCours ? undefined : onBasculerAmendee}
          role="button"
          aria-label={amendee ? 'Annuler le marquage amendée' : 'Marquer comme amendée en séance'}
        >
          <Text fontFamily="$body" fontSize={13} fontWeight="600" color={colors.primary[500]}>
            {amendee ? 'Annuler « amendée »' : 'Marquer amendée en séance'}
          </Text>
        </View>
      </XStack>
    </YStack>
  );
}

function CarteResolution({
  resolution,
  etat,
  recap,
  estGestionnaire,
  peutVoter,
  enCours,
  erreur,
  amendeeEnCours,
  onVoter,
  onBasculerAmendee,
}: {
  resolution: Resolution;
  etat: EtatVoteAg | null;
  recap: RecapVotesAg | null;
  estGestionnaire: boolean;
  peutVoter: boolean;
  enCours: boolean;
  erreur: string | undefined;
  amendeeEnCours: boolean;
  onVoter: (choix: ChoixVote) => void;
  onBasculerAmendee: () => void;
}) {
  const colors = useThemeColors();
  const vote = etat?.votes.find((v) => v.resolution_id === resolution.id);
  const nonPrisEnCompte = !!vote && (vote.non_pris_en_compte || resolution.amendee_en_seance);
  const resultat = libelleResultat(resolution.resultat);
  const majorite = libelleMajorite(resolution.majorite_requise);

  return (
    <YStack backgroundColor={colors.surface.card} borderRadius={24} padding={22} gap={14}>
      <YStack gap={4}>
        <XStack justifyContent="space-between" alignItems="center" gap={8}>
          <Text fontFamily="$body" fontSize={12} fontWeight="600" color={colors.text.muted}>
            Résolution n°{resolution.numero}
          </Text>
          {resultat && (
            <View
              paddingHorizontal={10}
              paddingVertical={3}
              borderRadius={999}
              backgroundColor={
                resolution.resultat === 'adoptee' ? colors.successBg : colors.dangerBg
              }
            >
              <Text
                fontFamily="$heading"
                fontSize={11}
                fontWeight="700"
                color={resolution.resultat === 'adoptee' ? colors.successText : colors.dangerText}
              >
                {resultat}
              </Text>
            </View>
          )}
        </XStack>
        <Text fontFamily="$heading" fontSize={15} fontWeight="700" color={colors.text.primary}>
          {resolution.titre}
        </Text>
        {resolution.description ? (
          <Text fontFamily="$body" fontSize={13} color={colors.text.secondary}>
            {resolution.description}
          </Text>
        ) : null}
        {majorite && (
          <Text fontFamily="$body" fontSize={12} color={colors.text.muted}>
            {majorite}
          </Text>
        )}
      </YStack>

      {etat?.votant && !etat.represente_par && (
        <>
          {nonPrisEnCompte ? (
            <Message color={colors.warningText}>{NON_PRIS_EN_COMPTE}</Message>
          ) : (
            <ChoixRadio
              titre={resolution.titre}
              choix={vote?.choix ?? null}
              actif={peutVoter}
              enCours={enCours}
              onChoisir={onVoter}
            />
          )}
          {enCours && <ActivityIndicator color={colors.primary[500]} />}
          {erreur && <Message color={colors.dangerText}>{erreur}</Message>}
        </>
      )}

      {estGestionnaire && (
        <RecapResolution
          recap={recap?.find((r) => r.resolution_id === resolution.id)}
          amendee={resolution.amendee_en_seance}
          enCours={amendeeEnCours}
          onBasculerAmendee={onBasculerAmendee}
        />
      )}
    </YStack>
  );
}

export default function AgScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const { ag, resolutions, documents, etat, recap, estGestionnaire, isLoading, error, refetch } =
    useAg();
  const voterMutation = useVoter(ag?.id);
  const amendeeMutation = useMarquerAmendee(ag?.id);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});

  const peutVoter = !!etat?.votant && etat.ouvert && !etat.represente_par;

  const handleVoter = (resolutionId: string, choix: ChoixVote) => {
    setErreurs(({ [resolutionId]: _, ...reste }) => reste);
    voterMutation.mutate(
      { resolutionId, choix },
      {
        onSuccess: (result) => {
          if (!result.ok) {
            setErreurs((e) => ({ ...e, [resolutionId]: messageErreurVote(result.erreur) }));
          }
        },
        onError: () => setErreurs((e) => ({ ...e, [resolutionId]: ERREUR_RESEAU })),
      },
    );
  };

  const handleBasculerAmendee = (resolution: Resolution) => {
    amendeeMutation.mutate(
      { resolutionId: resolution.id, amendee: !resolution.amendee_en_seance },
      {
        onError: () =>
          Alert.alert('Résolution amendée', "La modification n'a pas pu être enregistrée."),
      },
    );
  };

  let contenu: React.ReactNode;
  if (isLoading) {
    contenu = <ActivityIndicator color={colors.primary[500]} style={{ marginTop: 40 }} />;
  } else if (error) {
    contenu = (
      <YStack gap={14} alignItems="center" paddingTop={40}>
        <Message color={colors.text.secondary}>Impossible de charger l'assemblée générale.</Message>
        <View
          paddingVertical={10}
          paddingHorizontal={20}
          borderRadius={999}
          backgroundColor={colors.primary[500]}
          pressStyle={{ scale: 0.96 }}
          onPress={() => refetch()}
          role="button"
          aria-label="Réessayer"
        >
          <Text fontFamily="$heading" fontSize={14} fontWeight="700" color={colors.white}>
            Réessayer
          </Text>
        </View>
      </YStack>
    );
  } else if (!ag) {
    contenu = (
      <YStack paddingTop={40} alignItems="center">
        <Message color={colors.text.muted}>
          Aucune assemblée générale prévue pour le moment.
        </Message>
      </YStack>
    );
  } else {
    contenu = (
      <YStack gap={24}>
        <GradientCard radius={28} padding={26}>
          <YStack gap={14}>
            <Text
              fontFamily="$heading"
              fontSize={12}
              fontWeight="700"
              color={colors.primary[600]}
              textTransform="uppercase"
              letterSpacing={0.8}
            >
              {libelleTypeAg(ag.type)}
            </Text>
            <Text
              fontFamily="$heading"
              fontSize={24}
              fontWeight="800"
              letterSpacing={-0.5}
              lineHeight={30}
              color={colors.primary[900]}
            >
              {ag.titre}
              {'\n'}
              {formatDateAg(ag.date_assemblee, ag.heure)}
            </Text>
            {ag.lieu ? (
              <Text fontFamily="$body" fontSize={13} fontWeight="400" color={colors.primary[600]}>
                {ag.lieu}
              </Text>
            ) : null}
            {(ag.convocation_url || ag.pv_url) && (
              <XStack>
                <XStack
                  alignItems="center"
                  gap={8}
                  backgroundColor={colors.white}
                  borderRadius={999}
                  paddingVertical={10}
                  paddingHorizontal={16}
                  pressStyle={{ scale: 0.95 }}
                  onPress={() =>
                    ag.pv_url
                      ? ouvrirLien(ag.pv_url, 'Procès-verbal')
                      : ouvrirLien(ag.convocation_url, 'Convocation')
                  }
                  role="button"
                  aria-label={ag.pv_url ? 'Procès-verbal PDF' : 'Convocation PDF'}
                >
                  <Download size={14} color={colors.primary[500]} strokeWidth={2} />
                  <Text
                    fontFamily="$body"
                    fontSize={13}
                    fontWeight="600"
                    color={colors.primary[500]}
                  >
                    {ag.pv_url ? 'Procès-verbal PDF' : 'Convocation PDF'}
                  </Text>
                </XStack>
              </XStack>
            )}
          </YStack>
        </GradientCard>

        {etat?.votant && (
          <YStack
            backgroundColor={
              etat.ouvert && !etat.represente_par ? colors.infoBg : colors.surface.card
            }
            borderRadius={20}
            padding={18}
            gap={6}
          >
            <Text fontFamily="$heading" fontSize={14} fontWeight="700" color={colors.text.primary}>
              {etat.represente_par
                ? `Vous êtes représenté par ${etat.represente_par}`
                : libelleStatutVote(etat.statut, etat.cloture)}
            </Text>
            {!etat.represente_par && (
              <Message color={colors.text.secondary}>
                {etat.tantiemes
                  ? `Vote par correspondance · ${etat.tantiemes} tantièmes. Vous pouvez changer d'avis jusqu'à la clôture.`
                  : messageErreurVote('tantiemes_absents')}
              </Message>
            )}
          </YStack>
        )}

        <YStack gap={12}>
          <SectionLabel>Ordre du jour</SectionLabel>
          {resolutions.length === 0 ? (
            <Message color={colors.text.muted}>L'ordre du jour n'est pas encore publié.</Message>
          ) : (
            resolutions.map((resolution) => (
              <CarteResolution
                key={resolution.id}
                resolution={resolution}
                etat={etat}
                recap={recap}
                estGestionnaire={estGestionnaire}
                peutVoter={peutVoter}
                enCours={
                  voterMutation.isPending && voterMutation.variables?.resolutionId === resolution.id
                }
                erreur={erreurs[resolution.id]}
                amendeeEnCours={
                  amendeeMutation.isPending &&
                  amendeeMutation.variables?.resolutionId === resolution.id
                }
                onVoter={(choix) => handleVoter(resolution.id, choix)}
                onBasculerAmendee={() => handleBasculerAmendee(resolution)}
              />
            ))
          )}
        </YStack>

        {documents.length > 0 && (
          <YStack gap={4}>
            <SectionLabel>Documents préparatoires</SectionLabel>
            {documents.map((doc, index) => (
              <YStack key={doc.id}>
                {index > 0 && <RowSeparator />}
                <ListRow
                  paddingVertical={12}
                  onPress={() => ouvrirLien(doc.file_url, doc.nom)}
                  aria-label={doc.nom}
                >
                  <YStack flex={1}>
                    <Text
                      fontFamily="$body"
                      fontSize={15}
                      fontWeight="600"
                      color={colors.text.primary}
                    >
                      {doc.nom}
                    </Text>
                    {doc.date_document ? (
                      <Text fontFamily="$body" fontSize={13} color={colors.text.muted}>
                        {new Date(doc.date_document).toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </Text>
                    ) : null}
                  </YStack>
                  <Download size={18} color={colors.text.disabled} strokeWidth={2} />
                </ListRow>
              </YStack>
            ))}
          </YStack>
        )}
      </YStack>
    );
  }

  return (
    <RNView style={{ flex: 1, backgroundColor: colors.background }}>
      <PageTransition>
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={{ paddingBottom: 130 }}
            showsVerticalScrollIndicator={false}
          >
            <YStack paddingHorizontal={24} paddingTop={20} paddingBottom={16}>
              <ScreenHeader title="Assemblée générale" onBack={() => router.replace('/')} />
            </YStack>
            <YStack paddingHorizontal={24}>{contenu}</YStack>
          </ScrollView>
        </SafeAreaView>
      </PageTransition>
    </RNView>
  );
}
