# M2 · Selecteren en vergelijken

Maak `scripts/model-v2/selection.mjs` en synthetische tests. Draai eerst offline drie lijsten op dezelfde datum, markt en bookmaker.

- A gebruikt ongewijzigd `buildMarkets`, `comboCandidates` en `suggestCombinations` met gelogde instellingen.
- B rangschikt dezelfde historisch gekwalificeerde kandidaten met M1.
- C beoordeelt alle geldige wedstrijden vóór de historische drempel. Gebruik hiervoor de volledige wedstrijdinvoer, want de oude selectie heeft de overige markten al verwijderd. Houd C apart van de historische zoeker.

Voor actuele prijzen geldt de nieuwste waarneming, maximaal 15 minuten oud, geen toekomst of snapshot. Bereken per selectie de break-evenkans 1/odd en marge p−1/odd. Sorteer op dalende marge en vervolgens stabiele selectie-ID. Publiceer in het onderzoek de top 3 en het totale aanbod met uitsluitredenen. Een marge is geen zekerheid. Zonder tijdige prijzen alleen kanskwaliteit meten.

Behoud voor combinaties één bookmaker, minimaal 1,10 per selectie, 2–8 verschillende wedstrijden, elke ploeg maximaal één keer en het ingestelde doelbereik. Gebruik geen product van modelkansen. Rapporteer hoeveel zoekpaden afgekapt zijn. De bestaande experimentele vijfpuntsregel blijft apart.

Test 3/5 tegenover 4/5 bij 80%, een oude gunstige prijs gevolgd door een nieuwere ongunstige, dubbele ploeg en grens van 15 minuten. Vergelijk dekking en kalibratie ook buiten de top 3. Beoordeel werkelijk beschikbare prijzen uitsluitend met vooraf opgeslagen observaties.

## M2 · Selectieproef van 13 december 2026

**Advies** — behoud de historische zoeker. Onderzoek daarnaast een aparte lijst voor meer dan 2,5 goals met schoten op doel. In 2025/26 leverde die variant buiten de 80%-drempel betere kansen op dan het bestaande minimum. In 2024/25 was het verschil onzeker. Voor beide ploegen scoren is het voordeel van Elo buiten de drempel in beide seizoenen onzeker.

### Historische kanskwaliteit

De [reconstructie](../../scripts/model-v2/selection-audit.mjs) gebruikt de twintig CSV-bestanden en het [vastgelegde model](m1/model.json) van M1. De bronhashes en de modelhash worden gecontroleerd. De bestanden bevatten geen waarnemingstijd van de bookmakerprijzen. Daardoor zijn actuele marges, historische prijsranglijsten en rendement niet vast te stellen.

We reconstrueren de wedstrijden als gepland met de aftraptijd uit de bron. Per speeldag gebruiken we uitsluitend eerdere speeldagen. De ongewijzigde functie `buildMarkets` controleert de drempel per ploeg. Deze selectie kan al na vijf eerdere wedstrijden slagen. Voor de kansvergelijking eisen we twintig bekende uitslagen per ploeg zoals bij M1. Op deze doorsnede wordt de uitkomst van de drempel ook tegen B2 gecontroleerd.

- A gebruikt als onderzoeksmaat het minimum van de bestaande gewogen kans en Poisson-kans uit `buildMarkets`. Dit houdt rekening met de exacte aftraptijd bij de weging van onderlinge duels. Op de volledige en extra populatie van C blijft de vergelijkingswaarde het B2-minimum op basis van speeldatums.
- B gebruikt dezelfde gekwalificeerde wedstrijden met Elo voor beide scoren en schoten op doel voor meer dan 2,5 goals.
- C beoordeelt de hele vergelijkbare groep met M1. De extra groep bestaat uitsluitend uit wedstrijden die de drempel missen.

In de vier referentiecompetities samen zijn er 1.446 duels per seizoen. De Bundesliga is apart opgenomen in het [volledige rapport](m2/report.json.gz). De scores hieronder zijn Brier-scores op identieke wedstrijden per rij. Lager is beter.

| Seizoen | Markt        | V1 haalt 4/5 | Vergelijkbaar A/B |        A |        B | Extra in C | Minimum op extra | M1 op extra |
| ------- | ------------ | -----------: | ----------------: | -------: | -------: | ---------: | ---------------: | ----------: |
| 2024/25 | Beide scoren |          126 |               119 | 0,244580 | 0,246955 |      1.210 |         0,247431 |    0,247482 |
| 2024/25 | Meer dan 2,5 |           76 |                70 | 0,239757 | 0,241040 |      1.259 |         0,246521 |    0,245949 |
| 2025/26 | Beide scoren |           55 |                53 | 0,242470 | 0,244221 |      1.294 |         0,251543 |    0,249363 |
| 2025/26 | Meer dan 2,5 |           53 |                52 | 0,273587 | 0,267431 |      1.295 |         0,252400 |    0,245988 |

