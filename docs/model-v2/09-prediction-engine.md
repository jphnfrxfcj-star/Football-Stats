# M1 · Voorspellen per markt

Maak `src/analysis/v2/predict.ts`, `scripts/model-v2/train.mjs` en een vast testbestand met parameters. Gebruik BTTS als primaire binaire uitkomst. Herhaal voor over 2,5 als secundaire analyse. Geen bookmakerprijzen in de trainingskenmerken.

1. Reproduceer competitie, gewogen frequentie, Poisson en minimum uit B2. Bouw een Poisson-variant met log λ per ploeg uit competitie-intercept, thuisvoordeel en aanval/verdediging. BTTS = (1−exp(−λthuis)) × (1−exp(−λuit)). Over 2,5 = 1−exp(−L) × (1+L+L²/2) met L de som.
2. Vergelijk logistische regressie p=1/(1+exp(−z)), z=intercept+som(βx). Standaardiseer op trainingsdata. Gebruik vaste L2-straf 1 zonder straf op intercept en minimaliseer opgetelde log loss plus 0,5 × som(β²). Bewaar parameters en schaalfactoren.
3. Voeg E1, F1, K2 en S1 eerst afzonderlijk toe. Registreer alle varianten inclusief verslechteringen. Train een kernvariant voor ontbrekende optionele blokken. Gebruik alleen vooraf geëvalueerde varianten, anders onthouding.
4. Selecteer op validatie. Pas eventuele sigmoidkalibratie alleen op eerdere, buiten de trainingssteekproef gemaakte voorspellingen aan. Vergrendel kenmerken, parameters en hashes. Gradient boosting blijft een later experiment als de eenvoudige modellen tekortschieten.

Test nulcoëfficiënten (p=0,5), numerieke extremen, nulvariantie, ontbrekende waarden en gelijkheid van offline en runtime-uitvoer. Lever per variant het B2-rapport en een reproduceerbaar modelbestand.

## M1 · Historische proef van 13 december 2026

**Voor M2** kiezen we binnen de nieuwe modellen Elo voor beide ploegen scoren en schoten op doel voor meer dan 2,5 goals. De bestaande methodes blijven de referentie. In de validatie scoorde het bestaande minimum beter dan Elo voor beide ploegen scoren en de bestaande Poisson beter dan schoten op doel voor meer dan 2,5 goals. Er is geen reden om de live beoordeling nu te vervangen.

### Brier-score op dezelfde wedstrijden

Een lagere score is beter. De vier referentiecompetities zijn Engeland, Spanje, Italië en Frankrijk. De validatie in 2024/25 omvat 1.329 wedstrijden. De vergelijking in 2025/26 omvat 1.347 wedstrijden. Dat seizoen is al bij eerdere proeven bekeken. De Bundesliga staat apart in het rapport.

| Variant                            | Beide scoren 24/25 | Beide scoren 25/26 | Meer dan 2,5 24/25 | Meer dan 2,5 25/26 |
| ---------------------------------- | -----------------: | -----------------: | -----------------: | -----------------: |
| Competitiegemiddelde               |           0,247525 |           0,249234 |           0,248112 |           0,249068 |
| Gewogen frequentie                 |           0,247879 |           0,252753 |           0,247565 |           0,251156 |
| Bestaande Poisson                  |           0,247420 |           0,249912 |           0,245386 |           0,252829 |
| Bestaand minimum                   |           0,247176 |           0,251186 |           0,246165 |           0,253218 |
| Logistische kern                   |           0,247467 |           0,249761 |           0,249489 |           0,250826 |
| Kern + Elo                         |           0,247435 |           0,249161 |           0,249963 |           0,251830 |
| Kern + vorm en goals               |           0,248477 |           0,250615 |           0,247785 |           0,250546 |
| Kern + schoten op doel             |           0,248778 |           0,248296 |           0,245691 |           0,246816 |
| Kern + Elo, vorm, goals en schoten |           0,250043 |           0,249018 |           0,247258 |           0,249137 |
| Kern + kalender (verkennend)       |           0,247843 |           0,251463 |           0,249536 |           0,251288 |
| Nieuwe Poisson                     |           0,248523 |           0,253468 |           0,248192 |           0,253948 |

### Wat de verschillen betekenen

