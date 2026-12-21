# Matchday Pro 3.0 — implementatieplan

**Status** · Voorstel voor ontwikkeling en toetsing. Er is nog geen Pro 3.0-model actief.

**Doel** · Beter gekalibreerde kansen voor Over 1,5, Over 2,5 en beide ploegen scoren (BTTS). Begin met Over 1,5. Beslis per markt of de kandidaat beter is dan de huidige Pro-versie. De gebruiker beslist over elke productieactivering.

**Startpunt** · Controleer voor uitvoering de nieuwste `main`. Dit plan is opgesteld tegen [main op 6dbf344](https://github.com/jphnfrxfcj-star/Football-Stats/tree/6dbf344) en [onderzoek op cb165b0](https://github.com/jphnfrxfcj-star/Football-Stats/tree/cb165b0). De historische scripts en rapporten staan deels op `research/combo-replay`. Gebruik die versie om de proeven te reproduceren. Neem benodigde bestanden expliciet mee naar een ontwikkeltak vanaf de nieuwste main.

[Centraal onderzoeksregister](https://github.com/jphnfrxfcj-star/Football-Stats/blob/research/combo-replay/docs/onderzoek.md) · [Projectcontext](https://github.com/jphnfrxfcj-star/Football-Stats/blob/main/PROJECT_CONTEXT.md) · [Live meetrapport](https://matchday-be.netlify.app/api/model-v2/report)

## 1. Wat blijft en wat verandert?

| Onderdeel        | Huidige werking                                                                                          | Beoogde aanpassing                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Over 1,5         | Pro gebruikt M3, `over15-blend-v1`                                                                       | Vergelijk Pro met de bestaande kandidaat met schoten en tegenstandersterkte, daarna met gekalibreerde varianten.          |
| Over 2,5 en BTTS | Pro gebruikt de M1-berekening van Model 2.0                                                              | Train en beoordeel beide markten afzonderlijk. Houd de bestaande versie als referentie.                                   |
| België           | B1 gebruikt Basis, ook bij keuze Pro                                                                     | Eigen onderzoeksreeks voor de reguliere competitie. Historische play-offs apart. Voorlopig Basis behouden.                |
| Champions League | Programma, analyse en prijzen                                                                            | Geen Europese modelkansen of combiselecties toevoegen. Alleen eerdere Europese duels als mogelijke belasting onderzoeken. |
| Odds en analyse  | Eén geselecteerde kans met terugval op Basis                                                             | Behoud één percentage, dezelfde bron en dezelfde modelversie in alle schermen.                                            |
| Combi’s          | Historische frequenties bepalen de selectie. Modelkansen ondersteunen prijsbeoordeling en rangschikking. | Evalueer selectiebeleid apart. Behoud de huidige filters en prijsregels tijdens de modelproef.                            |

## 2. Onderbouwing en prioriteiten

- De variant met schoten op doel en prestaties tegen zwakke tegenstanders verbeterde de Brier-score voor Over 1,5 van 0,169440 naar 0,169146 op 4.920 vergelijkbare duels. De verbetering was klein en het 95%-interval voor het verschil omvatte nul. Deze kandidaat loopt al parallel mee. [Proef en resultaten](https://github.com/jphnfrxfcj-star/Football-Stats/blob/research/combo-replay/docs/m3/quality.md)
- Bij 871 duels tussen twee ploegen die weinig scoorden en veel tegengoals kregen, voorspelde het gecombineerde onderzoeksmodel gemiddeld 71,1% tegenover 71,2% werkelijk. Dat zegt weinig over de precisie per wedstrijd. Gebruik een profiel als invoer en controlegroep. Vermijd een vaste procentuele aftrek. [Dynamische profielen](https://github.com/jphnfrxfcj-star/Football-Stats/blob/research/combo-replay/docs/m3/dynamic-leagues.md)
- De Belgische reguliere reeks met hetzelfde profiel telde in de proef met openingsminuten 21 overs in 38 duels. De periode en de opbouw van de historie verschillen van eerdere onderzoeken. Deze groep is te klein voor een vaste Belgische correctie. [Belgische uitsplitsing](https://github.com/jphnfrxfcj-star/Football-Stats/blob/research/combo-replay/docs/m3/opening-goal.md)
- Afzonderlijke ploegkansen, xG, Europese belasting en gedrag na de openingsgoal gaven geen consistente verbetering voor dit doel. Houd ze beschikbaar voor analyse en gerichte vervolgproeven.
- De grote combisimulatie bevatte 18.992 keuzes en 9.459 unieke tickets. Geen strategie was over het volledige oddbereik 2–4 winstgevend. Rendement en voorspelkwaliteit krijgen afzonderlijke rapporten. [Combistudie](https://github.com/jphnfrxfcj-star/Football-Stats/blob/research/combo-replay/docs/m3/combo-study.md)

## 3. Uitvoerbare taken

De paden onder `scripts/pro3/`, `server/pro3/`, `tests/pro3/` en `docs/pro3/` zijn voorgestelde nieuwe bestanden. De overige genoemde paden bestaan al op de aangegeven bronversies.

| Fase | Verantwoordelijke                     | Vereist                           | Op te leveren                                       |
| ---- | ------------------------------------- | --------------------------------- | --------------------------------------------------- |
| P1   | Data-engineer                         | Nieuwste broncode en archief      | Gecontroleerde invoer en reproduceerbare nulmeting  |
| P2   | Modelontwikkelaar                     | P1                                | Kandidaten per markt en vastgelegde modelparameters |
| P3   | Modelontwikkelaar                     | P2                                | Kalibratie op eerdere voorspellingen                |
| P4   | Analist                               | P2, afronden na P3                | Getoetste betrouwbaarheidsgroepen                   |
| P5   | Onafhankelijke reviewer               | P3 en P4                          | Vergelijking met Pro en besluit per markt           |
| P6   | Analist                               | Bevroren voorspellingen uit P5    | Afzonderlijke combitest                             |
| P7   | Backendontwikkelaar en infrastructuur | Geselecteerde kandidaat uit P5    | Parallelle registratie, bewaking en terugvaltest    |
| P8   | Backend, frontend en reviewer         | P7 en expliciet akkoord per markt | Gefaseerde uitrol en herstelprocedure               |

### P1 — Gegevens en nulmeting

- [ ] Maak `scripts/pro3/replay.py` en `docs/pro3/data.md`. Hergebruik de historische invoer uit `scripts/m3/combo_study.py`, de profielberekening uit `dynamic_leagues.py` en de fasescheiding uit `opening_goal.py`. Controleer bronhashes, dubbele wedstrijden en clubnamen.
- [ ] Bewaar per voorspelling wedstrijd-ID, competitie, seizoen, fase, markt, aftrap, peiltijd, versie, bronkwaliteit en reden bij ontbrekende kans. Houd eindstanden en labels buiten de modelinvoer.
- [ ] Gebruik alleen gegevens die op het voorspeltijdstip bekend waren. Bij dagarchieven zonder publicatietijden tellen alleen eerdere speeldagen mee. Markeer die reconstructies apart van echte registraties op T−24 uur.
- [ ] Reproduceer de huidige Pro-kans via `server/m3/predict.ts` en `server/model-v2/features.ts`. Controleer de bestaande proef via `server/m3/quality.ts` en `quality-v1.json`. Leg voor elke markt vast welke wedstrijden geen Pro-kans hebben.
- [ ] Splits B1 vóór het opbouwen van vorm, ploegsterkte en competitiegemiddelden. Historische play-offs tellen uitsluitend in hun eigen rapport. Gebruik seizoen en gevalideerde fasegegevens. Pas oude einddatums niet op nieuwe seizoenen toe. Rapporteer onbekende fases apart.

**Klaar wanneer** dezelfde invoer dezelfde voorspellingen oplevert, toekomstige uitslagen geen eerdere kenmerken veranderen en de bestaande referentie op gedeelde testgevallen binnen 0,00000001 kanspunt op schaal 0–1 wordt gereproduceerd.

### P2 — Train per markt

- [ ] Maak `scripts/pro3/train.py`. Begin met een controlevariant die de huidige Pro-kans onveranderd doorgeeft. Gebruik daarnaast een geregulariseerde logistische correctie op die kans. Test bij Over 1,5 ook de al geregistreerde schotenvariant ongewijzigd.
- [ ] Test één groep kenmerken tegelijk. Meet de meerwaarde van elk onderdeel op dezelfde duels voordat je groepen combineert.
- [ ] Gebruik het basisniveau van de competitie, goals voor en tegen in 5, 10 en 20 duels, relevante thuis- of uitreeks, schoten op doel voor en tegen, ploegsterkte uit eerdere punten per wedstrijd en prestaties tegen vergelijkbare tegenstanders.
- [ ] Leg vast hoe vaak een ploeg geen goal maakte, hoe vaak de tegenstander alleen al minstens twee goals maakte en welke overs volledig door tegengoals ontstonden. Maak onderscheid tussen 0–2, 1–2 en 1–1. Bepaal de sterkte van een eerdere tegenstander op de datum van dat eerdere duel.
- [ ] Test rusttijd als aparte variant op duels met voldoende kalenderdekking. Ontbrekende schoten, xG, rusturen of bekerduels blijven onbekend. Een ontbrekende waarde mag nooit stilzwijgend nul worden.
- [ ] Gebruik doelpuntminuten van het te voorspellen duel, eindstanden, toekomstige classificaties en toekomstige bookmakerprijzen nooit als kenmerken. Houd odds buiten de primaire kansberekening.
- [ ] Exporteer per markt de volgorde van kenmerken, schaalfactoren, regels voor ontbrekende data, parameters, trainingsgrens, bronhashes, codeversie en modelhash. Bewaar geen ruwe leveranciersbestanden of sleutels in Git.

**Klaar wanneer** elke kandidaat een reproduceerbaar modelbestand heeft en de meerwaarde per kenmerkengroep zichtbaar is. Een markt zonder betere kandidaat blijft op de referentie.

### P3 — Kalibratie

- [ ] Maak `scripts/pro3/calibrate.py`. Train op eerdere seizoenen en voorspel steeds het volgende seizoen. Gebruik alleen voorspellingen voor duels die het onderliggende model tijdens die training nog niet kende.
- [ ] Vergelijk ongewijzigde kansen met een logistische kalibratie van de modelkans. Test isotone regressie uitsluitend bij voldoende data. Kies de methode op de ontwikkelperiode. Bevries model en kalibratie vóór de volgende toets.
- [ ] Rapporteer per markt en competitie de gemiddelde voorspelling, het werkelijke aandeel, het aantal duels, de Brier-score en log loss. Gebruik vaste kansgroepen van vijf procentpunten en toon rond 80% ook de eerdere band van 77,5% tot onder 82,5%.
- [ ] Gebruik gedeelde kalibratie als uitgangspunt. Laat kleine competities en profielen terugvallen op de gedeelde schatting zolang een lokale correctie geen herhaalbare winst laat zien.

**Klaar wanneer** een nieuwe uitslag de al vastgelegde kalibratie niet kan veranderen en de ongekalibreerde variant als controle beschikbaar blijft.

### P4 — Betrouwbaarheid

- [ ] Maak `scripts/pro3/reliability.py`. Meet dekking, omvang en ouderdom van de historie, ontbrekende bronnen, terugkerende ploegen en verschil tussen modelkansen.
- [ ] Definieer vooraf de te onderzoeken groepen. Neem minstens beide zwakke aanvallen en defensies, twee ploegen met minstens acht overs in tien duels, sterke favoriet en beperkte historie op.
- [ ] Het zwakke profiel vereist per ploeg hooguit twaalf goals voor en minstens vijftien tegen in de tien voorgaande competitieduels. Toets ook de subgroep waarin bij minstens één ploeg de helft van de overs zonder eigen doelpunt viel.
- [ ] Controleer binnen dezelfde kansband of de groepen over meerdere seizoenen echt verschillen in voorspellingsfout. Bewaar betrouwbaarheid intern. Verander de kans en combiselectie niet automatisch.

**Klaar wanneer** elke groep een meetbare definitie, omvang en foutmarge heeft. Zonder herhaalbaar onderscheid blijft de betrouwbaarheid onbekend.

### P5 — Historische toets en beslisregel

- [ ] Maak `scripts/pro3/evaluate.py` en `docs/pro3/validation.md`. Gebruik waar beschikbaar 2015/16–2020/21 voor de eerste training, 2021/22–2022/23 voor afstemming en 2023/24–2025/26 als historische controle. Leg kortere dekking per bron vast.
- [ ] Deze jaren zijn al onderzocht. Gebruik ze voor selectie en technische controle. Reserveer voor onafhankelijke bevestiging uitsluitend toekomstige, vooraf vastgelegde voorspellingen. Sluit gegevens uit de geblindeerde Model 2.0-studie uit van ontwikkeling en tussentijdse evaluatie.
- [ ] Vergelijk Pro en kandidaat op exact dezelfde duels en peiltijden. Rapporteer ook ontbrekende kansen, uitgesloten duels en dekkingsverlies. België krijgt een afzonderlijke vergelijking met Basis.
- [ ] Bereken het verschil in Brier-score als kandidaat min referentie. Gebruik minimaal 2.000 gepaarde trekkingen van kalenderweken voor het 95%-interval. Controleer log loss, kalibratie, seizoenen en competitieverschillen. Leg vóór de proef de primaire variant, steekproefomvang, einddatum en toegestane afwijkingen voor nevencriteria vast.
- [ ] Registreer per markt het besluit, de argumenten en de exacte versies in `docs/pro3/decision.md`. Benoem ook negatieve resultaten.

| Uitkomst                                                                                      | Voorgestelde beslissing                        |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Historische verbetering met voldoende dekking                                                 | Kandidaat voor parallelle toets.               |
| Onafhankelijk interval omvat nul of te weinig duels                                           | Huidig Pro behouden.                           |
| Onafhankelijke bovengrens onder nul en vooraf vastgelegde controles geslaagd                  | Voorleggen voor productieactivering per markt. |
| Foutieve tijdsgrens, datalek, verslechterde dekking buiten tolerantie of onjuist modelbestand | Kandidaat blokkeren en oorzaak herstellen.     |

### P6 — Combibuilders apart toetsen

- [ ] Hergebruik `scripts/m3/combo_study.py`, `combo_summary.py` en `combo_skip.py`. Vergelijk eerst uitsluitend het effect van de nieuwe kansen met dezelfde selectieregels. Test gewijzigde filters in een aparte ronde.
- [ ] Herhaal voor totale odds vanaf 2 tot onder 2,5, vanaf 2,5 tot onder 3 en vanaf 3 tot en met 4. Vergelijk twee en drie wedstrijden ook op dezelfde dagen bij vrijwel gelijke totale odds. Sta dagen zonder voorstel toe.
- [ ] Respecteer dezelfde bookmaker, geen dubbele ploeg, bestaande historievereisten en minimale individuele odd 1,10. Splits ongedateerde of niet verifieerbare prijsbronnen af als verkennende simulatie. Gebruik nooit fictieve prijzen als echte weddenschappen.
- [ ] Rapporteer unieke tickets, overlap, speel- en overgeslagen dagen, trefpercentage, nettoresultaat per beschikbare dag, rendement per ingezette eenheid, langste verliesreeks en maximale terugval. Test ook 1% lagere individuele prijzen.

**Klaar wanneer** de bijdrage van model en selectiebeleid afzonderlijk zichtbaar is. Een gunstig historisch rendement is geen productiecriterium voor het kansmodel.

### P7 — Parallel meten zonder publiekswijziging

- [ ] Controleer eerst of de bestaande `quality`-proef exact dezelfde kandidaat registreert. Hergebruik identieke metingen en start voor een gewijzigde kandidaat een afzonderlijke, onveranderlijke versie.
- [ ] Maak waar nodig `server/pro3/predict.ts`, `register.ts` en `report.ts`. Integreer via de bestaande achtergrondtaak in `server/model-v2/run.ts` en `shadow.ts`. Gebruik het bestaande T−24 uur-venster met een tolerantie van vijftien minuten. Vul gemiste registraties nooit achteraf aan.
- [ ] Houd Pro 3.0 gescheiden van formele Model 2.0-registraties, hashes, exports en afscherming. De huidige M3-proef eindigt op 1 juli 2027 UTC. Ontwerp vóór die datum een afzonderlijk opslag- en meetpad als langer meten nodig is. Documenteer eventuele migratie en terugval vooraf.
- [ ] Sla referentie, kandidaat, ruwe en gekalibreerde kans, peiltijd, toen bekende aftrap, versie, invoerhash en reden van onthouding op. Verwerk correcties op uitslagen en uitsluitingen voor afgelaste of verplaatste wedstrijden zoals in het bestaande rapport.
- [ ] Hergebruik bestaande gegevens en caches. Train uitsluitend offline. Meet uitvoertijd, databasegroei en dataverkeer. Vermijd extra verzoeken bij het openen van de app. Voorgestelde schakelaar `PRO3_SHADOW` staat standaard uit tot de proef is ingericht.

**Klaar wanneer** herhaalde uitvoering geen dubbele records oplevert, een fout in de kandidaat de bestaande registratie niet onderbreekt en de productie-API dezelfde kansen als voorheen teruggeeft.

### P8 — Activeren en terugdraaien

- [ ] Vraag na P5 en de onafhankelijke toets van P7 een expliciet besluit per markt. Voer geen automatische modelwissel uit.
- [ ] Gebruik één centrale keuze in `server/model-v2/estimates.ts`. Hanteer bij uitval de volgorde goedgekeurde kandidaat → huidig Pro → Basis. Als ook Basis onvoldoende historie heeft, blijft de kans onbekend. B1 blijft Basis tot een afzonderlijk besluit.
- [ ] Controleer `src/analysis/pro.ts`, Odds, Matchanalyse, wedstrijdkiezer, Spotlight en de prijscontrole van de combizoeker. Houd één zichtbare kans, behoud de bestaande taalkeuze en label de feitelijke bron. De server gebruikt kansen op schaal 0–1, de interface percentages.
- [ ] Neem de actieve modelversie op in betrokken cachesleutels. Voorzie een uitschakelbare versie per markt. Test terugzetten naar huidig Pro zonder verlies van eerder opgeslagen voorspellingen.
- [ ] Werk `PROJECT_CONTEXT.md`, het onderzoeksregister en de uitrolnotities bij. Leg datum, versie, meetresultaat en herstelstappen vast.

## 4. Test- en overdrachtslijst

Voer vanaf de projectroot de bestaande controles uit met de Node-afhankelijkheden en de onderzoeksomgeving met NumPy en SciPy. De eerste opdracht vereist de onderzoeksbestanden van de genoemde tak.

```sh
python -B -m unittest discover -s scripts/m3
npx vitest run tests/m3-*.test.ts tests/model-v2
npm run build
```

Voeg bij de implementatie tests toe in `scripts/pro3/` en `tests/pro3/` voor de volgende gevallen.

- [ ] Python-training en TypeScript-berekening geven dezelfde kans op vaste voorbeelden.
- [ ] Een latere score, een wedstrijd op dezelfde dag of een toekomstige prijs verandert eerdere kansen niet.
- [ ] Ontbrekende schoten, weinig historie, terugkerende ploegen en onduidelijke Belgische fases leiden tot de afgesproken terugval.
- [ ] Een dubbele taak, gewijzigd aftraptijdstip, uitslagcorrectie en uitgeschakelde proef laten de bestaande meting intact.
- [ ] Controleer bij interfacewijzigingen mobiel en desktop, Nederlands en Engels, en de laadtijd van de bestaande oddsweergave.

**Eerste uitvoerbare opdracht** · Rond P1 af voor Over 1,5 en reproduceer de bestaande referentie én schotenvariant op dezelfde historische duels. Lever een vergelijking van aantallen, uitgesloten wedstrijden en kansverschillen op. Start daarna P2 en P3. Laat productie en Supabase-configuratie in deze eerste stap ongewijzigd.
