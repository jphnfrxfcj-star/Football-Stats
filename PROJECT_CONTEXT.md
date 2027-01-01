# Matchday — projectcontext en AI-overdracht

Laatst inhoudelijk bijgewerkt: 24 december 2026. Dit document beschrijft de
huidige app en de afspraken achter de implementatie. Lees dit eerst in een nieuwe
AI-sessie; inspecteer daarna alleen de relevante code. Oude chatberichten en de
chronologische toevoegingen in README.md kunnen verouderde tussenstappen bevatten.

## Jupiler Pro League

Wedstrijden en Analyse ondersteunen B1 via Football-Data.co.uk, met Basis op de beschikbare historie. Het programma combineert het Belgische deel van de rolling fixtures-CSV met het ESPN-scorebord bel.1 per dag (`server/providers/espn-schedule.ts`): een week terug tot drie weken vooruit voor gevraagde dagen, anders zeven dagen terug en veertien vooruit, 6 uur cache. ESPN vult alleen aan: bij dezelfde wedstrijd (seizoen + thuis- en uitploeg) krijgt de CSV voorrang; uitgestelde of afgelaste wedstrijden en onbekende clubnamen worden overgeslagen, nooit geraden. ESPN-namen zoals ‘Racing Genk’ en ‘Zulte-Waregem’ staan als alias in `belgianClubs`. De resultatencontrole gebruikt ESPN bel.1, met een eigen kopie van hoogstens vijf minuten oud (`#results` achter het adres). Zonder die eigen kopie las ze de kalender van zes uur en kwamen uitslagen van België en Portugal uren te laat. Vanaf 2026/27 blijft de sleutel seizoen plus thuis- en uitploeg stabiel bij datumwijzigingen. Voor oudere Belgische seizoenen onderscheidt de speeldatum wedstrijden tussen dezelfde ploegen. Een onbekende Belgische clubnaam of ontbrekende bron blokkeert de andere competities niet. Fase 2: Unibet België-prijzen via de Kambi-lijst `football/belgium/jupiler_pro_league` (groep 1000094965; elke wedstrijd vraagt twee nagekeken clubnamen en exact dezelfde aftrap), en België telt mee in Spotlight en de combizoeker. Onbekende Unibet-clubnamen worden gelogd als ‘Unibet club not mapped’ en nooit geraden. Pro en de Model 2.0-registratie blijven buiten België: met Pro gekozen tonen Belgische rijen Basis.

## Eredivisie en Primeira Liga

Sinds 24 december 2026 staan N1 en P1 in Wedstrijden, Analyse, Odds, Spotlight en Combi's, met dezelfde opzet als België (`extraDivisions` in `src/domain/competitions.ts`):

- Uitslagen en statistieken: Football-Data.co.uk, vijf seizoenen. Kalender: OpenFootball `nl.1` voor Nederland; ESPN `por.1` voor Portugal (`espnCalendars`), omdat OpenFootball daar één plaatshouderdatum per speelronde geeft.
- Een bronstoring in België, Nederland of Portugal laat alleen die competitie weg en activeert de terugvalbron niet. De terugvalbron gebruikt voor deze drie geen quotum van Football-data.org.
- Pro geldt in België, Nederland en Portugal alleen voor Over 1,5 ([toets](docs/m3/extra-leagues.md)); Over 2,5 en beide ploegen scoren blijven op Basis. De registraties en het meetplan van Model 2.0 omvatten deze competities niet. De bookmakerprijzen uit `fixtures.csv` tellen er niet mee; odds komen van Unibet.
- Clubnamen koppelen alleen via `dutchClubs` en `portugueseClubs`. `tests/ned-por.test.ts` controleert alle clubs van de laatste vijf seizoenen en dat geen naam bij twee clubs hoort.
- Bij een nieuwe competitie gaat de versie in `multiNamespace` omhoog, anders blijven bewaarde speeldagen zonder die competitie staan. De nachtelijke taak wist dezelfde sleutels.

## Weekendtest (vrijdagtest)

`/weekend` volgt vaste onderdelen zonder inzet: slotprijsmodel 1 en 2 (1X2 en Over/Under 2,5, odds 2–3, hoogstens drie per weekend), ‘Laatste 20’ (Over 1,5, odds 1,15–1,40, minstens 3% verwacht voordeel) en het oordeel ja/twijfel/nee van de gebruiker. Opzet, historische cijfers en beperkingen staan in [docs/vrijdagtest.md](docs/vrijdagtest.md). Geen effect op Basis, Pro, odds of combi’s, en los van de W17/W10-proef.

- `netlify/functions/friday-trial.ts` start `friday-trial-background.ts` (`server/friday/run.ts`): vrijdag 11.00 UTC Over 1,5; vrijdag vanaf 18.10 of zaterdag vanaf 08.10 UTC de slotprijskeuzes, na de vrijdagse update van Football-Data; dinsdag 15.00 UTC en bij elke andere run de uitslagen. Een registratie is onveranderlijk. Uitzetten: `FRIDAY_TRIAL=false`.
- Slotprijsmodel 2 (`model2.ts`, `model2.json`, `state2.json`, training in `scripts/friday/train2.py`) loopt mee met dezelfde wedstrijden, prijzen en regel als versie 1 en staat apart in `<vrijdag>/prices2`.
- Unibet weigert de Netlify-servers soms twee tot drie uur (http-410), vaak begin van de avond; draaien vanuit Frankfurt hielp niet (24 december). Na drie geweigerde lijsten stopt een run zonder registratie en probeert een later tijdstip het opnieuw: Over 1,5 tot 14.00 UTC, slotprijzen tot 22.00 UTC en zaterdag van 8.00 tot 11.00 UTC. De kansen in de bèta hebben Unibet niet nodig: zonder antwoord toont de pagina de laatste odds (hoogstens zes uur oud) of alleen de kansen met de laagste odd die waarde heeft.
- De server vraagt prijzen op per vijf duels, met `type=2,6` (uitslag en goals). Unibet kapt een antwoord zonder foutmelding af bij 2.000 prijzen; alleen `range` verraadt dat. Een afgekapt antwoord telt niet: die duels worden één voor één opnieuw gevraagd (`weekendEvents` in `server/friday/unibet.ts`). De odds, analyses en combi’s van de app vragen elk duel al apart op.
- Slotprijsmodel 2 krijgt daarnaast een eigen registratie met de odds van bet365 uit `fixtures.csv` (`<vrijdag>/bet365`), met dezelfde regel en een aparte score. Die loopt vóór de Unibet-aanvraag en gaat dus door als Unibet weigert. Over 1,5 staat niet in dat bestand en heeft geen reserve.
- `netlify/functions/daily-odds.ts` start elke dag om 06.20 UTC `daily-odds-background.ts` (`server/friday/daily.ts`): Unibet-odds van alle 18 competities voor de komende acht dagen, één record per UTC-dag in `matchday-friday-v1-odds`. De pogingen om 08.20, 10.20 en 13.20 UTC vullen alleen een ontbrekend of onvolledig record. Doel is latere training op koersbeweging; geen effect op de huidige modellen. Status op `/opvolging`. Uitzetten: `DAILY_ODDS=false`.
- `/slotprijs` leest `/proef/slotprijs` (`price-beta.ts`). Bij openen start hoogstens één berekening per vijf minuten, en alleen als de vorige ouder is dan een half uur (`price-beta-background.ts`). De matchanalyse toont dezelfde kansen onder de marktenlijst (`ClosingPrices.tsx`, `?voor=analyse`), naast de odd van de gekozen bookmaker; die start pas een nieuwe berekening als de lijst ouder is dan drie uur en toont niets als het duel niet in de weeklijst staat. De bèta overschrijft `beta/latest`, telt niet mee in de test en leest `fixtures.csv` hoogstens elke drie uur.
- Training en vastlegging gebruiken 18 competities; keuzes, oordelen en de standaardweergave van de bèta alleen de acht doelcompetities (`ownLeagues` in `src/domain/fridayReport.ts`). Unibet-namen koppelen alleen via de nagekeken lijst in `src/domain/weekend-clubs.ts`; onbekende namen staan in `unmapped` van de registratie. De modellen (`model.json`, beginstand `state.json`) gelden voor 2026/27; hertrain ze vóór een nieuw seizoen met `scripts/friday/`. Alle clubs in die lijst hebben een lokaal logo (`src/domain/weekend-logos.ts`); voeg bij een nieuwe club ook het logo toe.
- Opslag in Netlify Blobs `matchday-friday-v1` (previews: `matchday-friday-test`). Oordelen staan apart (`…-oordeel`) onder de hash van een willekeurige browsercode. `/proef/oordeel` controleert de aftrap met de serverklok. Geen account of persoonsgegevens.

## Meldingen

- Eén melding per week, zodra de vrijdaglijst voor het eigen oordeel voor het eerst is opgeslagen (`onList` in `runFriday`). Aan- en uitzetten per toestel op `/weekend` (`PushPanel.tsx`, `src/lib/push.ts`).
- `/proef/melding` (`netlify/functions/push.ts`): GET geeft de publieke sleutel, POST stuurt meteen een bevestiging en bewaart het toestel alleen als die aankomt, DELETE vergeet het. De server belt uitsluitend de pushdiensten van Google, Apple, Mozilla en Microsoft. Opslag in Netlify Blobs `matchday-friday-v1-push` onder een hash van het adres, los van de browsercode. Verlopen toestellen verdwijnen bij de volgende verzending.
- De VAPID-sleutel wordt op de server afgeleid van het bestaande servergeheim (`vapidKeys`), zoals de interne tokens. Er is geen extra omgevingsvariabele. Verandert dat geheim, dan moeten toestellen de melding opnieuw aanzetten.
- `public/sw.js` toont alleen meldingen en bewaart geen pagina's. Safari op iPhone staat meldingen alleen toe als de app op het beginscherm staat (`manifest.webmanifest`). Die app heeft eigen opslag; de browsercode gaat mee via ‘Link van een ander toestel plakken’.