- **Beide scoren** — Elo verbetert in 2025/26 de Brier-score tegenover het competitiegemiddelde met 0,000073. Het 95%-interval voor het verschil loopt van −0,001001 tot +0,000889. Ook tegenover het minimum blijft het verschil onzeker (−0,006875 tot +0,002676). De log loss is 0,691481 tegenover 0,691621 voor de competitie en 0,695730 voor het minimum.
- **Meer dan 2,5 goals** — schoten op doel verbeteren de Brier-score in 2025/26 met 0,002252 tegenover de competitie en 0,006402 tegenover het minimum. De intervallen zijn respectievelijk −0,004229 tot −0,000186 en −0,010868 tot −0,001933. De log loss is 0,686777 tegenover 0,691283 en 0,700211. Het betreft een secundaire analyse met meerdere verkende modellen.
- **Historische drempel** — voor meer dan 2,5 goals halen slechts 52 van de 1.347 duels de bestaande 4-op-5-regel voor beide ploegen. Daar scoort de schotenvariant 0,267431 tegenover 0,262895 voor de competitie en 0,273587 voor het minimum. Bij beide scoren gaat het om 53 duels en scoort Elo 0,244221 tegenover 0,244828 en 0,242470. M2 moet dus apart meten welke wedstrijden de selectie oplevert.
- **La Liga** — in de 341 vergelijkbare wedstrijden van 2025/26 scoort Elo voor beide scoren 0,245529 en de schotenvariant voor meer dan 2,5 goals 0,246041. Het minimum scoort respectievelijk 0,245938 en 0,250077. Dit zijn historische resultaten. De actuele beschikbaarheid van odds valt buiten deze proef.

### Werkwijze

1. De [invoer](../../scripts/model-v2/training-rows.mjs) gebruikt de twintig CSV-bestanden van B2. Alle wedstrijden op dezelfde dag krijgen kenmerken uit eerdere speeldagen. 2022/23 levert aanloophistorie. De vier B2-methodes geven exact dezelfde scores en kansgroepen als de opgeslagen B2-run, ook op de 80%-subset.
2. De [training](../../scripts/model-v2/fit.mjs) gebruikt 1.236 wedstrijden van 2023/24 per markt. De logistische kern leert een intercept en een coëfficiënt voor het voortschrijdende competitiegemiddelde. Extra blokken zijn het absolute Elo-verschil zonder thuisbonus gedeeld door 100, vorm met een halfwaardetijd van 60 dagen en rolgebonden goals voor en tegen, of schoten op doel voor en tegen. Alle coëfficiënten worden samen geschat. Een constante kolom krijgt schaal 1. Voor de nieuwe Poisson gebruiken we de competitie-intercepten, het thuisvoordeel en gestandaardiseerde aanval en tegengoals van de tegenstander. Voor Duitsland nemen we het naar trainingsaantallen gewogen gemiddelde van de intercepten op logschaal.
3. De kalenderproef gebruikt 1.183 trainingsduels met bekende aftrapintervallen en de Europese uitindicatoren. Deze reconstructie met de 90 K1-archieven valt buiten de keuze. Bij ontbrekende kenmerken gebruikt de [voorspeller](../../src/analysis/v2/predict.ts) de kern. Ontbreekt ook daarvoor de invoer, dan blijft de kans onbekend. Het rapport vermeldt de terugval en geeft de scores zonder terugval op dezelfde deelgroep.
4. De [evaluator](../../scripts/model-v2/train.mjs) kiest per markt de laagste Brier-score op validatie onder de nieuwe, vooraf berekenbare modellen. De keuze blijft vast bij de vergelijking in 2025/26. Er is geen extra kalibratie toegepast. De intervallen gebruiken 2.000 gepaarde steekproeven van volledige kalenderweken met startwaarde 42 en vaste parameters.

### Bestanden en herhaling

- [Modelbestand met kenmerken, parameters en bronhashes](m1/model.json)
- [Volledig rapport per markt, seizoen, competitie en variant](m1/report.json.gz) (gzip, JSON). De scores uit 2023/24 zijn trainingsscores.
- [Voorspeltests](../../tests/model-v2/predict.test.ts) en [trainingstests](../../tests/model-v2/fit.test.ts)

Gebruik Node 24.22.3, de [B2-map](04-backtesting.md) en de [K2-archiefmap](07-fatigue-and-calendar.md) met inventory.json. Zonder laatste argument vervalt de kalenderproef.

```sh
node scripts/model-v2/train.mjs "$B2" "$OUTPUT" "$ARCHIVE"
gzip -dc docs/model-v2/m1/report.json.gz | cmp - "$OUTPUT/report.json"
```

SHA-256 van het object `artifact` na `JSON.stringify` is `88413f34cbb36b348728c7dca66ac063ea90f60127bc99f3cdd3a128fd5098a3`. De evaluator vergelijkt voor elke bruikbare rij de uitkomsten vóór en na JSON-opslag. Een herhaling met omgekeerde CSV-rijvolgorde gaf identieke parameters en scores. De bestands- en modelhashes veranderen dan door de gewijzigde bronbytes.
