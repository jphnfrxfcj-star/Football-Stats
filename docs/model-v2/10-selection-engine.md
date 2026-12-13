# M2 · Selecteren en vergelijken

Maak `scripts/model-v2/selection.mjs` en synthetische tests. Draai eerst offline drie lijsten op dezelfde datum, markt en bookmaker.

- A gebruikt ongewijzigd `buildMarkets`, `comboCandidates` en `suggestCombinations` met gelogde instellingen.
- B rangschikt dezelfde historisch gekwalificeerde kandidaten met M1.
- C beoordeelt alle geldige wedstrijden vóór de historische drempel. Gebruik hiervoor de volledige wedstrijdinvoer, want de oude selectie heeft de overige markten al verwijderd. Houd C apart van de historische zoeker.

Voor actuele prijzen geldt de nieuwste waarneming, maximaal 15 minuten oud, geen toekomst of snapshot. Bereken per selectie de break-evenkans 1/odd en marge p−1/odd. Sorteer op dalende marge en vervolgens stabiele selectie-ID. Publiceer in het onderzoek de top 3 en het totale aanbod met uitsluitredenen. Een marge is geen zekerheid. Zonder tijdige prijzen alleen kanskwaliteit meten.

Behoud voor combinaties één bookmaker, minimaal 1,10 per selectie, 2–8 verschillende wedstrijden, elke ploeg maximaal één keer en het ingestelde doelbereik. Gebruik geen product van modelkansen. Rapporteer hoeveel zoekpaden afgekapt zijn. De bestaande experimentele vijfpuntsregel blijft apart.

Test 3/5 tegenover 4/5 bij 80%, een oude gunstige prijs gevolgd door een nieuwere ongunstige, dubbele ploeg en grens van 15 minuten. Vergelijk dekking en kalibratie ook buiten de top 3. Beoordeel werkelijk beschikbare prijzen uitsluitend met vooraf opgeslagen observaties.