## Mijn bets

- `/bets` leest en schrijft `/proef/bets` (`netlify/functions/bets.ts`). Een bet telt één tot twaalf duels uit de acht competities, hoogstens één markt per duel, met eigen odd en een optionele inzet. Noteren gaat vanuit de marktenlijst in de matchanalyse (‘Noteer als bet’); het concept staat in `localStorage` (`matchday:bet-draft`).
- De serverklok weigert een bet als een van de duels al begonnen is. Opslag in Netlify Blobs `matchday-friday-v1-bets` onder de hash van dezelfde anonieme browsercode als de oordelen. Geen account, naam of bookmakerlogin; de gebruiker kan elke bet verwijderen.
- Bij het openen vult de server uitslagen en slotkansen aan uit het seizoensbestand van Football-Data (dinsdag en vrijdag). De slotkans is `AvgC` zonder marge. Voor Over 1,5 bestaat die prijs niet en telt de laatste bewaarde dagprijs vóór de aftrap; andere markten tonen geen slotprijs.
- ‘Tegenover slot’ is de slotkans maal de eigen odd, min één, per duel. Een verloren combi verandert de score van de andere duels niet. De pagina geeft geen advies en verandert geen model.

## Basis en Pro vergelijken

Odds toont één kans per rij. De kolomkop noemt het model. Bij terugval van Pro op Basis staat Basis onder het percentage. Het gekozen model bepaalt voordeel, modelodd en kansvolgorde. Als Pro geen waarde heeft, geldt Basis. Matchanalyse volgt dezelfde keuze voor komende duels met bekende aftrap: de kaarten onder ‘Kansen in één oogopslag’, de kolom met de modelkans in ‘Odds versus statistiek’, het verschil met de prijs en de uitleg per kaart. Markten zonder Pro-schatting (1/X/2, Over 3,5) houden Basis en noemen dat; heeft het hele duel geen Pro-schatting, dan staat er één regel in plaats van labels. Zolang Pro laadt, tonen alleen de Pro-markten een laadvlak: er verschijnt nooit eerst een Basis-kans die daarna verspringt. Voor afgelopen duels geldt Basis. Odds haalt alleen bij keuze Pro en een ondersteunde markt de gedeelde dagschattingen op. De vergelijking in Matchanalyse blijft bij beide keuzes beschikbaar. Dit heeft geen invloed op de registraties of de combiregels.

## M3 · Over 1.5

De [historische vergelijking](docs/m3/README.md) onderzoekt afhankelijkheid van de tegenstander, scoringsdroogte en teamsterkte. In de nationale matchanalyse toont ‘Wie maakte de goals?’ per ploeg de laatste tien duels en de specifieke thuis- of uitreeks uit de bestaande gegevens. De M3-combinatie is het Over 1,5-deel van Pro (zie Model 2.0 hieronder); Basis behoudt de bestaande berekening. De achtergrondtaak van Model 2.0 registreert de gewogen Over 1,5-kans en de vaste M3-combinatie samen op T−24 uur in de bestaande JSON-velden. De proef verschijnt op /model-v2 tot 1 juli 2027 UTC. Alleen de M3-registratie uitschakelen kan met `M3_SHADOW=false`. Zie de [proefopzet](docs/m3/README.md). De profielgroepen rechtvaardigen voorlopig geen automatische straf.

## G1–G3.1 · Champions League

Goedgekeurde uitrol na de [G0-analyse](docs/g0/README.md) en budgetcontrole. Onder Wedstrijden verschijnt op speeldagen een apart kalenderblok met competitiefilter, programma en uitslagen. G2 en G3 zijn goedgekeurd voor Unibet-lijstprijzen, clubidentificatie, de ploegfilter en wedstrijdanalyse. Geen kwalificaties, Europese modelkansen of combi’s. De vijf nationale competities en Model 2.0 blijven gescheiden.

G3.1 vervangt de uitklapbare analyse door één gedeeld dialoogvenster. Op mobiel schuift het van onderen in beeld. Wedstrijden en Analyse openen Overzicht, Odds opent het tabblad Odds. Statistieken en Onderling gebruiken dezelfde historische steekproef. Europese prijzen staan los van de nationale modellen en filters. Prijzen blijven beperkt tot de beschikbare 1/X/2-markt van Unibet België. Bij sluiten blijft de gekozen dag en ploeg behouden.

GET /api/champions-odds?date=YYYY-MM-DD leest één gedeelde Unibet België-lijst op aanvraag voor toekomstige duels. Deze prijzen verschijnen op Wedstrijden, Analyse en Odds. Controleer bij een seizoenswissel de 36 club-ID’s, namen, logo’s en Kambi-koppelingen. Alleen een unieke combinatie van deelnemers, thuisrol, aftrap en drie open prijzen telt. Geen individuele detailaanvragen. De lijst geldt vijf minuten, bij uitval blijft de laatste prijs tot zes uur beschikbaar met oorspronkelijk tijdstip en na vijftien minuten een waarschuwing. CHAMPIONS_ODDS_ENABLED=false schakelt die koppeling na herdeploy uit.

GET /api/champions-analysis/{id} combineert bij het openen de [628 historische duels](docs/champions-history.md) met de huidige kalender. Alleen eerdere speeldagen tellen mee voor de laatste vijf CL-duels, doelpuntfrequenties en onderlinge ontmoetingen na 90 minuten. Geen extra databasekolommen of geplande taken. Controleer bij een volgend seizoen ook de archiefdekking.

De bestaande achtergrondtaak voor het programma leest na het nationale werk Football-Data.org v4 CL met de bestaande sleutel en het ingestelde seizoen. Dagelijks, op speeldagen ongeveer elk halfuur. De gegevens zijn geen liveverslag. Eén versie met Brusselse dagindex in provider_cache, geen migratie. Bij uitval blijft de laatste geldige versie tijdelijk zichtbaar met waarschuwing. GET /api/champions-league?date=YYYY-MM-DD leest alleen de gevraagde dag, met twee minuten CDN-cache bij succes. Zonder sleutel, in demo of met CHAMPIONS_LEAGUE_ENABLED=false staat de uitbreiding uit. Herdeploy na een wijziging. Controleer bij problemen de achtergrondlog op 'Champions League prepared' of 'Champions League refresh unavailable'. De ligafase moet 36 clubs met elk acht wedstrijden bevatten. Nieuwe knock-outduels verschijnen zodra beide clubs bekend zijn.

De [parallelle proef met schoten en tegenstandersterkte](docs/m3/quality.md) slaat op T−24 uur ook de vaste Over 1,5-kandidaat op in dezelfde JSON-registratie. Het bestaande rapport toont de gepaarde resultaten onder `quality` tot 1 juli 2027 UTC. Alleen deze kandidaat uitschakelen kan via `M3_QUALITY_SHADOW=false`. Geen effect op de getoonde kansen of combi’s.

## Onderzoek Model 2.0

Zie het [masterplan](docs/model-v2/00-masterplan.md) en de [taken per model](docs/model-v2/13-implementation-tracker.md). Fase 0 documenteert het ontwerp en de bestaande nulmeting. B1 voegt een offline gegevenscontract toe voor historische reconstructie. Zie de [gegevensspecificatie](docs/model-v2/03-data-model.md) voor de invoer en tijdsgrenzen. De [proefweergave](docs/model-v2/11-user-interface.md) toont bij inschakeling een afzonderlijk fictief voorbeeld onder de modelkansen op de wedstrijdpagina. De cijfers staan los van de geopende wedstrijd. De proef is standaard uit. Er is geen wijziging aan live voorspellingen, de combizoeker of prijsselectie. Het [V1-meetplan](docs/model-v2/decision.md) beschrijft de toekomstige formele meting (vanaf 1 juli 2027).

Sinds 13 december 2026 draait Model 2.0 **parallel** mee (technische proef, taak 3–7): `netlify/functions/model-v2-shadow.ts` start elke 15 minuten `server/model-v2/run.ts`. Die houdt een wedstrijdregister bij (`mv2_fixtures` met revisies), registreert per duel en markt (`btts`, `over25`) één keer 24 uur ±15 minuten voor de toen bekende aftrap het competitiegemiddelde, het huidige model (minimum van gewogen en Poisson) en M1, bewaart de Unibet-prijzen met waarnemingstijdstip en voegt uitslagen als versies toe. Registraties zijn onveranderlijk; een gemist venster wordt nooit achteraf ingevuld. De berekening (`server/model-v2/features.ts`) weigert een ander model dan hash `88413f34…98a3` en reproduceert de onderzoekspijplijn exact (`tests/model-v2/shadow-parity.test.ts`). `/model-v2` toont de prestaties en dekking; `/api/model-v2/export?market=` levert de controle-export voor `validation-report.mjs`. Model 2.0 verandert geen live kansen, odds of combi’s. Bovenaan kies je ‘Basis’ (het huidige gewogen model) of ‘Pro’ (`src/lib/model-choice.ts`, bewaard in `matchday:model`, uit in de demo). **Pro voegt de twee onderzoeksmodellen samen tot één model**: M2 (de Model 2.0-pijplijn, hash `88413f34…`) voor `btts` en `over25`, M3 (`over15-blend-v1`) voor `over15`; alle andere markten blijven op Basis (`src/analysis/pro.ts`). `/api/model-v2/estimates?date=` levert alle drie de markten (30 min. cache, sleutel `v2`). Met Pro gekozen gebruiken odds-overzicht (kans én voordeel), matchanalyse, wedstrijdkiezer, spotlight (`/api/spotlight?model=pro`) en de prijscontrole van de combizoeker de Pro-kans; zonder schatting valt een rij terug op Basis. De combiselectie zelf blijft op de historische frequentie; Pro vervangt in de prijscontrole het minimum van gewogen en Poisson door één Pro-kans, met dezelfde historievereisten en marge. De metingen (registratie T−24u, M3-paren, formele export) blijven ongewijzigd en gescheiden. Elk combivoorstel toont de modelkans op de hele combi (product van de selectiekansen, als onafhankelijk behandeld; Pro waar gekozen en beschikbaar, anders Basis = laagste van gewogen en goalsmodel) naast de kans die de combi-odd nodig heeft en de eerlijke odd (`comboChance`). Ontbreekt één selectiekans, dan staat er ‘onbekend’. Met Pro gekozen ordent de combizoeker de voorstellen op het modelvoordeel van de hele combi (kans × combi-odd − 1, hoogste eerst; variatie beslist bij bijna-gelijke stand); met Basis blijft de bestaande volgorde. Welke selecties in aanmerking komen, verandert niet. Deze versie werkt met migratie 002 en schakelt automatisch over na [migratie 003](docs/model-v2/result-versions.md). Alleen 003 ondersteunt correcties naar een eerder opgeslagen stand. Gebruik `MODEL_V2_SHADOW=false` om de registratie te stoppen. De achtergrondtaak controleert uitslagcorrecties tot 31 dagen terug. De onderstaande werking beschrijft de huidige app.

