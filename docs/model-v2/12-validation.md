# V1 · Besluit per markt

Leg vóór de eerste prospectieve voorspelling in `docs/model-v2/decision.md` modelhash, populatie, voorspeltijd, primaire markt, meetperiode en uitvalregels vast. Voorstel: één voorspelling per wedstrijd 24 uur voor de toen bekende aftrap, met een tolerantie van 15 minuten. Een gemist moment wordt geregistreerd. Geen reconstructie achteraf.

- Primaire maat is het gepaarde verschil Brier(v2) − Brier(referentie) voor BTTS tegen zowel competitie als het vooraf gekozen v1-model. Gebruik dezelfde wedstrijden en een 95%-interval via 2.000 trekkingen van kalenderweken met teruglegging en vaste seed 42. Houd alle wedstrijden uit een getrokken week bijeen.
- Bepaal de benodigde looptijd vooraf uit historische weekvariatie en een minimaal relevant verschil. Leg een vaste einddatum vast. Vermijd tussentijds kiezen op gunstige resultaten.
- Voorgestelde toelating: beide bovengrenzen onder nul, geen slechtere log loss op dezelfde populatie, geen lager aandeel beoordeelbare wedstrijden en geen kritieke regressie in productregels. Rapporteer ook resultaten per competitie, kansgroep en ontbrekend kenmerk. Bij onzekerheid verder onderzoeken. Secundaire markten vragen eigen bevestiging.
- Controleer determinisme en datalekken. Draai `npm test`, `npm run build`, `npm run format:check` en bij schermwijzigingen `npm run test:e2e`. Leg gemiste controles vast.
- Registreer besluit, bewijs, beperkingen en eigenaar. Bij terugval de proefschakelaar uitzetten en het v1-pad verifiëren. Bewaar eerdere voorspellingen. Productieactivering is een afzonderlijk besluit.

## Controle van 13 december 2026

Zie het [voorlopige besluit en meetplan](decision.md) en de [steekproef per markt](v1/planning.json). Er zijn nog geen prospectieve resultaten.

De [reproductiecontrole](../../scripts/model-v2/validation-check.mjs) vergeleek twintig competitiearchieven en negentig kalenderbestanden met de vastgelegde hashes. Twee reconstructies leverden dezelfde kenmerken op. Hertraining leverde exact het opgeslagen model en rapport op. In een tijdelijke kopie veranderden vanaf 1 december 2024 de uitslagen van 2.885 wedstrijden en 11.536 schotvelden. De kenmerken en modeluitvoer voor 2.390 rijen per markt tot en met die dag bleven gelijk. Op die dag veranderden 14 BTTS-labels en 19 labels voor meer dan 2,5 goals. De wijzigingen werkten wel door in latere wedstrijdkenmerken. Dit controleert de daggrens voor de gekozen mutatie. Historische publicatietijden blijven onzeker.

Gebruik voor herhaling de oorspronkelijke B2-map en de K1-map met inventory.json onder Node 24.22.3.

```sh
node scripts/model-v2/validation-size.mjs "$B2" > planning.json
MODEL_V2_CALENDAR_DIR="$ARCHIVE" node scripts/model-v2/validation-check.mjs "$B2"
npm test
npm run build
npm run format:check
```

## Prospectieve export

Voer `node scripts/model-v2/validation-report.mjs export.json` uit met één markt per bestand. Tot de vaste sluitdatum en de controle van het wedstrijdregister geeft het programma alleen aantallen en de status `hold`. Het [rekenwerk](../../scripts/model-v2/validation.mjs) en de [grensgevallen](../../tests/model-v2/validation.test.ts) zijn offline te controleren.

De export is een afgeleide van de oorspronkelijke B1-registraties. De controleur verifieert de unieke sleutels, tijdstippen, bronversies, kenmerken en uitkomsten tegen dat register. De applicatie kan de juistheid van een aangeleverde controleverklaring niet zelfstandig bewijzen.

- `market` is `btts` of `over25`. `records` bevat per gebeurtenis één rij met `eventKey`, `division`, `market`, `modelHash`, `kickoffUtc`, `asOf`, `v2`, `league`, `minimum`, `y` en `missing`. Gebruik UTC met Z. Kansen zijn getallen van 0 tot 1 of null. Het label is 0 of 1.
- `missing` is een lijst met ontbrekende kenmerken of onthoudingsredenen, leeg bij volledige invoer. Bij een gemist moment zijn `asOf` en de drie kansen null en vermeldt de lijst de oorzaak. Gebruik bij een uitgesloten duel `y: null` en `exclusionReason` met `rescheduled`, `cancelled` of `unsettled`.
- `review` bevat `closedAt`, het gecontroleerde aantal `expectedEvents` inclusief uitval, `registerVerified` en `criticalRegression`. Alleen een onafhankelijke reconciliatie van de volledige lijst mag `registerVerified` op true zetten. Bij ontbrekend bewijs voor de productcontrole blijft de markt op `hold`.

### Technische proef en formele reeks

Download per markt één JSON-bestand via het dashboard. Gebruik bijvoorbeeld `/api/model-v2/export?market=btts&phase=trial` en vervang `btts` door `over25` voor de tweede markt. Zonder fase levert de API de proef. Bestanden zonder fase blijven in de validator onder de strikte formele regels vallen. Download oude gemengde bestanden opnieuw na de uitrol.

- Bij `phase=trial` vallen de wedstrijden buiten de proef als hun registratievenster bij de eerste vulling van het register al gesloten was. Alleen aftrappen vóór 1 juli 2027 UTC komen in aanmerking. Het script controleert de proef apart en geeft altijd `hold`.
- Bij `phase=formal` weigert de API de download tot 8 juli 2034 om 00.00 UTC. Aftrappen vanaf 1 juli 2027 tot 1 juli 2034 UTC tellen mee. Uitslagcorrecties na de sluiting blijven buiten de evaluatie. De formele scores blijven op het dashboard verborgen, ook na de afsluiting.
- Geannuleerde en na registratie verplaatste wedstrijden blijven buiten de score en de dekking. Een wedstrijd zonder uitslag is tijdens de proef zichtbaar in de operationele telling en staat in de export als `unsettled`. Bij sluiting vervalt die wedstrijd ook voor de formele dekkingsnoemer. De Bundesliga staat apart op het dashboard.
- Controleer bij de evaluatie van de proefweek ook de onbekende aftrappen, het gebruik van de kernvariant, het aantal geregistreerde markten zonder prijs en de ouderdom van de laatste prijs per markt bij registratie. Een nieuw opgehaalde prijs krijgt een leeftijd van nul minuten. Ontbrekende prijzen verhinderen de kansvergelijking niet.
