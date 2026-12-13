# S1 · Kwaliteit van kansen benaderen

Maak `src/analysis/v2/shots.ts` en `tests/model-v2/shots.test.ts`. Lees genormaliseerde statistieken uit de volledige historie vóór `packMarketHistory`. Voeg geen volledige wedstrijdrecords aan de browserpayload toe.

Start met het gemiddelde van schoten op doel voor en tegen in de laatste tien duels. Gebruik per metriek alleen gerapporteerde waarden. Lever aantal en dekkingsfractie mee. Test als eerste grens minstens 7/10, anders null. Onderzoek daarna totaal aantal schoten en een vlag voor duels met rode kaart. Test uitsluiten van zulke duels als afzonderlijke gevoeligheidsanalyse. Geen xG reconstrueren uit schoten.

Test 7 bekende waarden inclusief nul, 6 bekende waarden, verwisseld thuis/uit en een bron zonder statistieken. Rapporteer dekkingsverlies per seizoen en competitie. Meet het effect afzonderlijk op de subset met voldoende data en controleer de totale dekking.

## S1 · Historische vergelijking voor beide ploegen scoren

De [berekening](../../src/analysis/v2/shots.ts) gebruikt per ploeg de laatste tien afgelopen competitieduels van eerdere speeldagen, ook over een seizoenwissel heen. Schoten voor en tegen worden vanuit de rol van die ploeg geteld. Nul telt mee. Ontbrekende cijfers blijven onbekend. Elk gemiddelde vraagt minstens zeven waarnemingen uit het vaste venster. De [tests](../../tests/model-v2/shots.test.ts) bewaken de grensgevallen.

De offline evaluator leest HS, AS, HST, AST, HR en AR uit de twintig [B2-bestanden](04-backtesting.md). De statistieken blijven buiten de browser. De aanloop in 2022/23 levert historie. De training gebruikt 2023/24, de validatie 2024/25. Het seizoen 2025/26 is al bekeken bij eerdere proeven. De Bundesliga doet nergens mee aan de training of de keuze van instellingen.

### Dekking

Per seizoen staat hieronder hoeveel van alle competitieduels de B2-voorwaarden halen, hoeveel daarvan voldoende schotgegevens hebben en hoeveel overblijven na de rodekaartfilter. Die filter verwijdert eerdere duels met een rode kaart aan één van beide kanten uit het vaste venster. Oudere duels vullen de gaten niet op. Kaarten in de te voorspellen wedstrijd spelen geen rol.

| Seizoen | Competitie     | Alle |  B2 | Schoten | Na kaartfilter | Verlies door filter |
| ------- | -------------- | ---: | --: | ------: | -------------: | ------------------: |
| 2023/24 | Premier League |  380 | 323 |     323 |            300 |                  23 |
| 2024/25 | Premier League |  380 | 360 |     360 |            352 |                   8 |
| 2025/26 | Premier League |  380 | 360 |     360 |            331 |                  29 |
| 2023/24 | La Liga        |  380 | 323 |     323 |            246 |                  77 |
| 2024/25 | La Liga        |  380 | 360 |     360 |            281 |                  79 |
| 2025/26 | La Liga        |  380 | 341 |     341 |            261 |                  80 |
| 2023/24 | Serie A        |  380 | 323 |     323 |            281 |                  42 |
| 2024/25 | Serie A        |  380 | 323 |     323 |            263 |                  60 |
| 2025/26 | Serie A        |  380 | 360 |     360 |            320 |                  40 |
| 2023/24 | Ligue 1        |  306 | 267 |     267 |            211 |                  56 |
| 2024/25 | Ligue 1        |  306 | 286 |     286 |            221 |                  65 |
| 2025/26 | Ligue 1        |  306 | 286 |     286 |            204 |                  82 |
| 2023/24 | Bundesliga     |  306 | 267 |     267 |            242 |                  25 |
| 2024/25 | Bundesliga     |  306 | 267 |     267 |            239 |                  28 |
| 2025/26 | Bundesliga     |  306 | 286 |     286 |            246 |                  40 |

Alle B2-duels halen de schotdrempel. Bij Union Berlin–Bochum van 14 december 2024 ontbreken alle zes velden. Het minimum van zeven laat die leemte toe. In La Liga in 2025/26 kost de kaartfilter 80 van 341 beoordeelbare duels (23,5%). Een lagere fout op de overblijvende 261 kan daardoor ook aan de selectie liggen.