De [controle-export](docs/model-v2/12-validation.md) gebruikt standaard de technische proef (`phase=trial`). De proef kan alleen `hold` opleveren. Vanaf 1 juli 2027 toont het dashboard alleen de operationele dekking en bronkwaliteit van de formele reeks. De server blokkeert de formele export tot 8 juli 2034 om 00.00 UTC. Beoordeel daarna de gegevens onafhankelijk. De Bundesliga telt apart mee in het dekkingsoverzicht en blijft buiten de vergelijking.

De Unibet-koppeling vraagt bij een lijst wedstrijden alleen de betrokken competities op. Controleer bij uitval de servermeldingen `Unibet request failed` (competitie, stap, foutcode), `Unibet skipped malformed items` en `Unibet no matching event`. Een geslaagde directe controle van de bron bewijst op zichzelf geen beschikbaarheid via Netlify.

## Product en werkwijze

Matchday is een voetbalanalysewebapp: de relatie tussen historische statistieken
en bookmakerodds staat centraal. De gebruiker wil een snelle, overzichtelijke app,
met voorkeur voor Unibet België en geen dure verplichte voetbal-API-licentie.

- Repository: https://github.com/jphnfrxfcj-star/Football-Stats.git
- Productie: https://matchday-be.netlify.app/
- Branch: `main`. Pushes naar deze branch starten de Netlify-deploy.
- Gebruikelijke samenwerking: wijzigingen implementeren, passend testen,
  committen en na autorisatie pushen. De gebruiker heeft dit in de lopende sessie
  herhaaldelijk toegestaan. Meld een push niet als geverifieerde live-deploy.
- Teamreviews gebruiken de projectrollen in `.codex/agents/` en de werkwijze in
  `docs/team-review.md`. Vijf specialisten (webdesigner, functioneel analist,
  developer, infra en architect) onderzoeken en toetsen voorstellen; de
  gebruiker beslist per voorstel. Review is geen toestemming voor implementatie.
  De configuratie beperkt parallelle subagents tot drie en erft model/permissies.
  Bij data-inladen/schaalbaarheid worden infra en architect betrokken; bij ervaren
  wachttijd ook de webdesigner. Extra rollen komen zo nodig in een volgende ronde.
- Communicatie is Nederlands. De interface ondersteunt Nederlands en Engels.
- Bestaande branding: groen/wit, Matchday-activiteitssymbool, lokale clublogo’s,
  sobere geïntegreerde odds. Geen grote groene prijsblokken op de analysepagina.
- De app heeft geen accounts, betalingen of automatische weddenschapplaatsing.

## Routes en schermen

