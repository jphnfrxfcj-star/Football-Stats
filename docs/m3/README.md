# Over 1,5 bij ploegen die moeilijk scoren

Analyse van 20 december 2026. **De resultaten geven geen betrouwbare basis om zulke duels automatisch lager in te schatten.** De nationale matchanalyse toont daarom hoeveel overs volledig door de tegenstander zijn gerealiseerd, de reeks zonder eigen doelpunt en de scoringsproductie op de relevante locatie. De cijfers komen uit de bestaande wedstrijdgegevens. De eerste drie rijen gebruiken de laatste tien competitieduels. De laatste rij gebruikt maximaal tien eerdere thuisduels respectievelijk uitduels.

## Hoe vaak klopte een voorspelling rond 75%?

De huidige gewogen kans ligt in deze tabel tussen 70% inclusief en 80% exclusief. Groepen kunnen overlappen. Alle kenmerken zijn bepaald vóór de speeldag.

| Profiel                                           |    Over 1,5 | Werkelijk | Gemiddelde voorspelling |
| ------------------------------------------------- | ----------: | --------: | ----------------------: |
| Alle duels in deze band                           | 1.740/2.248 |     77,4% |                   75,2% |
| Afhankelijk van tegenstander                      |       23/31 |     74,2% |                   74,9% |
| Overige duels in deze band                        | 1.717/2.217 |     77,4% |                   75,2% |
| Twee zwakke aanvallen en veel tegengoals          |       43/56 |     76,8% |                   75,0% |
| Minstens één ploeg drie of meer duels zonder goal |       72/91 |     79,1% |                   75,1% |

Afhankelijkheid betekent dat een ploeg in minstens zeven van de laatste tien duels Over 1,5 haalde, minstens de helft daarvan uitsluitend door tegengoals. De aankomende tegenstander scoorde zelf hooguit drie keer minstens twee goals in tien duels, alle locaties samen. Het tweede profiel vereist per ploeg hooguit tien goals voor en minstens vijftien tegen in tien duels. Deze verkennende grenzen zijn gekozen voor de toets. Eén extra succes verandert de uitkomst bij 31 duels al met 3,2 procentpunt. Over alle kansniveaus haalde het afhankelijkheidsprofiel 49/69 (71,0%) bij 73,7% voorspeld. De groep met twee zwakke aanvallen haalde 82/109 (75,2%) bij 74,0% voorspeld.

## Welke berekening presteert beter?

In de drie toetsseizoenen vielen in 3.844 van 4.938 wedstrijden minstens twee goals. Lagere Brier-score en log loss duiden op betere kansvoorspellingen.

| Berekening                                                           |   Brier | Log loss |
| -------------------------------------------------------------------- | ------: | -------: |
| Huidige gewogen kans in Matchanalyse en Odds                         | 0,17305 |  0,52996 |
| Voortschrijdend competitiegemiddelde                                 | 0,17166 |  0,52634 |
| Bestaande Poisson-controle voor combi’s                              | 0,17176 |  0,52602 |
| Teamsterkte met thuisvoordeel en afvlakking                          | 0,17002 |  0,52142 |
| Idem met tegenstandercorrectie                                       | 0,17008 |  0,52153 |
| Combinatie van competitie, gewogen kans en gecorrigeerde teamsterkte | 0,16948 |  0,52022 |
| Combinatie met extra profielkenmerken                                | 0,16927 |  0,51965 |

De combinatie verbetert de Brier-score tegenover de huidige gewogen kans in elk toetsseizoen en elk van de vijf competities. Voor het gepaarde verschil is het 95%-interval −0,00501 tot −0,00215. Het effect van alleen de tegenstandercorrectie (−0,00008 tot +0,00018) en van extra profielkenmerken (−0,00043 tot +0,00001) blijft onzeker. De intervallen komen uit 2.000 trekkingen van kalenderweken met teruglegging. Selectie van meerdere varianten en afhankelijkheid tussen weken beperken de zekerheid.

**Besluit voor M3.6.** De eenvoudige combinatie is kandidaat voor een prospectieve vergelijking. Houd haar eerst naast de bestaande kansen bij met vastgelegd waarnemingsmoment en controleer dekking en kalibratie per competitie. De reconstructie gebruikt definitieve uitslagen, mist oorspronkelijke publicatietijden en toetst geen rendement tegen destijds beschikbare prijzen. De liveberekening en combiselectie blijven daarom op de bestaande versie.

## Twee voorbeelden van 20 december

| Wedstrijd        | Huidig | Combinatie | Met profielkenmerken |
| ---------------- | -----: | ---------: | -------------------: |
| Getafe – Levante |  73,7% |      68,4% |                72,4% |
| Genoa – Udinese  |  77,2% |      74,1% |                74,3% |

Alleen Getafe – Levante valt in de afhankelijkheidsgroep. Getafe kwam in zes van acht overs zelf niet tot scoren. Bij Genoa was dat drie van negen en bij Udinese drie van acht. De twee voorbeelden zijn buiten training en toets gehouden.

