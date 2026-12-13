# Taken per model

Fase 0 is uitgewerkt. B1 is geïmplementeerd met [contracttests](../../tests/model-v2/contracts.test.ts). De tabel is een werkverdeling, geen automatische modelwissel. Kies bij een nieuwe sessie de uitvoerder of delegeer een afgebakende taak aan een beschikbare subagent. Een modelnaam verleent geen extra rechten. De projectrollen en limiet van drie gelijktijdige subagents bij teamreviews blijven gelden.

| Uitvoerder | Voorkeur in deze omgeving | Werk                                              |
| ---------- | ------------------------- | ------------------------------------------------- |
| Sol        | gpt-6.2-sol               | Standaard voor code en integratie                 |
| Astra      | gpt-6.3-astra             | Statistische keuzes, evaluatie en kritieke review |
| Terra      | gpt-6.1-terra             | Visuele controle op desktop en mobiel             |
| Luna       | gpt-6-luna                | Afgebakende testdata en documentatie              |

Bij beperkte beschikbaarheid kan Sol meerdere technische taken na elkaar uitvoeren. Houd de beoordeling van het experiment apart. Gebruik Luna alleen met expliciete voorbeelden. Geen model hoeft de hele repository opnieuw uit te schrijven.

| Fase | ID en opdracht                                                  | Uitvoerder | Vereist                                                      | Controle        | Status       |
| ---- | --------------------------------------------------------------- | ---------- | ------------------------------------------------------------ | --------------- | ------------ |
| 0    | [P0 Ontwerp en bestaande nulmeting](00-masterplan.md)           | Astra-rol  | —                                                            | Broncontrole    | Uitgewerkt   |
| 1    | [B1 Contract en validatie](03-data-model.md)                    | Sol        | P0                                                           | Astra           | Ter controle |
| 1    | [T1 Synthetische grensgevallen voor B1 en B2](03-data-model.md) | Luna       | B1                                                           | Sol             | Ter controle |
| 1    | [B2 Reproductie en evaluator](04-backtesting.md)                | Astra      | B1, T1                                                       | Sol             | Gepland      |
| 2    | [E1 Elo](05-elo-rating.md)                                      | Sol        | B2                                                           | Astra           | Gepland      |
| 3    | [F1 Vorm](06-team-form.md)                                      | Sol        | E1                                                           | Astra           | Gepland      |
| 4    | [K1 Kalenderdekking en adapter](07-fatigue-and-calendar.md)     | Sol        | B1                                                           | Astra           | Gepland      |
| 4    | [K2 Belasting](07-fatigue-and-calendar.md)                      | Sol        | K1, B2                                                       | Astra           | Gepland      |
| 5    | [S1 Schoten](08-match-statistics.md)                            | Sol        | B2                                                           | Astra           | Gepland      |
| 6    | [M1 Kansmodel](09-prediction-engine.md)                         | Astra      | F1, K2 en S1 of gedocumenteerde uitval van optionele blokken | Sol             | Gepland      |
| 6    | [M2 Selectieproef](10-selection-engine.md)                      | Sol        | M1                                                           | Astra           | Gepland      |
| 7    | [U1 Proefcomponent](11-user-interface.md)                       | Sol        | M2                                                           | Terra           | Gepland      |
| 7    | [U2 Visuele regressie](11-user-interface.md)                    | Terra      | U1                                                           | Sol             | Gepland      |
| 8    | [V1 Validatie en besluit](12-validation.md)                     | Astra      | M2, U2                                                       | Projecteigenaar | Gepland      |

## Kopieerbare startopdracht

> Start bij B2 op de versie met B1 en T1. Lees AGENTS.md, PROJECT_CONTEXT.md en 04-backtesting.md. Controleer eerst de openstaande reviews. Reproduceer de audit in een geïsoleerde checkout en documenteer afwijkende bronhashes. Gebruik de synthetische voorbeelden voor de evaluator.

Voor volgende taken vervang je ID en resultaat door de gekoppelde opdracht. T1 levert uitsluitend synthetische invoer en verwachte uitkomsten onder `tests/model-v2/fixtures/` voor de voorbeelden uit B1 en B2. Geen eigen modelregels.

## Overdracht

13 december 2026 — B1 en T1 staan ter controle. T1 bevat [historische revisies](../../tests/model-v2/fixtures/history.ts) en [daggrenzen en referentiescores](../../tests/model-v2/fixtures/backtesting.json). De dagvoorbeelden gebruiken alleen datums. De controle van de uitkomsten met de evaluator hoort bij B2.

Gebruik per taak een eigen branch vanaf de versie met de benodigde voorgangers. Noteer in de taakregel de status (bezig, geblokkeerd, ter controle of afgerond) en link naar het bewijs. Vermeld in de PR gebruikte uitvoerder, invoerversie, gewijzigde bestanden, tests, uitkomst, beperkingen en volgende taak. Laat bij gelijktijdig werk de coördinator de tabel samenvoegen. Een review kent geen automatische vervolgopdracht toe.
