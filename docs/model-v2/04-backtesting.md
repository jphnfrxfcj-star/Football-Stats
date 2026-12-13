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

## B2 uitgevoerd op 13 december 2026

Basis 2b90b11, Node 24.22.3. De aparte checkout van de oorspronkelijke audit gaf dezelfde 16 SHA-256-hashes na UTF-8-decodering zoals bij fetch. Alle aantallen en modelresultaten inclusief kalibratie en prijsdiagnose voldeden aan de tolerantie 1e-10. De onderstaande vergelijking betreft historische reconstructies. De CSV-bestanden bevatten de later beschikbare uitslagen, met beperkte informatie over correctietijden.

### Beide ploegen scoren in 2025/26

| Groep      | Totaal | Vergelijkbaar | Historie te kort | 80%-subset | Competitie | Gewogen | Poisson | Minimum |
| ---------- | ------ | ------------- | ---------------- | ---------- | ---------- | ------- | ------- | ------- |
| Vier samen | 1446   | 1347          | 99               | 53         | 0.24923    | 0.25275 | 0.24991 | 0.25119 |
| E0         | 380    | 360           | 20               | 22         | 0.24582    | 0.25096 | 0.24618 | 0.24827 |
| SP1        | 380    | 341           | 39               | 19         | 0.24742    | 0.24328 | 0.24446 | 0.24594 |
| I1         | 380    | 360           | 20               | 6          | 0.25064    | 0.25652 | 0.25180 | 0.25275 |
| F1         | 306    | 286           | 20               | 6          | 0.25392    | 0.26157 | 0.25873 | 0.25915 |
| D1         | 306    | 286           | 20               | 33         | 0.23530    | 0.23901 | 0.24127 | 0.24161 |

D1 staat apart. Alleen in SP1 scoorde het gewogen model hier beter dan het competitiegemiddelde. De historische drempel geldt per ploeg (4 van 5). De 80%-subset valt binnen de vergelijkbare wedstrijden. De aantallen onder available geven de afzonderlijke beschikbaarheid vóór de doorsnede. Ontbrekende labels, korte historie en ontbrekende modeluitvoer krijgen een afzonderlijke reden.

### Herhalen

Gebruik voor beide oude scripts dezelfde geïsoleerde TMPDIR. Voer daarna vanuit de B2-checkout onderstaande opdrachten uit met het pad naar die map en de oude checkout. De map bevat bijvoorbeeld E0-2223.csv. Voor D1 voeg je D1-2223.csv, D1-2324.csv, D1-2425.csv en D1-2526.csv uit dezelfde Football-Data-archieven toe en gebruik je --d1.

```sh
node scripts/model-v2/evaluate.mjs "$TMPDIR/matchday-model-audit" > "$TMPDIR/b2.json"
node scripts/model-v2/check-evaluation.mjs "$REPLAY/docs/combo-policy-audit.json" "$TMPDIR/b2.json"
```

De evaluator werkt per competitie met eerdere speeldagen, twintig waarnemingen per ploeg en de productieformules via Vite. De voortschrijdende schattingen gebruiken 2022/23 als aanloop. De oude audit past ook de kalibratie uit 2023/24 toe. De controle vergelijkt de vier gedeelde modellen op validatie, eindvergelijking en de 80%-subset. De nieuwe evaluator gebruikt echte datums zonder verzonnen uren. De bronhashes zijn van de gedecodeerde CSV-tekst.

Extra D1-hashes per seizoen:

- D1-2223.csv `b716517b25033ce8e0243e967aa961876425a4c41e97c8aa8fa59f2aca061341`
- D1-2324.csv `1de8bc12a133dbbf71bc6ffda62082642f087f61b1b7c15ae9f2d320876fb07e`
- D1-2425.csv `daf239ba83b6fba815a3bd5879e7111f3723e6bb1e64fa484399a20b32c4cb2e`
- D1-2526.csv `db8306fcb4aa2ace9048f0423ef54271c560d58f5381e0591f2bc7b2a1882037`
