# M1 · Voorspellen per markt

Maak `src/analysis/v2/predict.ts`, `scripts/model-v2/train.mjs` en een vast testbestand met parameters. Gebruik BTTS als primaire binaire uitkomst. Herhaal voor over 2,5 als secundaire analyse. Geen bookmakerprijzen in de trainingskenmerken.

1. Reproduceer competitie, gewogen frequentie, Poisson en minimum uit B2. Bouw een Poisson-variant met log λ per ploeg uit competitie-intercept, thuisvoordeel en aanval/verdediging. BTTS = (1−exp(−λthuis)) × (1−exp(−λuit)). Over 2,5 = 1−exp(−L) × (1+L+L²/2) met L de som.
2. Vergelijk logistische regressie p=1/(1+exp(−z)), z=intercept+som(βx). Standaardiseer op trainingsdata. Gebruik vaste L2-straf 1 zonder straf op intercept en minimaliseer opgetelde log loss plus 0,5 × som(β²). Bewaar parameters en schaalfactoren.
3. Voeg E1, F1, K2 en S1 eerst afzonderlijk toe. Registreer alle varianten inclusief verslechteringen. Train een kernvariant voor ontbrekende optionele blokken. Gebruik alleen vooraf geëvalueerde varianten, anders onthouding.
4. Selecteer op validatie. Pas eventuele sigmoidkalibratie alleen op eerdere, buiten de trainingssteekproef gemaakte voorspellingen aan. Vergrendel kenmerken, parameters en hashes. Gradient boosting blijft een later experiment als de eenvoudige modellen tekortschieten.

Test nulcoëfficiënten (p=0,5), numerieke extremen, nulvariantie, ontbrekende waarden en gelijkheid van offline en runtime-uitvoer. Lever per variant het B2-rapport en een reproduceerbaar modelbestand.
