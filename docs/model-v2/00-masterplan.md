# Matchday Model 2.0

Fase 0 · 13 december 2026 · basis 6910593. Begin in de [taakverdeling](13-implementation-tracker.md). De eerste uitvoerbare taak is B1. Deze map beschrijft het onderzoek en de uitvoeringsopdrachten. De bestaande app blijft actief.

## Beslissing die we willen nemen

Kunnen we per markt beter voorspellen dan het voortschrijdend competitiegemiddelde én de huidige schattingen? Meet daarna afzonderlijk welke wedstrijden een rangschikking selecteert. Meer voorstellen of een hoge historische frequentie bewijzen geen verbetering.

De [nulmeting](04-backtesting.md) geeft reden om eerst BTTS (beide teams scoren) te onderzoeken. Voor over 2,5 volgt een afzonderlijke controle. Andere markten blijven verkennend. Deze prioriteit en de formules zijn onderzoekskeuzes, geen bewezen effecten.

## Volgorde

1. Reproduceer de [nulmeting](04-backtesting.md) en leg [gegevenscontracten](03-data-model.md) vast.
2. Test [tegenstandersterkte](05-elo-rating.md) en daarna [gecorrigeerde vorm](06-team-form.md).
3. Onderzoek [wedstrijdbelasting](07-fatigue-and-calendar.md) en [schotstatistieken](08-match-statistics.md) afzonderlijk. Een ontbrekende kalender blokkeert alleen het betreffende experiment.
4. Vergelijk [kansmodellen](09-prediction-engine.md) en vervolgens [selecties](10-selection-engine.md). Leg de gekozen versie vast voordat nieuwe uitslagen bekend zijn.
5. Bouw de [weergave](11-user-interface.md) achter een schakelaar. Neem per markt een [besluit](12-validation.md).

Zie de [productregels](01-functional-requirements.md) en [architectuur](02-architecture.md). Gebruik de bestaande projectrollen bij een expliciete teamreview. Een taak in de planning activeert geen agent of deploy.
