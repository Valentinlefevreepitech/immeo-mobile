# Imméo

Application mobile des résidents d'une copropriété française (locataires, copropriétaires, gestionnaire). Ce glossaire fixe les mots du domaine utilisés dans le code et les échanges.

## Language

### Assemblée générale

**Assemblée générale (AG)**:
Réunion des copropriétaires qui décide, résolution par résolution, des affaires de la copropriété.
_Avoid_: réunion, assemblée

**Résolution**:
Question inscrite à l'ordre du jour d'une AG, sur laquelle chaque copropriétaire se prononce.
_Avoid_: point, question, motion

**Vote par correspondance**:
Choix exprimé par un copropriétaire sur une résolution avant la séance, via l'app, qui remplace le formulaire papier de l'article 17-1 A de la loi du 10 juillet 1965.
_Avoid_: vote en ligne, vote électronique, e-vote

**Ouverture du vote**:
Moment où le syndic marque la convocation de l'AG comme envoyée ; les **Votes par correspondance** deviennent possibles.
_Avoid_: lancement, début du scrutin

**Clôture du vote**:
Fin du quatrième jour calendaire avant l'AG (23 h 59, heure de Paris), soit trois jours francs avant la séance ; après elle, plus aucun vote ne peut être émis ni modifié.
_Avoid_: deadline, date limite, fermeture

**Votant**:
Fiche copropriétaire reliée à un compte de l'app, seule habilitée à voter ; un locataire n'est jamais votant.
_Avoid_: électeur, résident, propriétaire

**Résolution amendée**:
Résolution modifiée pendant la séance ; les **Votes par correspondance** qui la concernent ne sont pas pris en compte (vote défaillant, art. 17-1 A, à confirmer avec le syndic).
_Avoid_: résolution modifiée, résolution changée

**Procuration**:
Mandat validé par le syndic par lequel un copropriétaire se fait représenter à une AG ; elle se gère hors de l'app en v1.
_Avoid_: pouvoir, délégation, mandat de vote

**Tantièmes**:
Quote-part d'un copropriétaire dans les parties communes, qui pondère son vote.
_Avoid_: millièmes, voix, parts

## Relationships

- Une **Assemblée générale** comporte une ou plusieurs **Résolutions**
- Un **Votant** émet au plus un **Vote par correspondance** par **Résolution**
- Un **Vote par correspondance** pèse les **Tantièmes** de la fiche du **Votant**
- Entre l'**Ouverture du vote** et la **Clôture du vote**, un **Votant** peut modifier son choix ; seul le dernier compte
- Un **Vote par correspondance** n'est visible que de son **Votant** et du gestionnaire ; il n'est jamais ajouté automatiquement aux totaux de la **Résolution** (voir docs/adr/0001)
- Un **Votant** qui a déjà une **Procuration** validée pour une AG ne peut pas voter par correspondance à cette AG
- Une **Procuration** enregistrée après un **Vote par correspondance** n'annule pas ce vote (à confirmer avec le syndic : décret du 17 mars 1967, art. 9 bis)
- Un lot en indivision ou démembré n'a qu'un seul **Votant**, désigné par le syndic

## Example dialogue

> **Dev :** « Quand un copropriétaire vote dans l'app, son vote est-il compté tout de suite dans le résultat ? »
> **Gestionnaire :** « Non. C'est un **Vote par correspondance** : il est enregistré avant la séance, puis intégré au décompte de la **Résolution** pendant l'**Assemblée générale**. »

- Le gestionnaire marque une **Résolution** comme **Résolution amendée** après l'AG ; ses **Votes par correspondance** restent stockés mais s'affichent comme non pris en compte

## Flagged ambiguities

- « Vote en ligne » pouvait désigner un vote en direct pendant la séance ou un vote avant la séance. Résolu : la v1 ne fait que le **Vote par correspondance**, avant la séance.
