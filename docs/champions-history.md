# G3 · Historische Champions League-uitslagen

Het serverbestand bevat de 628 wedstrijden van het hoofdtoernooi van 2022/23 tot en met 2025/26. Kwalificaties vallen erbuiten. De stand geldt na 90 minuten inclusief blessuretijd. Alleen het actuele seizoen komt uit de afzonderlijke kalender. Lees voor een analyse uitsluitend eerdere speeldagen. Het archief bevat geen historische publicatietijden en is ongeschikt voor simulaties die vereisen dat de gegevens destijds aantoonbaar beschikbaar waren.

| Seizoen | Duels | Met minstens één club uit 2026/27 | Doelpunten na 90 minuten |
| ------- | ----: | --------------------------------: | -----------------------: |
| 2022/23 |   125 |                                95 |                      372 |
| 2023/24 |   125 |                               111 |                      375 |
| 2024/25 |   189 |                               161 |                      616 |
| 2025/26 |   189 |                               148 |                      651 |

Van de 36 clubs op de [speeldag van 27 januari 2027](https://matchday-be.netlify.app/api/champions-league?date=2027-01-27) speelden er 28 in de vier eerdere hoofdtoernooien. De import koppelt de gecontroleerde namen en aliassen aan de club-ID's van Football-Data.org. De overige 38 historische clubs behouden hun naam met een lege ID. Zo telt een duel tegen zo'n tegenstander wel mee voor de bekende club. Clubs zonder eerdere wedstrijden hebben geen historische steekproef in dit archief.

## Bron en controle

De import leest uitsluitend de vier cl.txt-bestanden van [OpenFootball, revisie abfaedd](https://github.com/openfootball/champions-league/tree/abfaeddc2ee3d14f99ecc163c9ddb46cb4d67cef) onder [CC0](https://github.com/openfootball/champions-league/blob/abfaeddc2ee3d14f99ecc163c9ddb46cb4d67cef/LICENSE.md). Alle 628 datums, affiches en eindstanden vóór strafschoppen zijn bij de eerste import vergeleken met het [ESPN-archief](model-v2/calendar-coverage.md). Twee duels missen in de bron de aanduiding voor verlenging. De import corrigeert die op basis van de doelpunttijden.

- [PSV – Juventus op 19 februari 2025](https://www.espn.com/soccer/match/_/gameId/732195) stond na 90 minuten 2–1. Het vierde doelpunt viel in minuut 98.
- [Inter – Barcelona op 6 mei 2025](https://www.espn.com/soccer/match/_/gameId/733619) stond na 90 minuten 3–3. Het zevende doelpunt viel in minuut 99.

## Opnieuw genereren

Voer vanuit de projectmap met geïnstalleerde ontwikkelafhankelijkheden onderstaande opdrachten uit. De productieomgeving gebruikt alleen het gegenereerde bestand. Er zijn geen extra downloads per bezoek of databasetabellen. Controleer bij een nieuwe revisie opnieuw de verlengingen en bij een nieuw seizoen de speeldag met alle deelnemende clubs en de club-ID's.

```sh
node scripts/import-champions-history.mjs
npx vitest run tests/champions-history.test.ts
```
