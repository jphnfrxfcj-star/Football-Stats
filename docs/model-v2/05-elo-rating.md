# E1 · Tegenstandersterkte

Maak `src/analysis/v2/elo.ts` en `tests/model-v2/elo.test.ts`. Bouw een chronologische rating per binnenlandse competitie. Gebruik uitsluitend bekende competitieresultaten. De volgende waarden zijn reproduceerbare startinstellingen voor een experiment.

- Begin op 1500. Een nieuwe ploeg krijgt het competitiegemiddelde en een vlag voor weinig historie. Trek bestaande ratings bij een seizoenwissel 25% naar 1500.
- Verwachte thuispunten E = 1 / (1 + 10^((Ruit − Rthuis − H)/400)). Start met H=0. Test H=60 als aparte variant op validatiedata.
- Resultaat S = 1, 0,5 of 0. Na de wedstrijd krijgt thuis +20 × (S−E) en uit exact het tegengestelde. E is een verwachte score inclusief halve punten voor gelijkspel.
- Bewaar de ratings vóór de wedstrijd als kenmerken. Gebruik Europese duels hier uitsluitend in de latere kalenderproef.

Test gelijke teams zonder thuisvoordeel (E=0,5), thuiswinst (+10 en −10), remise, promovendus en seizoenwissel. Geen dubbele updates bij herimport. Een gewijzigde uitslag mag de eigen voorspelling niet wijzigen. Rapporteer per competitie het verschil met B2.
