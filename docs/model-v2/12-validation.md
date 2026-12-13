# V1 · Besluit per markt

Leg vóór de eerste prospectieve voorspelling in `docs/model-v2/decision.md` modelhash, populatie, voorspeltijd, primaire markt, meetperiode en uitvalregels vast. Voorstel: één voorspelling per wedstrijd 24 uur voor de toen bekende aftrap, met een tolerantie van 15 minuten. Een gemist moment wordt geregistreerd. Geen reconstructie achteraf.

- Primaire maat is het gepaarde verschil Brier(v2) − Brier(referentie) voor BTTS tegen zowel competitie als het vooraf gekozen v1-model. Gebruik dezelfde wedstrijden en een 95%-interval via 2.000 trekkingen van kalenderweken met teruglegging en vaste seed 42. Houd alle wedstrijden uit een getrokken week bijeen.
- Bepaal de benodigde looptijd vooraf uit historische weekvariatie en een minimaal relevant verschil. Leg een vaste einddatum vast. Vermijd tussentijds kiezen op gunstige resultaten.
- Voorgestelde toelating: beide bovengrenzen onder nul, geen slechtere log loss op dezelfde populatie, geen lager aandeel beoordeelbare wedstrijden en geen kritieke regressie in productregels. Rapporteer ook resultaten per competitie, kansgroep en ontbrekend kenmerk. Bij onzekerheid verder onderzoeken. Secundaire markten vragen eigen bevestiging.
- Controleer determinisme en datalekken. Draai `npm test`, `npm run build`, `npm run format:check` en bij schermwijzigingen `npm run test:e2e`. Leg gemiste controles vast.
- Registreer besluit, bewijs, beperkingen en eigenaar. Bij terugval de proefschakelaar uitzetten en het v1-pad verifiëren. Bewaar eerdere voorspellingen. Productieactivering is een afzonderlijk besluit.
