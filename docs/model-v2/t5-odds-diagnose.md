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

1. **Plaatshoudertijden herkennen.** Groepeer OpenFootball-duels per competitie en speeldag (`round`, nu weggegooid door `normalizeSchedule`). Heeft een speeldag met minstens drie duels precies één combinatie van datum en tijd, dan is die tijd onbetrouwbaar: `kickoffKnown: false` met provenance _plaatshouder_, tot een tweede bron de aftrap bevestigt. Pas dit alleen toe op geplande duels die uitsluitend uit OpenFootball komen. Duels verdwijnen dan eerder dan dat ze fout worden getoond. Een echt gelijktijdige slotspeeldag wordt zo ook tijdelijk onbekend; `fixtures.csv` herstelt die binnen een week.
2. **Lege CSV-tijd mag een bekende tijd niet wissen** (`mergeFixtures`, `free-football.ts:374`). Geef een conflictmelding.
3. **Datumvergelijking in `fixtureQuotes` vervangen** door alleen de aftrap ±60 s (`combinations.ts:56`).
4. **Aftrap aanvullen uit een tweede programmabron.** Football-data.org staat al als terugval ingesteld en geeft echte UTC-tijden. Gebruik die alleen om een onbekende aftrap aan te vullen, met provenance en conflictmelding.
5. **Nullcontrole op clubnamen** in de Unibet-koppeling (`unibet.ts:133-135`).
6. **Aftrap overnemen uit Unibet.** Afgeraden: dan bepaalt de bookmaker welke wedstrijden bestaan, en dat botst met de scheiding tussen programma en prijzen.

Advies: 1 tot en met 3 en 5 eerst (fouten voorkomen), daarna 4 (dekking terugwinnen). Elk krijgt een regressietest met de vastgelegde bronbestanden, waaronder een duel om 00.30 uur Madrid.

## Controle door Luna

Luna (Sonnet) bevestigde de hoofdlijn en vond met tijdelijke tests extra uitvalpunten:

- **Lege CSV-tijd wist een bekende aftrap.** In `mergeFixtures` wint het latere item. Een `fixtures.csv`-regel zonder tijd zet een bekende OpenFootball-tijd op onbekend, zonder conflictmelding.
- **Datumgrens.** `fixtureQuotes` vergelijkt de UTC-datum van de prijs met de lokale brondatum. Bij een aftrap tussen 00.00 en 02.00 uur lokale tijd worden correct gekoppelde prijzen weggegooid. Dat is zeldzaam, maar het gebeurt. `sourceDate` is bovendien lokaal bij OpenFootball en Londens bij de CSV.
- **Ook de datum is een plaatshouder.** OpenFootball zet een speeldag op één dag. Een duel dat op zaterdag of maandag speelt, valt in de verkeerde dagfilter.
- **Onbekende clubs.** `canonicalClubName` geeft `null`; twee onbekende clubs met dezelfde aftrap matchen dan elkaar in `unibetOdds` en nemen een plek in de selectie in.
- **Criterium.** Het oorspronkelijke voorstel ("alle duels hetzelfde uur") gaf valse positieven, zoals Premier League speeldag 38 en Bundesliga speeldag 34, die echt gelijktijdig beginnen. Het criterium hierboven is daarop aangescherpt. In de Premier League-bron hebben 25 van de 38 speeldagen één identieke tijd.
- **`.slice(0, 24)`** speelt in het oddsoverzicht geen rol, omdat daar altijd fixtures worden meegegeven.

## Beperkingen

- De Unibet-feed (Kambi) is vanuit de onderzoeksomgeving niet bereikbaar. Of Unibet speeldag 17 al aanbiedt, is dus niet rechtstreeks gecontroleerd. Dat verandert de conclusie niet: de duels vallen al uit vóór de koppeling.
- De productiecijfers komen uit een samengevatte weergave van de API-antwoorden en zijn steekproefsgewijs.
- Niet onderzocht: het opslaan van prijzen met waarnemingstijdstip. Dat volgt na taak 3.