Bij meer dan 2,5 goals ligt het 95%-interval voor M1 min minimum op de extra duels in 2025/26 tussen −0,011153 en −0,001600. In 2024/25 ligt het tussen −0,004940 en +0,003860. We trekken 2.000 gepaarde steekproeven van volledige kalenderweken met startwaarde 42. Beide seizoenen waren al bekeken. De extra duels zijn beoordeelbaar, maar dat zegt nog niets over de beschikbaarheid van een goede prijs.

In La Liga zijn in 2025/26 341 van de 380 duels vergelijkbaar. Voor meer dan 2,5 goals halen 11 de historische drempel. Op de 330 overige duels scoort M1 0,246060 tegenover 0,250704 voor het minimum. Het interval omvat nul. Deze analyse verklaart niet welke wedstrijden een oddsleverancier op een bepaalde dag aanbood.

### Dagelijkse rangschikking zonder prijzen

We nemen per datum en markt maximaal drie duels met de hoogste geschatte kans, met de selectie-ID als tweede criterium. Dit is een aparte analyse van kanskwaliteit. Het rapport bevat op elke selectie de scores van beide methodes, de competitiebasis, kansgroepen, log loss en terugval op het kernmodel. Voor C over de vier competities samen in 2025/26 krijgen we de volgende resultaten.

| Markt        | Groep   | Duels | Gemiddelde voorspelling | Werkelijke frequentie |
| ------------ | ------- | ----: | ----------------------: | --------------------: |
| Beide scoren | Top 3   |   462 |                   56,5% |                 58,7% |
| Beide scoren | Overige |   885 |                   54,1% |                 49,4% |
| Meer dan 2,5 | Top 3   |   462 |                   54,8% |                 55,8% |
| Meer dan 2,5 | Overige |   885 |                   49,5% |                 49,0% |

C leverde op 174 dagen minstens één beoordeelbaar duel. Bij A en B waren dat 41 dagen voor beide scoren en 35 voor meer dan 2,5. De kleine aantallen laten nauwelijks ruimte om binnen de bestaande drempel te rangschikken. De verschillen tussen de groepen meten ook een verschil in samenstelling.

### Synthetische prijsproef

De [selectiemodule](../../scripts/model-v2/selection.mjs) gebruikt voor A de drie bestaande productiefuncties en houdt de vijfpuntsregel apart. De [demo](m2/demo.json) bevat fictieve wedstrijden, kansen uit synthetische kenmerken en verzonnen prijzen. Per lijst staan de drie grootste marges, het hele aanbod, de uitsluitredenen en de combinaties in het bestand. Een negatieve marge kan in de top drie staan. Voor prijsvergelijking is een echte waarneming met `observedAt` binnen de voorafgaande 15 minuten vereist. Bij tegenstrijdige prijzen op het nieuwste tijdstip vervalt de prijs.

Op de fictieve speeldag van 12 september zijn vijf van de zeven prijzen bruikbaar. Eén prijs is te oud en één ligt in de toekomst. A en B rangschikken vier wedstrijden. C voegt het duel met 3/5 toe. Binnen het doelbereik van 2,00 tot 4,00 vinden A en B elk vier combinaties en C zeven. Per lijst worden er maximaal drie getoond. Geen zoekpad bereikt het bezoekbudget.

De combinaties benaderen het midden van het ingestelde oddsbereik. Voor B en C worden de losse selecties eerst op marge gesorteerd. Er wordt geen gezamenlijke kans geschat. Het zoekbudget is 50.000 bezoeken per lijst. `cutOff` telt de geldige vervolgstappen die door het budget niet zijn bezocht, zonder hun onderliggende combinaties te schatten. Ongeldige combinaties wegens een herhaalde ploeg of een te hoge odd worden apart geteld.

### Herhalen

Gebruik dezelfde B2-map als bij M1. Het historische bestand is gzip-gecomprimeerde JSON. De demo gebruikt uitsluitend de [testinvoer](../../tests/model-v2/fixtures/selection.ts).

```sh
node scripts/model-v2/selection-audit.mjs "$B2" > m2.json
gzip -dc docs/model-v2/m2/report.json.gz | cmp - m2.json
node scripts/model-v2/selection-demo.mjs > demo.json
```