| Route         | Gedrag                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`           | Dashboard: programma met 1/X/2-odds, spotlight, combizoeker, combihistoriek. Datum-, competitie- en ploegkeuze met clublogo’s.                                                 |
| `/analyse`    | Wedstrijdkiezer met datum, competitie- en ploegkeuze; opent een echte matchanalyse.                                                                                            |
| `/match/:id`  | Matchanalyse, odds versus statistiek, concept-betbuilder, modelkansen, vorm, goalmarkten, wedstrijd- en spelerstatistieken, H2H en recap.                                      |
| `/combis`     | Apart geladen pagina met maximaal negen compacte combivoorstellen, instelbare doelodds, historische drempel en variatie.                                                       |
| `/odds`       | Apart geladen marktenoverzicht per geschatte modelkans, met beschikbare bookmakerprijzen en een link naar de analyse.                                                          |
| `/model-v2`   | Dashboard van de Model 2.0-proef: registraties, dekking en vergelijking met het huidige model.                                                                                 |
| `/opvolging`  | Overzicht van alle tests en metingen met hun status; menu-item op elk toestel. Op telefoon en tablet vervangt het ‘Model’ in de tabbalk; ‘Ons model’ staat daar in deze lijst. |
| `/bets`       | Mijn bets: eigen bets noteren vóór de aftrap en vergelijken met de slotprijs.                                                                                                  |
| `/weekend`    | Weekendtest: eigen oordeel over Over 1,5, slotprijsmodel en ‘Laatste 20’ met tussenstand.                                                                                      |
| `/slotprijs`  | Bèta: slotprijsmodel 2 per wedstrijd met de odds van Unibet van dat moment.                                                                                                    |
| `/combiproef` | De virtuele W17/W10-weekendproef (stond eerder bovenaan `/model-v2`).                                                                                                          |

‘Ons model’ opent een uitlegvenster. ‘Matchanalyse’ mag niet hetzelfde modelvenster
openen; op een matchpagina brengt die navigatie je naar boven in de huidige analyse.

Vormgeving volgt [DESIGN.md](DESIGN.md) (Petrol B1.2, Manrope, zand en zacht petrol).
Telefoon en tablet (tot 1050 px): compacte kopregel met logo, modelkeuze en taal,
zwevende tabbalk onderaan (op tablet smal en gecentreerd). Vanaf 721 px volgt de
inhoud de desktopindeling. Desktop (vanaf 1051 px) houdt de zijbalk. De ploegkiezer
opent tot 1050 px als onderblad. Op alle breedtes start het dashboard bij het programma; de
slogan, overzichtstegels en de banner zijn weg (de h1 blijft voor schermlezers).
Het dashboard en `/analyse` delen `FixtureFilters`: een dagstrip (gisteren t/m
overmorgen) met kalenderknop (het echte datumveld) en twee chips voor competitie en
ploeg. Een andere competitie wist de ploegkeuze; een andere datum wist beide filters.
De ploegkiezer toont clubs met logo per competitie, alleen uit de gekozen speeldag,
zonder extra API-aanvraag.
`FixtureRow`: status links (aftraptijd, ‘Einde’, ‘Live’), thuis- en uitploeg onder
elkaar met de score per ploeg (winnaar vet), pijltje rechts. Vóór de aftrap staan de
1/X/2-odds eronder (telefoon) of rechts (desktop); rijen zonder prijzen tonen geen
lege odds-regel. Desktop toont bij afgelopen wedstrijden ruststand, Over 2.5 en BTTS.
Bij ‘Alle competities’ zijn rijen gegroepeerd per competitie; binnen een groep blijft
de bronvolgorde. Op telefoon en tablet vervangt een kaart naar `/combis` de
combizoeker op het dashboard.
`/analyse` laadt daarnaast `api.oddsBoard(date, 1)` en toont per komende wedstrijd
modelkans en odd voor 1, X, 2, Over 2.5 en BTTS (favoriet gemarkeerd). Zonder dat
antwoord werkt de lijst gewoon verder.
Matchanalyse: vaste tabbalk (telefoon), ‘Wat is uitgekomen?’ als ✓/✗-lijst, odds als
compacte lijst per markt (details en ‘Toevoegen aan builder’ via uitklappen; desktop
toont ook impliciete kans en verschil), goals en wedstrijdstatistieken gespiegeld
(thuis | markt | uit). ‘Kansen in één oogopslag’, ‘Wat valt op?’ en ‘De vorm onder de
loep’ zijn bewust ongewijzigd.
Uitklapblokken hebben een chevron rechts; uitleg opent via een ⓘ-knop in een onderblad
(`InfoSheet`). Hover-stijlen gelden alleen op apparaten met een muis
(`@media (hover: hover)`). Op telefoons kan de pagina niet zijwaarts schuiven
(`overflow-x: clip`); iOS-datumvelden krijgen `appearance: none` en blijven in hun vak.

## Stack en belangrijke bestanden

- React 19, TypeScript, Vite; eigen lichte routeafhandeling via History API.
- Netlify Functions voor de API, Supabase voor serveropslag en caching.
- Node 22 LTS, minimaal 22.12; zie `.nvmrc` en `netlify.toml`.
- `src/App.tsx`: navigatie, routes, taalkeuze en modelvenster.
- `src/components/`: de schermen en herbruikbare interface.
- `src/api.ts`, `src/lib/http.ts`: browser-API en begrensde retries.
- `src/analysis/engine.ts`, `probability.ts`, `config.ts`: eigen analysemodel.
- `src/analysis/combinations.ts`: historische kwalificatie en combizoeker.
- `src/analysis/bet-evidence.ts`: bewijs voor markten en gecombineerde voorwaarden
  binnen één wedstrijd.
- `src/analysis/program-prices.ts`: 1/X/2-prijzen uit één bookmaker kiezen.
- `src/domain/combo-history.ts`: onveranderlijke voorstellen en uitkomstbeoordeling.
- `src/components/useComboHistory.ts`: browseropslag van de historiek.
- `server/service.ts`: coördinatie van databronnen, caches en analyses.
- `server/providers/`: gratis voetbalbronnen, ESPN, Unibet en oddsvergelijkingen.
- `server/repositories/supabase.ts`, `memory-cache.ts`: opslag en korte geheugencache.
- `netlify/functions/api.ts`: gevalideerde API-grens.
- `server/nightly-refresh.ts`, `netlify/functions/nightly-*.ts`: geplande updates.
- `src/i18n/`: vaste Engelse vertalingen en taalvoorkeur; geen vertaaldienst.

## Competities en bronnen

De gratis multiprovider ondersteunt acht competities, centraal gedefinieerd in
`src/domain/competitions.ts`:

| Divisie | Competitie         | ESPN-code | Legacy API-ID |
| ------- | ------------------ | --------- | ------------- |
| E0      | Premier League     | eng.1     | 39            |
| SP1     | La Liga            | esp.1     | 140           |
| I1      | Serie A            | ita.1     | 135           |
| F1      | Ligue 1            | fra.1     | 61            |
| D1      | Bundesliga         | ger.1     | 78            |
| B1      | Jupiler Pro League | bel.1     | 144           |
| N1      | Eredivisie         | ned.1     | 88            |
| P1      | Primeira Liga      | por.1     | 94            |

- **OpenFootball**: seizoensprogramma’s en beschikbare uitslagen.
- **Football-Data.co.uk**: CSV met eindstanden, ruststanden, historie,
  wedstrijdstatistieken en periodieke bookmakerprijzen. Fair use: hooguit twee
  automatische downloads per week. Huidige bestanden en `fixtures.csv` worden daarom
  gecachet tot dinsdag 14.00 of vrijdag 18.00 UTC (`footballDataTtl`); de nachtelijke
  update hergebruikt een bewaarde kopie. Recente uitslagen komen tussendoor van ESPN.
- **Football-data.org**: onafhankelijke terugval voor programma en uitslagen van
  de vijf grote competities. Servervariabele `FOOTBALL_DATA_ORG_KEY`; nooit `VITE_`.
  Huidig seizoen 15 minuten gecachet, vorig seizoen één dag; gedeeld maximum
  negen aanvragen per minuut. Geen bookmakerodds of verzonnen wedstrijdstatistieken.
  Vult ook onbekende aftrappen aan (alleen bevestigde tijden, `fillKickoffs`).
- **ESPN**: aanvullende uitslagen en spelerstatistieken. Primaire host
  `site.web.api.espn.com`; `site.api.espn.com` is fallback en kan vanaf Netlify 403 geven.
- **Unibet België / openbare Kambi-feed**: beschikbare pre-matchodds, gekoppeld aan
  gecontroleerde competitie-, team- en aftrapgegevens.
- Een optionele The Odds API-feed bestaat; een betaalde sleutel is niet vereist
  voor de standaardwerking. API-Football is een legacy optionele provider.
- Er zijn **geen actieve SofaScore-, Flashscore- of LiveScore-scrapers**.

Gebruik vaste, gecontroleerde clubaliases; onbekende clubs niet blind samenvoegen.
Fixture-identiteit bij de huidige dubbele competities is seizoen + thuisteam +
uitteam. Een uitgestelde aftrap mag geen nieuwe fixture creëren. Dit is niet zonder
meer bruikbaar voor bekers of meerdere ontmoetingen met dezelfde thuis/uitcombinatie.

## Datakwaliteit en modelregels

- `null` betekent onbekend, niet nul. Een echte gerapporteerde nul telt wel mee.
- Geen verzonnen uitslagen, odds, spelers, minuten of statistieken bij bronuitval.
- Gebruik alleen historie van vóór de betreffende aftrap en voorkom dat toekomstige
  waarnemingen historische kwalificatie verbeteren.
- Historie kan maximaal vijf competitieseizoenen omvatten. Promovendi hebben soms
  minder data; lagere divisies worden niet automatisch toegevoegd.
- CSV-uitslagen/statistieken krijgen voorrang bij bronconflicten. Provenance en
  conflicten blijven inspecteerbaar. Aftrappen worden correct naar UTC omgerekend.
- Onbekende aftraptijd is geen geldige pre-matchselectie.
- Een OpenFootball-speeldag (`round`, minstens drie duels) met één gedeelde datum en tijd
  geldt als plaatshouder: `kickoffKnown: false` met een conflictmelding, tot een tweede
  bron (`fixtures.csv`) de aftrap bevestigt. Een bron zonder tijd wist nooit een bekende
  aftrap op dezelfde datum.
- Een getimede prijs koppelt alleen aan een bekende aftrap (±60 s). De prijsdatum mag de
  lokale brondatum of de UTC-datum van die aftrap zijn. Onbekende clubnamen koppelen nooit.
- Modelkansen zijn eigen, ongekalibreerde schattingen. Goalmarkten gebruiken gewogen
  frequenties/Beta-prior; 1/X/2 gebruikt een Poisson-model. Geen externe predictions.
  Modelversie 1.1.0: aanvullende H2H-duels wegen maximaal 0,35 en halveren continu
  elke 365 dagen; gedeelde wedstrijden tellen één keer met hun hoogste relevante gewicht.
  Recente teamvorm blijft zwaarder: duels 1–5 gewicht 1, 6–10 0,75, 11–20 0,45;
  relevante thuis/uitpositie ×1,1. Transfers/blessures/opstellingen zijn geen modelinvoer.
- Historische frequentie is **niet** de voorspelde slaagkans van een selectie of combi.
- Modelvoordeel wordt alleen met voldoende recente, geschikte odds berekend;
  momentopnames met onbekend tijdstip worden niet als actuele value gepresenteerd.

## Odds: belangrijk bij bugs en uitbreidingen

Programma en spotlight vragen odds gericht voor hun wedstrijden op. Gebruik daar
niet opnieuw alleen de algemene feed: die selecteert maximaal 24 wedstrijden voor
de komende acht dagen, waardoor een gekozen speeldag buiten de selectie kan vallen.
Matchanalyse vraagt specifiek de geopende wedstrijd op. Lijst- en eventcaches
worden gedeeld tussen deze aanvragen.
Elke geslaagde Unibet-lezing (competitielijst of wedstrijd) bewaart ook een kopie van maximaal 6 uur (`…:last-good`, `LAST_GOOD_SECONDS`). Weigert de feed (bv. HTTP 410 sinds 13 december) of houdt een andere instantie de lock vast, dan gebruikt de server die kopie. Quotes behouden hun oorspronkelijke waarnemingstijd; de bronmelding vermeldt dan dat een deel eerder is opgehaald. In de app gelden prijzen met een waarneming ouder dan 15 minuten als momentopname: klokje op Odds, ‘· momentopname’ in het programma en ‘Eerder opgehaald … · controleer de prijs’ in de matchanalyse. Gestarte wedstrijden vallen er zoals altijd uit.
Voor 1/X/2 in het programma gebruikt de server de volledige reeks open prijzen uit de gekoppelde Unibet-competitielijst (vijf minuten geldig). De waarnemingstijd wordt bij het ophalen vastgelegd. Bij ontbrekende of onvolledige reeksen wordt de wedstrijd apart opgevraagd. Spotlight, Odds, combi’s en analyses blijven de volledige markten ophalen.

De combizoeker vraagt odds gericht op voor alle nog komende wedstrijden uit de
gekozen periode, eveneens buiten de algemene limiet van 24 wedstrijden. Hij toont
de bronmelding bij de resultaten, ook bij gedeeltelijke of volledige bronuitval.

Het odds-overzicht gebruikt dezelfde gecachete wedstrijdhistorie als de combizoeker
en vraagt prijzen gericht voor de komende wedstrijden op. Het toont negen bestaande
prijsmarkten per modelkansgroep (70%+, 50–69%, onder 50%, onbekend). Voor markten
zonder ondersteunde modelkans of voldoende bewijs blijft de kans onbekend. De
historische thuis-/uitfrequenties zijn waarnemingen, geen modelkans. Onvolledige of
verouderde historie wordt uitgesloten. Bij bronuitval blijven kansen zichtbaar
zonder verzonnen prijzen; momentopnames worden als zodanig gelabeld. Dit overzicht
wijzigt de selectie- en kwalificatieregels van de combizoeker niet.

- Odds en decimalen volgen de taal (`src/lib/format.ts`): 1,85 in het Nederlands, 1.85 in het Engels. Marktnamen houden een punt (Over 2.5).
- Elke pagina gebruikt `PageHeader`; gedeelde kaarten, koppen en knoppen staan in `src/uniform.css`. `PageBoundary` biedt herladen aan als een pagina niet laadt, bijvoorbeeld na een nieuwe release.
- Programma toont compacte 1/X/2-prijzen, zonder prijstegels, onder de teams.
- Gestarte en afgelopen wedstrijden staan onder ‘Gestart en afgelopen’, na de nog te spelen wedstrijden, zonder prijzen. Ze tonen Live/Einde met de (eind)stand; zonder livefeed heet een wedstrijd tot twee uur na de aftrap ‘Bezig’, daarna ‘Uitslag volgt’.
- Matchanalyse: bronnen, ophaaltijden en bronopmerkingen staan achter één ⓘ ‘Bronnen en opmerkingen’ in de kop; meldingen over ontbrekende of verouderde data (DataNotice) blijven zichtbaar. Clublogo’s tonen geen afkorting meer; alleen zonder logo verschijnt de korte naam.
- Matchanalyse-lijst: de vijf kans/odd-vakjes staan er meteen (met laadanimatie) en vullen aan zodra het odds-overzicht binnen is; een vaste statusbalk zoals op Wedstrijden meldt laden, ontbrekende odds of een storing en biedt ‘Odds opnieuw laden’. De lijst wacht niet op de odds.
- Wedstrijden, Matchanalyse en Odds & kansen delen tijdens een bezoek één gekozen dag (`src/lib/shared-date.ts`, niet bewaard: herladen begint bij vandaag). Odds toont bij een voorbije dag vandaag, zonder de dag op de andere pagina's te wijzigen.
- Odds & kansen gebruikt dezelfde dagstrook als Wedstrijden en Matchanalyse (gekozen dag met buren plus kalender), zonder dagen vóór vandaag en tot 13 dagen vooruit.
- `/combis` kan selecteren op ‘Laatste duels’ (historische eis) of ‘Pro-kans’ (`minimumRate=0`, `anyForm`): dan tellen alleen Over 1,5, Over 2,5 en beide ploegen scoren met een prijs en minstens de gekozen Pro-kans, en komt de hoogste kans van de hele combi eerst (`rankByProbability`). Zonder Pro-schattingen volgt een melding. De homepage en de historische eis blijven gelijk.
- In combivoorstellen staan historie en onderbouwing per selectie achter een ⓘ-knop (sheet op mobiel, dialoog op desktop).
- Gebruik één bookmaker per wedstrijdregel; geen mix van prijzen tussen bookmakers.
  Een volledige reeks heeft voorrang op een onvolledige; bij gelijke dekking heeft
  Unibet voorkeur. Een alternatief moet zichtbaar bij naam staan.
- Geen bookmakerodds op afgelopen wedstrijden; toon uitslagen/recap.
- De spotlight kan een andere markt tonen dan 1/X/2. Beschikbare programmaodds
  bewijzen dus niet dat de specifieke spotlightmarkt beschikbaar is.
- Dashboard heeft een herlaadknop en één automatische herkansing na circa 65 seconden
  bij ontbrekende prijzen, rekening houdend met de korte CDN-cache.
- Spotlight en matchodds hebben ook een herlaadmogelijkheid.
- Unibet kan vanaf Netlify tijdelijk onbereikbaar zijn. Geen garantie op volledige
  of live odds; een lege bron mag niet worden vervangen door fictieve prijzen.
- CSV-odds zijn momentopnames, geen bevestigde actuele bookmakerdeals.

## Uitval en alternatieve gegevens

Sinds 17 september 2026 kan Football-Data.co.uk naar localhost doorverwijzen.
De downloader volgt alleen HTTPS-redirects binnen hetzelfde brondomein (www mag
wijzigen). Een omleiding naar localhost wordt vóór de vervolgaanvraag geweigerd.

- `ResilientFootballProvider` probeert de bestaande multiprovider eerst. Alleen
  bronuitval of een bezette broncache activeert de terugval; database-autorisatie-
  en configuratiefouten blijven fouten. Na uitval één minuut geen nieuwe primaire poging.
- Programma: Football-data.org → zelfstandig OpenFootball → eerder opgeslagen
  fixtures, maximaal zeven dagen oud. Alle getoonde terugvalgegevens hebben
  `availability` met bron en oorspronkelijke update-tijd. Geen bron en geen
  bruikbare opslag geeft een fout, geen schijnbaar lege wedstrijdlijst.
- Analyse: huidig en vorig seizoen van Football-data.org, aangevuld met opgeslagen
  statistieken uitsluitend bij overeenkomende eindstanden. Automatische voorstellen
  gebruiken alleen de twee opgehaalde seizoenen wanneer eerdere wedstrijden van
  beide teams een bevestigde uitslag hebben (of geannuleerd/uitgesteld zijn).
  Ontbrekende ruststanden blijven null en kwalificeren niet voor rustmarkten.
- Kan deze historie niet volledig worden bevestigd, dan toont de analyse beschikbare
  uitslagen en opgeslagen historie als `partial`. Combibuilder en spotlight sluiten
  die data uit, ook bij een lagere historische drempel. De interface legt dit uit.
  Onvoldoende steekproeven blijven onder de bestaande selectievoorwaarden vallen.
- Opgeslagen fixtures worden nooit opnieuw opgeslagen met een kunstmatig nieuwe
  waarnemingstijd. Ontbrekende statistieken/ruststanden wissen bekende gegevens
  niet wanneer de bevestigde eindstand gelijk blijft.
- Dezelfde terugval geldt bij de nachtelijke programma-update; de rapportage telt
  `fallbackFixtures`. Namespace multiprovider `v6`, compacte combihistorie `v5`;
  de compacte cache bewaart ook beschikbaarheidsstatus, waarschuwingen en tijdstip.
- Bronmeldingen verschijnen bij programma, wedstrijdkiezer, analyse, spotlight en
  combivoorstellen, in Nederlands en Engels. Echte odds blijven onafhankelijk nodig.

## Twee verschillende builders

### Combi van verschillende wedstrijden

`ComboFinder` en `suggestCombinations` combineren uitsluitend echte beschikbare
prijzen bij dezelfde bookmaker:

- 2 tot maximaal 8 wedstrijden; **elke ploeg maximaal één keer in dezelfde combi**,
  ook over meerdere dagen en ongeacht thuis/uit. Rayo–Espanyol en Elche–Espanyol
  mogen bijvoorbeeld niet samen op hetzelfde voorstel.
- Elke individuele odd minimaal 1,10.
- Homepage: doelodd 2–3, maximaal 3 voorstellen, historie 5/10/20 wedstrijden,
  drempelkeuze 80/90/100% per team; standaard 100%.
- Aparte combipagina: doelbereik instelbaar tussen 2 en 20; maximaal 9 voorstellen;
  historische drempels 50/60/70/80/90/100%.
- Elke selectie moet de drempel halen voor **beide teams**, met een volledige
  waargenomen steekproef. Ontbrekende waarnemingen kwalificeren niet als succes.
- Homepage blijft een eenvoudige historische x2–3-zoeker: geen beoordelingselector
  of verplichte prijsfilter. De ingestelde historische eisen blijven ongewijzigd.
- Combipagina start met **Toon voorstellen met beoordeling**. Alle historisch
  passende selecties met bruikbare odds blijven beschikbaar. Voorstellen worden
  gerangschikt op hun zwakste prijsbeoordeling: beide modellen boven break-even,
  tegenstrijdig, beide eronder, of niet beoordeelbaar. Dit is diagnostische
  rangschikking, geen bewezen betere bettingstrategie. Waarschuwing op elke kaart.
- Expliciete optie **Alleen ruime modelmarge (experimenteel)** behoudt de strenge
  filter: minstens 20 waargenomen marktuitslagen per ploeg, minstens 5 relevante
  thuis-/uitduels en beide modellen ≥5 procentpunten boven `100 / odd`.
  Geen verplichte H2H-steekproef; geen versoepeling bij hogere doelodds/variatie.
- Actuele prijsbeoordeling vraagt een feedprijs die maximaal 15 minuten geleden is
  waargenomen (`observedAt`), of anders gewijzigd (`updatedAt`). Cachehits verversen
  deze tijd nooit. Onbekende/verlopen/snapshotprijzen krijgen geen actuele marge.
- De uitgebreide pagina toont aantallen per beoordeling, afwijzingsredenen en
  maximaal twaalf afzonderlijke kandidaten, ook als geen combi mogelijk is.
  Bij de experimentele filter staat hoeveel verschillende wedstrijden overblijven.
  Geen samengestelde combiwinstkans. Historie en voorspelling blijven onderscheiden.
- `combo-assessment.ts`: gewogen frequentie/Beta-prior en Poisson met gewogen
  aanval/verdediging, inclusief rustmarkten. Laatste 10, trend 5 tegenover vorige 5,
  thuis/uit en gedateerde H2H inspecteerbaar. Geen nieuwe geleerde parameters.
- Onderzoek: `docs/combo-model-review.md` (eerste audit) en
  `docs/combo-policy-review.md` (huidige productkeuze en nieuwe eindtest 2025/26).
  De extra eindtest omvat 1.347 wedstrijden naast de oorspronkelijke 2.565.
  Minimumregel en sigmoidkalibratie tonen geen brede overtuigende winst boven de
  eenvoudige competitiebaseline. Geen bewijs van winstgevendheid van de prijsfilter.
- Ondersteunde markten: over 0.5/1.5/2.5/3.5, under 2.5, BTTS en eerste helft over
  0.5/1.5. Corners, kaarten en spelersmarkten zitten niet in deze combizoeker.
- ‘Meer variatie’ (standaard op de combipagina) zet een wedstrijd in hoogstens een derde van
  de voorstellen en liefst niet in twee voorstellen na elkaar; verschillende markten krijgen
  voorrang. Elk voorstel krijgt daarvoor een eigen zoektocht zonder de wedstrijden die hun
  deel al hadden, want de sterkste selectie zit anders in elk voorstel. Bij te weinig
  wedstrijden mag een wedstrijd stap voor stap vaker terugkomen; het aantal voorstellen daalt
  daar niet door. De startpagina toont om dezelfde reden drie voorstellen met verschillende
  wedstrijden. ‘Dichtst bij het midden’ mag wel herhalen. De historische eisen veranderen
  niet en variatie belooft geen hogere kans.
- De nieuwste prijs wordt vóór de modelcontrole gekozen; geen oudere gunstige prijs
  selecteren omdat de nieuwste afvalt. De zoekboom onderzoekt ook uitbreidingen van
  al geldige combinaties binnen de doelodds, tot de bestaande limieten.
- Het zoeken is begrensd op 50.000 bezochte combinatiestappen, bij variatie verdeeld over de
  voorstellen. Geen resultaat is geen wiskundig bewijs dat geen enkele combinatie mogelijk is.
- Bij handmatig verversen met dezelfde combi-instellingen blijft de complete vorige momentopname zichtbaar tot ophalen én berekenen slagen. Bron- of workerfouten behouden kaarten/details en het oorspronkelijke tijdstip. Gewijzigde filters verbergen de vorige set. Analyselinks in combikaarten hebben een icoon, NL/EN-label en minstens 44 px aanraakhoogte op mobiel.
- Voorstellen en beoordelingen blijven een expliciet gedateerde momentopname tijdens het lezen; geen automatische herberekening elke 30 seconden. ‘Combi zoeken / verversen’ haalt opnieuw data op en vernieuwt het beoordelingsmoment. Opslaan blijft de echte aftraptijd controleren.
- Data laden start pas na ‘Doe een voorstel’. Doelodds/rangschikking aanpassen
  gebruikt bestaande data; de historische drempel of het venster wijzigen kan
  een nieuwe API-aanvraag doen. Geen extra providerfetch per weergegeven voorstel.

### Betbuilder binnen één wedstrijd

`BetWorkbench` laat 2–6 markten uit dezelfde wedstrijd kiezen. Het toont gezamenlijke
historische waarnemingen. **Vermenigvuldig die losse odds niet**: overlappende
markten zijn afhankelijk. De echte gecombineerde prijs en beschikbaarheid moeten
bij de bookmaker worden bevestigd; een handmatig ingevoerde prijs is expliciet gelabeld.

## Combihistoriek

- Echte voorstellen worden alleen lokaal opgeslagen na een klik op het lege favorietensterretje, vóór de aftrap. Homepage en combipagina tonen een gevuld sterretje voor opgeslagen voorstellen. Nogmaals klikken verwijdert de combi uit de historiek. Het gevulde sterretje staat ook op kaarten in de historiek en verwijdert ze daar direct. Kaartkoppen gebruiken vaste kolommen voor status, odd en ster; metadata staat op aparte regels. Opslagfouten staan direct bij de voorstellen. Nieuwe zoekresultaten worden niet automatisch opgeslagen; bestaande historiek blijft behouden.
- Browserkey: `matchday:combo-history:v1`; demo gebruikt een aparte suffix `:demo`.
  Demovoorstellen worden niet automatisch opgeslagen.
- Geen Supabase-historiektabel en geen synchronisatie tussen apparaten/accounts.
- Maximaal 200 voorstellen; bij een volle of onleesbare opslag volgt een melding.
  Bestaande data niet stilzwijgend wissen of overschrijven.
- Eerste snapshot blijft vast: bookmaker, individuele odds, aftrappen, markt,
  historische hits, venster, drempel en opslagtijd. Nieuwe snapshots bewaren ook
  beoordelingswijze (`history`/`review`/`strict`), modelversie, modelscores, controlemarge/status en eventuele
  prijsobservatietijd. Deze velden zijn optioneel; oude historie blijft leesbaar.
  Deduplicatie per bookmaker en
  verzameling fixture/marktselecties, niet op later gewijzigde prijzen.
- Uitslagen laden alleen bij openen/verversen van de historiek, in batches via
  `/api/results?ids=...` (maximaal 50 IDs per aanvraag), zonder zware analysefetch.
- Status: open, uitgekomen, niet uitgekomen, niet te beoordelen. Ontbrekende of
  geannuleerde resultaten zijn geen automatisch verlies. Rustmarkten vragen een
  bekende ruststand. Eén verloren leg maakt de combi verloren; alle gewonnen is gewonnen.
- JSON-export en verwijderen per voorstel beschikbaar. Geen ROI-/winstclaim en
  geen reconstructie van tips die vóór invoering nooit opgeslagen zijn.

## Spelers

Spelerdata wordt pas na ‘Spelers bekijken’ geladen. De rapportage gebruikt de laatste
vijf teamduels vóór aftrap. Alleen bevestigde optredens tellen mee; ongebruikte
wisselspelers niet. Minuten zijn niet voldoende beschikbaar, dus presenteer geen
per-90-statistieken. Shots, shots on target, fouls, assists/kaarten zijn afhankelijk
van daadwerkelijke brondekking. Benoem ontbrekende wedstrijden en dekking.

## Opslag, performance en updates

- Het dashboard vraagt `/api/program?date=`: de dagfixtures plus uitsluitend al opgeslagen, geldige Unibet-competitielijsten (één bulkleesactie, nooit een lock, wachttijd of bookmakeroproep; maximaal 300 ms, daarna zonder prijzen). Alleen gekoppelde volledige open 1/X/2-reeksen tellen; de oorspronkelijke waarnemingstijd blijft. De browser controleert bij elk hergebruik de vijf minuten vanaf de oorspronkelijke waarneming. Bij verlopen prijzen vraagt hij de odds apart op. Alleen een nieuwe programmalading vult de gedeelde wedstrijdlijst voor Analyse. Is de dekking volledig, dan volgt geen aparte `/api/odds`-aanvraag; anders precies één normale aanvraag, waarvan het antwoord wordt samengevoegd met de opgeslagen prijzen (prijskeuze neemt per markt de nieuwste quote). `/api/fixtures` blijft ongewijzigd; de client deelt de fixtures met Analyse via de browsercache. Een gewone lijst als antwoord wordt behandeld als fixtures zonder prijzen.
- Handmatig ‘Programma bijwerken’ geldt alleen voor die dag; een datumwissel zet de vernieuwing terug zodat geldige opgeslagen lijsten worden hergebruikt.
- Zonder prijzen behoudt de odds-regel zijn hoogte (lege vakjes) en toont het programma één vaste statusbalk (‘Odds laden…’, ‘Nog geen odds voor N wedstrijden’, foutmelding of uitleg) met een zichtbare herlaadknop. Rijen verschuiven niet bij laden, lege prijzen of herstel (getest op 360/390/768/1360 px, NL en EN).
- Eerste dashboardlading vraagt alleen dagfixtures. Competitiefilters volgen uit die fixtures; programma verschijnt vóór Spotlight, dat later geen wedstrijden omlaag schuift. Tijdens het ophalen staat een vaste programma-laadstructuur. De browser registreert één lokale `matchday:initial-program` User Timing-measure voor een document dat op `/` start; dit is tijd tot React-commit, geen paintmeting.
- Aftrapomzetting (`londonKickoff`) hergebruikt één `Intl.DateTimeFormat` per tijdzone; de offset wordt nog steeds per datum bepaald (getest tegen de vorige implementatie over een volledig seizoen en beide tijdwissels voor alle vijf competitietijdzones).
- Het dagprogramma gebruikt een selectief providerpad: OpenFootball/CSV voor de gevraagde dag en ESPN-herstel alleen voor die dag. Volledige zeven dagen-herstel blijft beschikbaar bij seizoen-/historieaanvragen. De vijfminutenfixturescache en oorspronkelijke bronwaarnemingstijden blijven gelden.
- **Dataverkeer (sinds 1 januari 2027).** De gratis Supabase-limiet is 5 GB per maand; de voorbereiding per vijf minuten ging erover. De taak start nog elke vijf minuten, maar `server/activity.ts` bepaalt of ze werkt. Een API-aanvraag zet een merkteken (`activity:visit:v1`, hoogstens één keer per vijf minuten). Bezoek in het laatste half uur: alles zoals hieronder. Anders elk half uur van 7 tot 24 uur Brussel, met aparte wedstrijdprijzen elke twee uur. Na twee dagen zonder bezoek elke drie uur, prijzen elke zes uur. Zonder bezoek blijft een voorbereide dag 1.900 seconden geldig, behalve als een wedstrijd bezig is of bijna begint. Weigert Unibet, dan slaat de taak de aparte prijzen van de komende week over. De logregel vermeldt `database: { requests, bytes }` (ongecomprimeerd). Model 2.0 leest alle dagen nog één keer per uur; de andere drie kwartieren alleen als het register een aftrap rond T−24 uur kent.
- In live gratis-bronmodus bereidt een Netlify scheduled function iedere vijf minuten de huidige Brusselse dag voor via een background function. `PROGRAM_PREWARM_ENABLED=false` schakelt dit uit; bezoekers kunnen nog steeds zelf de cache vullen. Een aparte voorbereidingslock voorkomt dat trage achtergrondtaken bezoekers blokkeren; bij een volledig koude start kunnen achtergrondtaak en bezoekersgroep tegelijk vullen. Een gemiste run/lege cache kan nog traag zijn. Deze taak veroorzaakt extra Function-invocations en bronwerk; controleer het verbruik na deploy.
- Na vandaag bereidt de taak ook de zeven volgende Brusselse kalenderdagen voor, ook als er vandaag geen wedstrijden zijn. De primaire gratis provider leest die dagen in één ronde per competitie. Een aparte weeklock, één gezamenlijke opslag van wedstrijden en één schrijfactie voor alle zeven dagcaches (ook lege dagen) beperken databasewerk. De normale bezoekersroute blijft beschikbaar bij uitval. De weektaak gebruikt per betrokken competitie één gedeelde Unibet-lijst voor geplande wedstrijden met bekende aftrap, met maximaal twee lijsten tegelijk. Dagprogramma en Unibet-prijzen blijven vijf minuten geldig. Een late run, onvolledige lijst of eerdere vervaldatum kan nog een normale aanvraag nodig maken. Controleer het veld `week` in de log van `program-prewarm-background` en het extra database- en bronverbruik.
- E1–E3 bereiden parallel ook de detailprijzen en de historische gegevens voor de komende zeven dagen voor. Voor maximaal 60 unieke gekoppelde Unibet-wedstrijden per ronde (vroegste eerst) gebruikt de taak de bestaande bulkcache en hoogstens drie gelijktijdige detailaanvragen. Dit kan bij volledige verversing tot 720 extra detailaanvragen per uur opleveren. De worker vernieuwt Unibet-lijsten en details met hoogstens 255 seconden resterende geldigheid proactief. De bezoekerscache behoudt de oorspronkelijke geldigheid. De betaalde vergelijkingsfeed wordt hiervoor nooit aangeroepen. Historiek en Spotlight delen één bronlezing over de week als de caches van actieve dagen niet allemaal nog 330 seconden geldig zijn. De bewaartijd is 15 minuten. Onvolledige dagen worden overgeslagen. Controleer `week.odds` en `week.previews` in de log.
- E4 start bij eendaagse aanvragen voor Odds en Spotlight de gratis prijslezing tijdens de historische berekening als het gecachete programma eerder klaar is. Bij een afwijkend programma worden prijzen voor de definitieve wedstrijden opgevraagd. Met een betaalde vergelijkingssleutel wacht de server op de definitieve selectie.
- E5 meet in de browser via `performance.getEntriesByType('measure')` de tijd vanaf de eerste paginanavigatie of een scherm- of datumkeuze. De namen zijn `matchday:program`, `matchday:program-odds`, `matchday:odds-board`, `matchday:picker` en `matchday:picker-board`. Twee animatieframes na de React-update benaderen het moment waarop het resultaat zichtbaar is. De metingen blijven lokaal.
- Na succesvolle dagvoorbereiding haalt dezelfde achtergrondtaak de Unibet-prijzen op voor nog te spelen wedstrijden van vandaag met bekende aftrap. De taak gebruikt de bestaande cache van vijf minuten, zonder betaalde vergelijkingsfeed. Bij een bronstoring blijft het programma beschikbaar. Zet `ODDS_PREWARM_ENABLED=false` om alleen de prijsvoorbereiding uit te zetten. Controleer het extra aantal bronaanvragen en databasebewerkingen op drukke speeldagen.
- Dezelfde taak bereidt voor de huidige Brusselse dag de historiek voor Odds en de modelkansen voor Spotlight in één bronlezing voor. Bij meer dan 5 minuten en 30 seconden resterende geldigheid voor beide caches slaat ze die stap over. De bewaartijd blijft 15 minuten. Ontbrekende komende wedstrijden of onvolledige/verouderde brondata verhinderen de vervanging. De prijsvergelijking en controle op aftrap gebeuren bij het bezoek. Bij uitval blijft de normale aanvraag beschikbaar.
- Voor een oddsoverzicht leest de server bestaande wedstrijdprijzen in groepen van maximaal 40 uit Supabase. Per overzicht lopen maximaal negen cachebewerkingen en drie Unibet-wedstrijdaanvragen tegelijk. De controle na het verkrijgen van het slot blijft actief. Cachehits behouden de oorspronkelijke waarnemingstijd en vervaldatum.
- De API geeft op origin-antwoorden `Server-Timing` met begrensde fasen/cachetellers. `SERVER_TIMING_ENABLED=false` schakelt dit uit. `database` omvat Supabase transport tot headers, `source` het primaire downloadpad, `cache_load` is inclusief geneste fasen. Fasen mogen niet worden opgeteld; CDN-hits kunnen oude headers herhalen. Geen persoonsgegevens, cachekeys of bron-URL’s in deze headers.
- Navigatie bewaart de drie bezochte overzichtsschermen en maximaal vijf recent geopende matchanalyses in het tabblad, inclusief filters, voorstellen en open details. Browser terug/vooruit herstelt de scrollpositie per geschiedenisitem, ook voor analysesectielinks; ‘Terug naar overzicht’ gebruikt de herkomst en valt bij een directe matchlink terug op `/analyse`. Een volledige browserrefresh wist deze paginastatus.
- Programma en analyse delen een begrensde browsergeheugencache (32 antwoorden, vijf minuten) met samenvoeging van gelijktijdige aanvragen. Fouten worden niet gecachet. ‘Programma bijwerken’ en de analyse-refresh omzeilen deze geheugencache; bestaande gegevens blijven bij mislukking zichtbaar. Bewaarde schermen verversen niet automatisch door navigatie. Odds en hun oorspronkelijke observatietijd blijven onder de bestaande actualiteitsregels vallen.
- F1–F3 gebruiken bij de eerste schermwissel de gekozen datum. Odds toont nationale markten van vandaag tot en met dertien dagen vooruit. Voor latere dagen toont de liveversie alleen de Europese lijstprijzen. Voor een dag in het verleden vraagt Matchanalyse geen odds aan. Verborgen pagina’s verwerken een gewijzigde datum zodra ze weer zichtbaar worden. Programma en Matchanalyse kunnen een lopende wedstrijdlezing van dezelfde datum delen. Komt de lijst van Matchanalyse, dan vraagt het programma odds apart op. Bij uitval blijft de eigen route beschikbaar.
- F4 leest voor eendaagse Odds en Spotlight de dagcache en de voorbereide historiek parallel. Als de dagcache leeg is en de historiek nog niet beschikbaar is, vervalt het ophalen van historische gegevens en prijzen. Een reeds beschikbare historische cache kan direct antwoorden. Meerdaagse aanvragen: zie F6.
- F5 laat de browser bij directe bezoeken aan Odds, Matchanalyse en een individuele wedstrijd de bijbehorende JavaScript- en eventuele CSS-bestanden voorladen. De productiebuild zet de bestandsnamen op het vroege script in de HTML. De homepage laadt de andere schermen pas bij navigatie.
- F6 haalt de wachttijd weg bij matchanalyse en combi’s. `netlify/functions/api.ts` draait in Dublin (`config.region`), dicht bij de database. Geplande taken en alles met Netlify Blobs blijven in de standaardregio.
  - Wat alleen voor een volgend bezoek nodig is (kopie bewaren, wedstrijden opslaan, log, slot vrijgeven) gebeurt na het antwoord: `afterResponse` in `server/request-scope.ts`. Het slot blijft tot de kopie is bewaard. Geplande taken en synchronisaties wachten wel op elke stap. ‘Niet gevonden’ wordt niet bewaard.
  - De aanvraaglimiet loopt tegelijk met het lezen van bewaarde kopieën. Elk slot wacht erop, dus bronaanvragen en berekeningen starten pas na toestemming; wie over de limiet zit, krijgt altijd 429.
  - Van elk seizoensbestand bestaat naast de volledige CSV (voor de prijsmodellen) een kopie met alleen de kolommen die `normalizeCsv` leest: `free-football:results:v1`, zie `server/providers/source-reader.ts`. Leest `normalizeCsv` een nieuwe kolom, voeg die daar toe en verhoog de versie.
  - Kopieën die een berekening tegelijk nodig heeft, komen met één databasevraag (`Repository.cached`, adres hoogstens 4000 tekens aan sleutels). Bronbestanden worden niet meer na elkaar gelezen; `downloadSource` haalt er per server hoogstens acht tegelijk op. De extra aftraptijden van Football-data.org worden alleen voor komende wedstrijden gelezen, niet voor de historie; de voorbereiding vernieuwt ze voordat ze verlopen.
  - Matchanalyse neemt een komende wedstrijd uit de bewaarde dag (hoogstens vijf minuten oud). Combi’s en Odds over meerdere dagen worden samengesteld uit de voorbereide dagen; alleen ontbrekende dagen worden berekend. Bij een latere startdatum vallen de laatste dagen buiten de voorbereide week: de eerste keer duurt dan enkele seconden.
  - De build schrijft `dist/_headers`: elk bestand met een hash in de naam blijft een jaar op het toestel. Gebruik daarvoor geen `/assets/*`: Netlify beantwoordt een bestand van een vorige versie met de homepage, en die mag nooit onder de naam van een script bewaard blijven.
- De livebuild start de eerste aanvraag voor programma, analyse of odds tijdens het laden van de interface (`src/lib/prefetch.ts`). Bij de eerste interne klik naar Analyse, Odds of een matchanalyse start dezelfde aanvraag tegelijk met de schermcode; bewaarde schermen en de demo slaan dit over. Analyse en Odds delen dezelfde dagaanvraag en hergebruiken het antwoord maximaal 15 seconden. Handmatig vernieuwen slaat opgeslagen antwoorden over. Model V2 laadt op Odds alleen voor ondersteunde markten en hergebruikt schattingen tot 30 minuten na generatie; een net ontvangen kopie telt tot 35 minuten, want CDN en browser geven ze iets langer uit dan de server. De server verwerkt maximaal twee competities tegelijk voor schattingen en groepeert onafhankelijke databaseaanvragen per vijf.

- Bij komende wedstrijden vernieuwt het bovenste refresh-icoon ‘Analyse en odds bijwerken’ beide bronnen. De laadstatus blijft actief tot beide klaar zijn. Gedeeltelijke bronuitval behoudt eerdere gegevens met een foutmelding; oorspronkelijke bron-/prijstijden blijven intact. De afzonderlijke oddsrefresh blijft beschikbaar.

- Supabase-migratie: `supabase/migrations/001_initial.sql`. De fixture bevat een
  `data` JSON-kolom met scores/statistieken; scores zijn niet losse SQL-scorekolommen.
- Browser benadert uitsluitend `/api`, nooit Supabase met een serversleutel.
- Gedeelde broncaches, in-flight-deduplicatie en database-locks beperken dubbele
  downloads. Een drukke lock geeft een tijdelijke fout met retry-instructies.
- De combizoeker rekent in een Web Worker; gewijzigde instellingen breken de vorige
  berekening af en verbergen verouderde voorstellen. Matchanalyse wordt als aparte
  routebundel geladen.
- Preview-aanvragen laden vijf seizoenen historie alleen voor competities met
  wedstrijden in de gekozen periode en hergebruiken het opgehaalde seizoensprogramma.
- Geheugencache per repository: maximaal 30 seconden, begrensd op aantallen/bytes,
  nooit langer dan de echte DB-expiry; fouten en ontbrekende (`null`) resultaten worden niet als cachehit bewaard.
- Verlopen cachepayloads worden al in de DB-query uitgesloten.
- Meerdaagse combihistorie wordt compact opgeslagen: gedeelde fixtures eenmaal,
  laatste 20 per ploeg plus maximaal 10 relevante thuis-/uitduels en 10 H2H,
  geen onnodige statistiekpayload voor goalmarkten. Cache `markets-data:v5` bewaart
  nu ook H2H; eerdere cacheversies gooiden die context weg.
- Succesvolle publieke GETs hebben korte browser-/Netlify-CDN-caching met queryvariatie.
  Fouten en writes niet publiek cachen.
- Databasegatewayfouten en provideruitval mogen niet worden vermomd als lege data.
  Er is een gerichte retry voor PGRST303 ‘JWT issued at future’ bij Supabase secret
  keys. Echte invalid-key/permission-fouten niet eindeloos herhalen. Ambigue writes
  niet automatisch opnieuw versturen.
- Geplande bronupdates rond **07:35 en 23:35 Europe/Brussels**, met UTC-cron en
  lokale uurcontrole voor zomer-/wintertijd. Geen gegarandeerde live-scorefeed.

## Configuratie en beveiliging

Zie `.env.example` en `server/config.ts`. Zet productievariabelen in de juiste
Netlify-context en scope, en redeploy na wijzigingen.

| Variabele                                           | Gebruik                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `ODDS_PREWARM_ENABLED`                              | Functions, `false` schakelt alleen het voorbereiden van Unibet-prijzen uit.                       |
| `PREVIEW_PREWARM_ENABLED`                           | Functions, `false` schakelt alleen de voorbereiding van Odds-historiek en Spotlight-modellen uit. |
| `WEEK_DETAIL_ODDS_ENABLED`                          | Functions, `false` schakelt alleen de detailprijzen voor de volgende zeven dagen uit.             |
| `WEEK_PREWARM_ENABLED`                              | Functions, `false` schakelt alleen de voorbereiding van de zeven volgende dagen uit.              |
| `PROGRAM_PREWARM_ENABLED`                           | Functions; `false` schakelt geplande dagvoorbereiding uit.                                        |
| `SERVER_TIMING_ENABLED`                             | Functions; `false` schakelt `Server-Timing` uit.                                                  |
| `VITE_MODEL_V2_PREVIEW`                             | Alleen `true` bij de build toont de fictieve vergelijking.                                        |
| `VITE_DEMO_MODE`                                    | Build/frontend; `false` voor echte data.                                                          |
| `DEMO_MODE`                                         | Functions; `false` voor echte data.                                                               |
| `FOOTBALL_PROVIDER`                                 | Standaard `free-football`; optioneel `api-football`.                                              |
| `FOOTBALL_SEASON`                                   | Seizoenstartjaar; momenteel 2026 betekent 2026/27.                                                |
| `SUPABASE_URL`                                      | Supabase-project-URL.                                                                             |
| `SUPABASE_SERVICE_ROLE_KEY`                         | Alleen serveromgeving, nooit in browser of repository.                                            |
| `SYNC_SECRET`                                       | Serversecret voor beschermde synchronisatie/updates.                                              |
| `FOOTBALL_DATA_ORG_KEY`                             | Optionele terugvalbron; uitsluitend Production Functions.                                         |
| `API_FOOTBALL_KEY`                                  | Alleen nodig bij de optionele betaalde legacy-provider.                                           |
| `ODDS_API_KEY`, `ODDS_REGION`, `ODDS_CACHE_SECONDS` | Optionele oddsvergelijkingsfeed.                                                                  |

Geen echte sleutels in dit document, screenshots, logs, commits of browserconsole.
Gebruik nooit `VITE_` voor een secret. RLS en API-validatie niet uitschakelen om een
configuratiefout op te lossen. Demo toont expliciet fictieve data en geen verzonnen
bookmakerprijzen; productieproblemen mogen niet stil terugvallen op demo.

## Talen, logo’s en mobiele UX

- `src/i18n/index.ts`: `t` voor presentatietekst, `tr` voor interpolaties,
  `locale()` voor datums, bewaarde NL/EN-keuze via `matchday:language`.
- Engelse vertalingen in `src/i18n/en.json`. Ook aria-labels, placeholders,
  dynamische bronmeldingen en mobiele CSS-labels moeten beide talen ondersteunen.
- Vertaal geen IDs, enumwaarden, bookmakerwaarden, berekeningen of opgeslagen records.
  Vertaalde `<option>`-elementen hebben een expliciete oorspronkelijke `value`.
- Raw bron-JSON blijft ongewijzigd. Onbekende brontekst blijft behouden; geen gokvertaling.
- Clublogo’s staan lokaal in `public/clubs`, hoogstens 150 px en 128 kleuren (het grootste
  logo in de app is 50 px op een scherm met factor 3); bron/rechten in `CREDITS.md`. Ontbrekende
  afbeeldingen vallen terug op een schild. Favicon: SVG + ICO; Apple-touchicoon aanwezig.
- Nieuwe schermen testen op minimaal 390 px en een smallere telefoonbreedte; geen
  paginabrede horizontale overflow. Tabellen/carrousels mogen lokaal scrollen.
- Houd rekening met ondernavigatie en safe areas; geen bedekte knoppen/modals.

## Tests, lokale start en opleveren

```sh
npm ci
npm run dev          # Vite, standaard demo via .env.example
npm run dev:full     # Netlify Functions + frontend
npm test            # Vitest
npm run test:e2e     # Playwright desktop + mobiele Chromium
npm run build       # TypeScript + productiebuild
npm run format:check
```

Playwright gebruikt doorgaans een vaste testdatum (12 september 2026). Gebruik bij
nieuwe datumafhankelijke tests ook een vaste klok. Gebruik synthetische fixtures
voor grensgevallen, geen live odds als stabiele testverwachting. Scripts in `scripts/`
kunnen echte endpoints/layouts controleren met uitsluitend procesomgevingcredentials.

Controleer voor een wijziging `git status`. Draai relevante tests en de build,
inspecteer de mobiele weergave bij UX-wijzigingen, commit alleen bedoelde bestanden
en meld wat getest is. Verifieer de push; Netlify kan daarna nog bezig zijn met de
deploy. Werk deze overdracht bij als de beschreven werking verandert.

## Bekende beperkingen en volgende uitbreidingen

Geen gegarandeerde liveodds/livescores, geen complete player-marktdekking, geen
accountgebonden historiek, geen gekalibreerde win-/combislaagkans en geen echte
bookmaker-betbuilderafrekening. Meer variatie of hogere doelodds verandert dat niet.

Nieuwe competities vragen meer dan een dropdown: gecontroleerde aliases, IDs,
bronroutes, tijdzones, odds-mapping, spelersmapping, logo’s en tests. Nieuwe
statistiekmarkten vragen voldoende historische dekking én corresponderende odds.

Bundesliga gebruikt OpenFootball `de.1`, CSV `D1`, Football-data.org `BL1` en de gecontroleerde Unibet-groep `1000094994`. Clubaliases omvatten ook eerdere seizoenen; ontbrekende historische logo’s behouden de schildweergave. De gedeelde limiet van negen Football-data.org-aanvragen per minuut blijft gelden: bij volledig lege caches vragen vijf competities met twee seizoenen tien aanvragen, waardoor een deel pas bij een volgende aanvraag na de minuutgrens volledig kan zijn. Onvolledige historie blijft uitgesloten van automatische voorstellen.

## Weekendproef W17 en W10

De achtergrondproef start vrijdag om 12 uur in Brussel. De twee UTC-uren in de Netlify-planning vangen zomer- en wintertijd op. De ondertekende achtergrondtaak accepteert het eerste kwartier. Zolang DEMO_MODE=false en WEEKEND_SHADOW niet op false staat, bewaart ze een afzonderlijke registratie in Netlify Blobs. Productie gebruikt matchday-weekend-v1, andere contexten matchday-weekend-test. De sleutels beginnen met de vrijdagdatum (YYYY-MM-DD) en eindigen op /snapshot, /results of /missed. Alleen de eerste schrijfactie per sleutel telt. Dinsdag om 12 uur beoordeelt de taak de uitslagen. Ontbrekende uitslagen en gewijzigde aftrappen blijven open (net null). Controleer deze apart. Gemiste vrijdagregistraties krijgen op dinsdag een markering.

Elke registratie bevat kandidaten voor wedstrijden tot en met maandag, uitsluitingsredenen per markt, vastgelegde prijzen met bronmoment, kans en ticketvolgorde. Een quote moet binnen de laatste vijf minuten zijn waargenomen en de aftrap exact volgen. De verzameling is één meetvenster, met mogelijk verschillende tijdstippen per Unibet-event. Beide strategieën kiezen maximaal twee virtuele tickets met twee duels, zonder hergebruik van wedstrijden, individuele odds vanaf 1,10 en totale odd 2–4. W17 gebruikt Over 1,5 uit twee verschillende competities. W10 laat ook beide ploegen scoren en Over 2,5 toe. De vijf grote competities tellen mee.

Het bevroren model weekend-w17-w10-v1 gebruikt de rijke regressies uit onderzoekscommit 1b5beee met L2-straf 1000 per markt. De jaarlijkse marktcorrectie is vastgezet met alle beschikbare evaluatieseizoenen 2023/24–2025/26. Voor live invoer gebruiken we dezelfde Football-Data-historie vanaf 2022 als Model 2.0. Voor clubs die na lange afwezigheid terugkeren kan dit kortere historie opleveren dan het archief vanaf 2015. Voorafgaand aan de selectie zijn twintig eerdere competitieduels per team nodig. De wedstrijdresultaten van hetzelfde weekend blijven buiten de kenmerken.

Evalueer rang één en het volledige aanbod apart. Meet netto per weekend, trefpercentage, rendement, uitval en maximale terugval. De eerste 52 geregistreerde weekenden vormen een beschrijvende tussenstand. De benodigde omvang voor een formele winstclaim staat nog open. Nieuwe modellen krijgen een eigen versie en opslag. [Onderzoeksbesluit](https://github.com/jphnfrxfcj-star/Football-Stats/blob/a9117b1/docs/combi2/besluit.md)

Op /model-v2 staat de Weekendproef boven de Pro-meting. Alleen deze pagina haalt via GET /.netlify/functions/weekend-report de vrijdagdata, gemiste registraties en nettoresultaten in rangorde op. Het antwoord bevat geen wedstrijden of voorspellingen en mag tien minuten in de Netlify-cache blijven. De standaardweergave volgt de eerste combi. Bij alle combi’s telt een weekend pas mee zodra elke geselecteerde combi is beoordeeld. Eén virtuele eenheid per combi, rendement op de totale beoordeelde inzet, maximale terugval vanaf de hoogste cumulatieve weekendstand inclusief de start op nul. W17 en W10 worden afzonderlijk beoordeeld. De bestaande live selectie blijft ongewijzigd.
