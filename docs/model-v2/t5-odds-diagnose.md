# Taak 5 · Diagnose odds-dekking La Liga

Stand op 13 december 2026, 14.50 uur (Brussel). Dit is alleen een diagnose. Er is geen code gewijzigd.

## Conclusie

La Liga valt niet weg bij Unibet. Het probleem ontstaat eerder: bij het programma. OpenFootball zet alle duels van een speeldag op de zondag, zonder aftraptijd. Pas als het Football-Data.co.uk-bestand `fixtures.csv` de echte datum en tijd geeft, krijgt een duel een geldige aftrap. Dat bestand dekt ongeveer de komende speeldag. Verder vooruit zijn de duels onbekend en dus uitgesloten, zoals bedoeld door de regel _onbekende aftraptijd is geen geldige pre-matchselectie_.

Hetzelfde geldt voor Serie A en de Bundesliga. Bij de Premier League is het erger: OpenFootball geeft overal 15.00 uur als **schijnbaar bekende** tijd. Duels op een ander uur krijgen daardoor een foute aftrap en geen Unibet-koppeling, omdat de aftrap tot op 60 seconden moet kloppen.

## Gevolgde keten

Venster: `/api/odds-board?date=2026-12-14&days=8` op productie.

| Stap                                          | La Liga                                                                     | Bewijs                           |
| --------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------- |
| 1. OpenFootball `2026-27/es.1.json`           | 10 duels (speeldag 17), alle op 20-12, geen tijd                            | bronbestand                      |
| 2. Samenvoegen met `fixtures.csv`             | 1 duel met echte aftrap (Espanyol – Celta, 14-12 20.00 UTC); 10 zonder tijd | `/api/fixtures`, `mergeFixtures` |
| 3. Oddsoverzicht (`buildOddsBoard`)           | 10 uitgesloten via `kickoffKnown === false`; 1 over                         | `src/analysis/odds-board.ts:41`  |
| 4. Unibet-koppeling (clubnaam + aftrap ±60 s) | 1 van 1 gekoppeld                                                           | productie-API                    |

Vandaag (13-12) is de keten wel volledig: 4 La Liga-duels in het programma, alle 3 nog niet begonnen duels met Unibet-prijzen.

### Andere competities, 14–21 december (OpenFootball)

| Competitie     | Duels | Zonder tijd | Opmerking                                                                   |
| -------------- | ----: | ----------: | --------------------------------------------------------------------------- |
| Premier League |    10 |           0 | Alle om 15.00 uur op 19-12: plaatshouder; productie: 11 duels, 4 met Unibet |
| La Liga        |    10 |          10 | Alle op zondag 20-12                                                        |
| Serie A        |    10 |          10 | Alle op zondag 20-12                                                        |
| Bundesliga     |     9 |           9 | Alle op zaterdag 19-12                                                      |
| Ligue 1        |     0 |           – | Geen duels in de bron voor dit venster                                      |

## Gevolgen

- Het meerdaagse odds- en combioverzicht toont voor drie competities alleen de eerstvolgende speeldag.
- Premier League-duels kunnen een **foute aftraptijd** tonen. Die is niet als onbekend gemarkeerd.
- Voor Model 2.0 (taak 4) is dit blokkerend. Een registratie 24 uur voor de aftrap heeft een betrouwbare aftrap nodig. Een plaatshouder van 15.00 uur zou een te vroege of te late voorspelling geven.

## Mogelijke oplossingen (besluit eigenaar)

1. **Plaatshoudertijden herkennen.** Markeer een speeldag waarin alle duels hetzelfde uur hebben als `kickoffKnown: false`. Dat is klein, veilig en houdt de bestaande productregel aan. Duels verdwijnen dan eerder dan dat ze fout worden getoond.
2. **Aftrap aanvullen uit een tweede programmabron.** Football-data.org staat al als terugval ingesteld en geeft echte UTC-tijden. Gebruik die alleen om een onbekende aftrap aan te vullen, met provenance en conflictmelding.
3. **Aftrap overnemen uit Unibet.** Dat wordt afgeraden: dan bepaalt de bookmaker welke wedstrijden bestaan, en dat botst met de scheiding tussen programma en prijzen.

Advies: eerst 1 (fout voorkomen), daarna 2 (dekking terugwinnen). Beide krijgen regressietests met de vastgelegde bronbestanden.

## Beperkingen

- De Unibet-feed (Kambi) is vanuit de onderzoeksomgeving niet bereikbaar. Of Unibet speeldag 17 al aanbiedt, is dus niet rechtstreeks gecontroleerd. Dat verandert de conclusie niet: de duels vallen al uit vóór de koppeling.
- De productiecijfers komen uit een samengevatte weergave van de API-antwoorden en zijn steekproefsgewijs.
- Niet onderzocht: het opslaan van prijzen met waarnemingstijdstip. Dat volgt na taak 3.
