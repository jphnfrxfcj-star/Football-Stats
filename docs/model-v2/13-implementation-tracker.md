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
| 1    | [B2 Reproductie en evaluator](04-backtesting.md)                | Astra      | B1, T1                                                       | Sol             | Ter controle |
| 2    | [E1 Elo](05-elo-rating.md)                                      | Sol        | B2                                                           | Astra           | Ter controle |
| 3    | [F1 Vorm](06-team-form.md)                                      | Sol        | E1                                                           | Astra           | Ter controle |
| 4    | [K1 Kalenderdekking en adapter](07-fatigue-and-calendar.md)     | Sol        | B1                                                           | Astra           | Ter controle |
| 4    | [K2 Belasting](07-fatigue-and-calendar.md)                      | Sol        | K1, B2                                                       | Astra           | Ter controle |
| 5    | [S1 Schoten](08-match-statistics.md)                            | Sol        | B2                                                           | Astra           | Ter controle |
| 6    | [M1 Kansmodel](09-prediction-engine.md)                         | Astra      | F1, K2 en S1 of gedocumenteerde uitval van optionele blokken | Sol             | Ter controle |
| 6    | [M2 Selectieproef](10-selection-engine.md)                      | Sol        | M1                                                           | Astra           | Ter controle |
| 7    | [U1 Proefcomponent](11-user-interface.md)                       | Sol        | M2                                                           | Terra           | Ter controle |
| 7    | [U2 Visuele regressie](11-user-interface.md)                    | Terra      | U1                                                           | Sol             | Ter controle |
| 8    | [V1 Validatie en besluit](12-validation.md)                     | Astra      | M2, U2                                                       | Projecteigenaar | Ter controle |

## Kopieerbare startopdracht

> Lees [het voorlopige besluit](decision.md) op model-v2/v1-validation. Controleer het meetplan en de uitvoerbaarheid van de registratie voordat de eerste voorspelling wordt opgeslagen.

Voor volgende taken vervang je ID en resultaat door de gekoppelde opdracht. T1 levert uitsluitend synthetische invoer en verwachte uitkomsten onder `tests/model-v2/fixtures/` voor de voorbeelden uit B1 en B2. Geen eigen modelregels.

## Overdracht

13 december 2026 — [B2-resultaten](04-backtesting.md) en [evaluator](../../scripts/model-v2/evaluate.mjs) staan ter controle. De B1- en T1-voorbeelden zijn doorlopen. Sol controleert T1 en B2. [E1](05-elo-rating.md) is historisch doorgerekend en staat ter controle. [F1](06-team-form.md) is doorgerekend en staat ter controle. [K1](calendar-coverage.md) is geïnventariseerd. [K2](07-fatigue-and-calendar.md) staat ter controle. Het advies is voorlopig geen correctie voor rust of Europese uitduels toe te passen. [S1](08-match-statistics.md) is doorgerekend. [M1](09-prediction-engine.md) staat ter controle. [M2](10-selection-engine.md) staat ter controle. Historische prijzen missen waarnemingstijden. De prijsproef gebruikt synthetische voorbeelden. [U1](11-user-interface.md) staat ter controle. De proef is standaard uit. [U2](11-user-interface.md) staat ter controle. [V1](decision.md) staat ter controle. Beide markten blijven in onderzoek. Er loopt nog geen prospectieve registratie.

Gebruik per taak een eigen branch vanaf de versie met de benodigde voorgangers. Noteer in de taakregel de status (bezig, geblokkeerd, ter controle of afgerond) en link naar het bewijs. Vermeld in de PR gebruikte uitvoerder, invoerversie, gewijzigde bestanden, tests, uitkomst, beperkingen en volgende taak. Laat bij gelijktijdig werk de coördinator de tabel samenvoegen. Een review kent geen automatische vervolgopdracht toe.
