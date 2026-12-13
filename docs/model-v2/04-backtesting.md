# B2 · Nulmeting en tijdsgebonden evaluatie

De getallen hieronder komen uit `marketResults.*.holdout` van de [opgeslagen audit](../combo-policy-audit.json) van 16 september 2026. Dit is een extractie van bestaande resultaten, geen nieuwe trainingsrun. Zie [protocol](../combo-policy-review.md). Dezelfde wedstrijden komen bij verschillende markten terug.

| Markt       | N    | Competitie | Gewogen | Poisson | Minimum | Gekalibreerde Poisson |
| ----------- | ---- | ---------- | ------- | ------- | ------- | --------------------- |
| btts        | 1347 | 0.24923    | 0.25275 | 0.24991 | 0.25119 | 0.24876               |
| over05      | 1347 | 0.06238    | 0.06437 | 0.06270 | 0.06446 | 0.06258               |
| over15      | 1347 | 0.18693    | 0.18961 | 0.18873 | 0.18957 | 0.18700               |
| over25      | 1347 | 0.24907    | 0.25116 | 0.25283 | 0.25322 | 0.25088               |
| over35      | 1347 | 0.19696    | 0.19947 | 0.19817 | 0.19821 | 0.19996               |
| under25     | 1347 | 0.24907    | 0.25116 | 0.25283 | 0.25077 | 0.25088               |
| firstHalf05 | 1347 | 0.21221    | 0.21814 | 0.21621 | 0.21747 | 0.21249               |
| firstHalf15 | 1347 | 0.21618    | 0.21959 | 0.21972 | 0.21949 | 0.21873               |

Lagere Brier-score is beter. Het minimum verliest op alle acht rijen van het competitiegemiddelde. Voor BTTS is het verschil tussen gekalibreerde Poisson en competitie slechts −0,00047. De tabel bewijst geen blijvend voordeel. De prijsdiagnose betreft slechts enkele Bet365-markten zonder exact observatietijdstip.

## Bestaande audit reproduceren

Draai in een schone tijdelijke checkout met Node ≥22.12 en geïsoleerde tijdelijke map. De scripts schrijven rapporten en hergebruiken gedownloade CSV’s.

```sh
npm ci
MATCHDAY_AUDIT_EXTENDED=1 node scripts/audit-combo-model.mjs
node scripts/compare-combo-policies.mjs
```

Vergelijk alle 16 bronhashes, aantallen en onafgeronde scores (tolerantie 1e-10 bij identieke invoer). Leg afwijkingen vast. Overschrijf de referentie niet. E0, SP1, I1 en F1 vormen de oude populatie. Rapporteer D1 afzonderlijk bij uitbreiding.

## Nieuwe evaluator

Bouw `scripts/model-v2/evaluate.mjs` met dezelfde productieformules via de bestaande Vite-loader. Sorteer per dag en voorspel de hele dag vóór verwerking van uitslagen. Gebruik bij historische dagdata geen verzonnen uren voor belasting. Rapporteer historische reconstructies als zodanig.

2022/23 is aanloop, 2023/24 training, 2024/25 validatie en 2025/26 een eerder bekeken vergelijking. Train schuivend met uitsluitend oudere data. Alleen ná vastlegging gemaakte voorspellingen zijn prospectief. Houd alle wedstrijden en de historische 80%-subset apart.

Rapporteer per seizoen, competitie en markt aantallen, uitvalredenen, dekking, gemiddelde kans, werkelijke frequentie en kansgroepen van 10 procentpunten. Brier = gemiddelde van (p−y)². Log loss = gemiddelde van −[y ln p + (1−y) ln(1−p)], met p uitsluitend voor deze logaritme begrensd op [1e-6,1−1e-6].

Acceptatie: identieke uitvoer bij gewijzigde invoervolgorde. Twee observaties p=0,8 en 0,4 met y=1 en 0 geven Brier 0,10. Test dezelfde dag, uitstel en ontbrekende labels. Vergelijk modellen op identieke beschikbare wedstrijden en rapporteer ook uitval buiten die doorsnede.
