# E1 · Tegenstandersterkte

Maak `src/analysis/v2/elo.ts` en `tests/model-v2/elo.test.ts`. Bouw een chronologische rating per binnenlandse competitie. Gebruik uitsluitend bekende competitieresultaten. De volgende waarden zijn reproduceerbare startinstellingen voor een experiment.

- Begin op 1500. Een nieuwe ploeg krijgt het competitiegemiddelde en een vlag voor weinig historie. Trek bestaande ratings bij een seizoenwissel 25% naar 1500.
- Verwachte thuispunten E = 1 / (1 + 10^((Ruit − Rthuis − H)/400)). Start met H=0. Test H=60 als aparte variant op validatiedata.
- Resultaat S = 1, 0,5 of 0. Na de wedstrijd krijgt thuis +20 × (S−E) en uit exact het tegengestelde. E is een verwachte score inclusief halve punten voor gelijkspel.
- Bewaar de ratings vóór de wedstrijd als kenmerken. Gebruik Europese duels hier uitsluitend in de latere kalenderproef.

Test gelijke teams zonder thuisvoordeel (E=0,5), thuiswinst (+10 en −10), remise, promovendus en seizoenwissel. Geen dubbele updates bij herimport. Een gewijzigde uitslag mag de eigen voorspelling niet wijzigen. Rapporteer per competitie het verschil met B2.

## Historische BTTS-proef op 13 december 2026

Voer vanuit de projectmap `node scripts/model-v2/evaluate-elo.mjs "$TMPDIR/matchday-model-audit" > elo.json` uit met de twintig [B2-bestanden](04-backtesting.md). De uitvoer bevat de bronhashes, parameters en scores. Per competitie krijgen alle duels van één dag hun ratings vóór verwerking van die dag. Nieuwe clubs starten op het langjarig gemiddelde van 1500. De vlag voor weinig historie geldt bij minder dan twintig eerdere duels van minstens één ploeg.

Om het effect op beide ploegen scoren te isoleren gebruiken we het B2-competitiegemiddelde q als vertrekpunt. Voor x = |Rthuis − Ruit + H| / 100 geldt logit(p) = logit(q) + β × (x − gemiddelde x uit training). De logistische regressie leert één coëfficiënt met straf β²/2 op de som van de logverliezen. De vier oorspronkelijke competities leveren de training (2023/24 na een aanloopseizoen) en de validatie (2024/25, 1.329 wedstrijden). De Brier-score was 0,247567 voor H=0 en 0,248019 voor H=60. De gekozen variant H=0 gebruikt β=−0,076672 en gemiddelde x=0,778314. De Bundesliga is apart beoordeeld met diezelfde instellingen.

### Eerder bekeken seizoen 2025/26

Een negatief verschil betekent een lagere Brier-score met Elo. Het indicatieve 95%-interval gebruikt 2.000 gepaarde trekkingen met teruglegging van volledige kalenderweken (maandag tot zondag, seed 42). De schatting houdt het getrainde model vast. De uitsplitsingen per competitie zijn verkennend.

| Groep         | Duels | Competitie | Met Elo  | Verschil  | Interval               |
| ------------- | ----- | ---------- | -------- | --------- | ---------------------- |
| referenceFour | 1347  | 0.249234   | 0.248694 | -0.000540 | [-0.001169, +0.000104] |
| E0            | 360   | 0.245823   | 0.245480 | -0.000343 | [-0.001434, +0.000759] |
| SP1           | 341   | 0.247423   | 0.247137 | -0.000286 | [-0.001673, +0.001148] |
| I1            | 360   | 0.250639   | 0.250180 | -0.000459 | [-0.001668, +0.000641] |
| F1            | 286   | 0.253918   | 0.252724 | -0.001195 | [-0.002342, -0.000158] |
| D1            | 286   | 0.235305   | 0.235726 | +0.000421 | [-0.000807, +0.001725] |

Het kleine voordeel in de vier oorspronkelijke competities is onzeker. De log loss daalde daar van 0,691621 naar 0,690533. In D1 namen beide fouten toe. Gebruik deze variant als vergelijkingspunt voor F1 en beoordeel het effect van vorm opnieuw op dezelfde wedstrijden.