De gecorrigeerde Poisson-berekening verdeelt Over 1,5 in drie elkaar uitsluitende routes. Voor Getafe – Levante geeft ze 44,7% voor beide ploegen scoren, 9,9% voor minstens twee thuisgoals met de nul en 10,1% voor minstens twee uitgoals met de nul. Voor Genoa – Udinese zijn die kansen 51,1%, 13,8% en 7,3%. Deze routes tellen op tot de afzonderlijke Poisson-schatting, vóór de logistische combinatie.

## Reproductie

Gebruik Football-Data.co.uk onder https://www.football-data.co.uk/mmz4281/ met seizoensmap en divisiebestand, bijvoorbeeld 2526/SP1.csv. Bewaar als SP1-2526.csv. Gebruik E0, SP1, I1, F1 en D1 voor 1617 t/m 2526 plus SP1 en I1 voor 2627. De voorbeelden gebruiken uitslagen tot en met 14 december 2026. De [resultaten](results.json) bevatten de bronhashes, coëfficiënten en uitsplitsingen.

```sh
node scripts/m3/replay.mjs "$ARCHIVE" > /tmp/m3rows.json
node scripts/m3/report.mjs /tmp/m3rows.json > /tmp/m3results.json
```

2016/17 dient als aanloop. De logistische modellen leren op 9.828 wedstrijden van 2017/18 t/m 2022/23. De vaste coëfficiënten worden toegepast op 2023/24 t/m 2025/26. Voor iedere speeldag gebruiken de kenmerken alleen eerdere dagen uit dezelfde competitie, maximaal het lopende seizoen plus vier voorgaande seizoenen. Teamnamen volgen de CSV. Beide teams moeten twintig eerdere wedstrijden hebben. Daardoor vallen 318 toetsduels weg, wat vooral de dekking voor promovendi beperkt. De huidige kans gebruikt de productiecode met datumprecisie. De combicontrole gebruikt de bestaande Poisson-functie.

De sterktevariant weegt oudere scores met een halfwaardetijd van 180 dagen. De thuis- en uitgemiddelden starten met twintig fictieve waarnemingen van 1,50 en 1,20 goals. Per ploeg stabiliseren twaalf prior-goals de verhoudingen voor aanval en verdediging. De eerste berekening gebruikt een gemiddelde tegenstander. Drie volgende iteraties gebruiken telkens de vorige sterktes. De profielvariant voegt per wedstrijd de hoogste reeks zonder goal, het hoogste aantal duels zonder goal, het hoogste aantal uitsluitend door tegengoals behaalde overs en de twee profielindicatoren toe. De bron bevat geen uniforme xG-reeks voor alle seizoenen. Deze proef gebruikt alleen uitslagen.

## Prospectieve proef vanaf 20 december 2026

De taak van Model 2.0 berekent `over15-blend-v1` voor de vijf nationale competities bij de eerste registratie, 24 uur voor de bekende aftrap (±15 minuten). Ze hergebruikt de opgehaalde competitiehistoriek. De beide methoden krijgen dezelfde informatie op dat tijdstip. De gewogen referentie kan daarom afwijken van een percentage dat later in de app verschijnt. De combinatie gebruikt de vaste parameters uit de historische training tot en met 2022/23. Ze past geen extra profielcorrectie toe.

De proef bewaart per duel één paar in de `m3_*`-velden van `mv2_predictions.features` op de bestaande Over 2,5-rij. Deze velden hebben hun eigen versie, tijdstip en bij een voorspelling een eigen invoerhash. Laat ze weg bij reconstructie van de oorspronkelijke M1-invoerhash. De opslag gebeurt in dezelfde onveranderlijke registratie, zonder migratie, extra prijzen of herstel achteraf. Een ontbrekende voorspelling krijgt een reden, bijvoorbeeld minder dan twintig eerdere wedstrijden voor een van beide ploegen. Een gemist registratievenster levert geen paar op.

Op `/model-v2` tellen voor beide methoden uitsluitend dezelfde afgewerkte wedstrijden mee. De laatst bekende uitslag bepaalt of er minstens twee goals vielen. Uitgestelde, geannuleerde of verplaatste wedstrijden vallen buiten de vergelijking. De tabel vergelijkt de gemiddelde voorspellingen met het werkelijke aandeel en meet de gemiddelde kwadratische fout (Brier). Controleer ook de uitsplitsing per competitie. De proef zegt op zichzelf niets over rendement en schakelt nooit automatisch de livekansen om.

Met `M3_SHADOW=false` stopt alleen de nieuwe registratie. De proef loopt tot de start van de geblindeerde Model 2.0-meting op 1 juli 2027 UTC. Vanaf dan worden geen nieuwe paren voor die periode geregistreerd en verdwijnt de vergelijking van het dashboard. De formele exports blijven beperkt tot de bestaande markten.

Zie ook de [training op afhankelijkheid van tegengoals](contribution.md) met Pro als uitgangspunt.

[Vervolgonderzoek met xG, schoten op doel en vergelijkbare tegenstanders](quality.md)
