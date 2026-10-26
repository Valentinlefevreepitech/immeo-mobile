---
status: accepted
---

# Les votes par correspondance restent séparés des totaux de séance

Les **Votes par correspondance** émis dans l'app sont stockés un par un, dans leur propre table, et l'app n'écrit jamais dans les totaux d'une **Résolution** (`resolutions.votes_pour`, `votes_contre`, `abstentions`, `tantiemes_pour`, `tantiemes_contre`). C'est le syndic qui les intègre au décompte pendant l'**Assemblée générale**. Report automatique écarté : il mélangerait votes d'avant séance et votes de séance, et deviendrait faux dès qu'une résolution est amendée en séance (un vote par correspondance sur une résolution amendée ne vaut plus comme un « pour »).

## Consequences

- Le copropriétaire ne voit que son propre vote ; les voisins ne voient ni les votes ni des totaux partiels avant l'AG, pour ne pas influencer le scrutin.
- Le gestionnaire du cabinet voit chaque vote nominativement, parce que le procès-verbal doit nommer les opposants et les abstentionnistes.
- Après l'AG, tous les copropriétaires voient le résultat de chaque résolution (`resolutions.resultat`).