Van de 5.256 wedstrijden in de vijf competities over 2023/24 tot en met 2025/26 voldoen er 4.732 aan B2 (90,0%). De rodekaartvariant dekt er 3.998 (76,1%).

### Voorspelkracht

We gebruiken de vaste log-odds van [E1](05-elo-rating.md) en dezelfde gestandaardiseerde logistische correctie als bij [F1](06-team-form.md). De eerste variant voegt per ploeg schoten op doel voor en tegen toe. De tweede voegt daar ook alle schoten voor en tegen aan toe. Beide trainen op 1.236 wedstrijden van de vier referentiecompetities. We schatten geen xG.

De eerste drie scores gelden voor alle bruikbare duels. Voor de laatste twee scores trainen en beoordelen we beide varianten opnieuw op dezelfde beperkte selectie. Daarin vergelijken we de gemiddelden van schoten op doel met en zonder de eerdere rodekaartduels. Een lagere Brier-score is beter.

| Seizoen | Competitie     |      Elo |  Op doel | Op doel en totaal | Beperkt N | Zonder filter | Met filter |
| ------- | -------------- | -------: | -------: | ----------------: | --------: | ------------: | ---------: |
| 2024/25 | Vier samen     | 0,247567 | 0,249372 |          0,253840 |      1117 |      0,247600 |   0,248148 |
| 2024/25 | Premier League | 0,244957 | 0,245041 |          0,249456 |       352 |      0,243278 |   0,243626 |
| 2024/25 | La Liga        | 0,249810 | 0,250670 |          0,254028 |       281 |      0,250804 |   0,251613 |
| 2024/25 | Serie A        | 0,248909 | 0,253133 |          0,259068 |       263 |      0,251188 |   0,251896 |
| 2024/25 | Ligue 1        | 0,246515 | 0,248941 |          0,253217 |       221 |      0,246138 |   0,246482 |
| 2024/25 | Bundesliga     | 0,243920 | 0,244676 |          0,243751 |       239 |      0,244544 |   0,243629 |
| 2025/26 | Vier samen     | 0,248694 | 0,248156 |          0,248616 |      1116 |      0,247434 |   0,248557 |
| 2025/26 | Premier League | 0,245480 | 0,245448 |          0,246007 |       331 |      0,244086 |   0,243936 |
| 2025/26 | La Liga        | 0,247137 | 0,247247 |          0,249464 |       261 |      0,247922 |   0,250430 |
| 2025/26 | Serie A        | 0,250180 | 0,248333 |          0,250251 |       320 |      0,247709 |   0,249414 |
| 2025/26 | Ligue 1        | 0,252724 | 0,252425 |          0,248829 |       204 |      0,251810 |   0,252318 |
| 2025/26 | Bundesliga     | 0,235726 | 0,238136 |          0,238406 |       246 |      0,235101 |   0,235635 |

### Advies voor M1

Houd schoten op doel als afzonderlijke proefvariant. In de vier referentiecompetities samen stijgt de Brier-score tegenover Elo in 2024/25 met 0,001805 en daalt die in 2025/26 met 0,000538. De log loss gaat respectievelijk van 0,688278 naar 0,691923 en van 0,690533 naar 0,689476. Beide 95%-intervallen voor het Brier-verschil omvatten nul (−0,000094 tot +0,003741 en −0,002415 tot +0,001381). De intervallen gebruiken 2.000 gepaarde steekproeven van volledige kalenderweken met startwaarde 42.

Laat het extra schotentotaal en de rodekaartfilter voorlopig buiten het kernmodel. Beide verhogen de gezamenlijke fout in beide seizoenen tegenover schoten op doel alleen. De filter verhoogt de Brier-score in 2025/26 op 1.116 identieke duels met 0,001124 (95%-interval +0,000416 tot +0,001902). Het effect van een rode kaart op de wedstrijd zelf is hier niet onderzocht.

### Herhalen

Gebruik de twintig B2-bestanden en voer onderstaande opdracht uit. Het onderdeel `shots` bevat de dekking, parameters, Brier-scores, log loss en intervallen. De bronhashes staan onder `sources`.

```sh
node scripts/model-v2/evaluate-elo.mjs "$B2" --shots > shots.json
```
