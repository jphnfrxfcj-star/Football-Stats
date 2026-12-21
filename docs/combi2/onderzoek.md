# Combi 2.0 · Historische proef Over 1,5

Van 526 speeldagen leverden er 22 onder de standaardinstellingen een Over 1,5-ticket op met een totale odd van 2,00 tot onder 2,50. De zes builders hadden elk 13 rake tickets. De grote overlap en de geringe dekking geven onvoldoende bewijs om van builder te wisselen.

[Uitwerkingsplan](../combi-2-implementatie.md) · [Meetresultaten](resultaten.json) · [Bronarchief en eerdere studie](../m3/combo-study.md)

## Resultaten

De cijfers hieronder komen uit een simulatie met een vaste inzet van één eenheid per ticket. De bookmaker en het meetmoment van de individuele prijzen zijn onbekend. Ze kunnen op verschillende momenten beschikbaar zijn geweest. De laatste gearchiveerde prijs is van 7 maart 2026.

| Beleid bij odds van 2,00 tot onder 2,50        | Tickets | Gewonnen | Netto per beschikbare dag | Rendement |
| ---------------------------------------------- | ------: | -------: | ------------------------: | --------: |
| V1 · Huidige Pro-selectie                      |      22 |       13 |                    +0,260 |   +25,95% |
| Alleen de kansen vervangen in V1               |      22 |       13 |                    +0,261 |   +26,13% |
| V2 · Hoogste kans met Pro                      |      22 |       13 |                    +0,254 |   +25,38% |
| V3 · Hoogste kans met schoten en tegenstanders |      22 |       13 |                    +0,254 |   +25,38% |
| V4 · Conservatieve kansen                      |      22 |       13 |                    +0,253 |   +25,30% |
| V5 · Overeenstemming                           |      22 |       13 |                    +0,254 |   +25,38% |
| V6 · Seizoenskeuze                             |      22 |       13 |                    +0,254 |   +25,38% |

- **Alleen de kansen wijzigen** veranderde 3 van de 22 tickets. De nettowinst steeg met 0,039 eenheid in totaal. Het indicatieve gepaarde weekinterval voor het verschil liep van 0 tot +0,0058 per beschikbare dag. Met de strikte prijsfilter waren er nul tickets omdat de historische prijzen geen geldige feedwaarneming hebben.
- **V3 tegenover V1** verschilde −0,0057 eenheid per beschikbare dag. Het indicatieve gepaarde weekinterval liep van −0,0189 tot 0. De reproductie van V1 vond in dezelfde zoekruimte dezelfde eerste voorstellen. V6 koos in elke band voor V2.
- **Alternatieve selectie** zonder de eis van vijf op vijf gaf V3 in dezelfde band 391 tickets, waarvan 167 raak. Het rendement was −11,65%. Op de 22 gemeenschappelijke dagen waren er 10 rake tickets en −7,36% rendement. Het interval voor het gepaarde verschil met gefilterde V3 omvat nul. De vergelijking tussen twee en drie wedstrijden aan vrijwel gelijke odds beschikte in deze band over nul gemeenschappelijke dagen.
- **Prijsgevoeligheid** met 1% lagere individuele odds deed het rendement op dezelfde V1-tickets dalen naar +21,26%. Het resultaatbestand bevat ook een aparte herschikking met die lagere prijzen.
- **Kalibratie en wedstrijdprofiel**. Op de 14 identieke V1-tickets met kandidaatdekking voor alle duels ging Brier van 0,26272 naar 0,26530. Op 206 afzonderlijke duels met twee zwak aanvallende en defensief kwetsbare ploegen ging die score van 0,17647 naar 0,17609. Het resultaatbestand omvat de bijdragen van schoten en tegenstandersterkte, met Genoa–Udinese en Getafe–Levante als voorbeelden.
- **België**. In de hoofdvergelijking bevatten vijf V1-tickets een Belgische reguliere wedstrijd en één een play-offwedstrijd. De kansbron was Basis. Het rapport bevat afzonderlijke uitkomsten per fase.

| Totale odd           | Beschikbare dagen | Unieke tickets gekozen door de builders en de kansvervanging |
| -------------------- | ----------------: | -----------------------------------------------------------: |
| 2,00 tot onder 2,50  |                22 |                                                           32 |
| 2,50 tot onder 3,00  |                 8 |                                                           11 |
| 3,00 tot onder 3,50  |                 4 |                                                            4 |
| 3,50 tot en met 4,00 |                 1 |                                                            1 |
| 3,00 tot en met 4,00 |                 4 |                                                            4 |

In de hoofdgroep waren er 281 dagen zonder een selectie die zowel een bruikbare prijs als de vereiste frequentie had, 221 dagen met minstens één selectie zonder geldig ticket en twee dagen zonder prijs. Van de 5.621 reconstructies hadden 5.355 een gekoppelde prijs en 454 ook een selectie met de vereiste historische frequentie. De oorspronkelijke studie met 18 competities en een ruimere voorselectie is apart gereproduceerd met 18.992 keuzes, 9.459 unieke tickets en 286 rake tickets uit 575 in de oorspronkelijke Over 1,5-hoofdgroep.

## Reconstructie

- De productiecode berekent V1 op basis van een speeldag in Brussel, vijf eerdere duels, 100% frequentie per ploeg, de gewone beoordeling en variatie. Alleen het eerste voorstel voor Over 1,5 telt. De oorspronkelijke app kan verschillende speeldagen en markten in één ticket combineren. Deze proef bootst een afgebakende zoekopdracht na.
- De achtergrondberekening van Pro levert kansen uit een afzonderlijk bevroren dagarchief. De selectie gebruikt eerdere bekende wedstrijddagen en maximaal vijf seizoenen voor Basis. Bij oude CSV-teamnamen zonder actuele koppeling bewaart de replay alleen een lokale identiteit voor resultaten uit het archief. Zulke namen leveren geen citeerbare prijs voor de zoeker. Alle 5.355 gekoppelde prijzen in de onderzochte periode hadden wel een bruikbare koppeling.
- De gedeelde zoekruimte voor V2–V6 bewaart uitsluitend tickets van twee tot zes duels. V1 houdt de bestaande limiet van acht. Individuele odds beginnen bij 1,10 en een ploeg kan hoogstens één keer deelnemen. De onderzoeksvarianten vergelijken producten van kansen onder de aanname van onafhankelijke wedstrijden. De open rechtergrens voor de eerste drie prijsbanden wordt afgedwongen vóór afronding.
- V4 schat zijn conservatieve correctie uit eerdere toetsseizoenen. Voor V6 tellen 2023/24 en 2024/25 als volledige voorafgaande seizoenen. Alle getoonde toetseizoenen zijn eerder in Matchday onderzocht. De intervallen beschrijven het verschil op deze historische dagen.
- De test behandelt alleen afgewerkte historische duels met bevestigde koppeling op datum, teams en score. Uitslagcorrecties en uitgestelde tickets vereisen bij een latere meting een eigen afspraak over afrekening. België heeft bekende fasen voor 2023/24, 2024/25 en 2025/26. De reguliere en play-offresultaten staan apart in de rapportage. V4 maakt geen Belgische correctie.
- De archiefexport controleert SHA-256 en de eerdere koppelresultaten. De replay verifieert de labels van de gebruikte Pro-voorspellingen. De ticketuitvoer is optioneel en bevat wedstrijd-ID’s, kansen, odds en afrekening om keuzes na te rekenen.

```sh
PYTHONPATH=scripts/m3 OPENBLAS_NUM_THREADS=1 python -B scripts/combi2/archive.py \
  "$ARCHIVE" "$FOOTYSTATS_CSV" --verify-legacy > /tmp/combi2-archive.json
node scripts/pro3/replay.mjs "$ARCHIVE" > /tmp/pro3-replay.json
node scripts/combi2/replay.mjs "$ARCHIVE" /tmp/combi2-archive.json /tmp/pro3-replay.json \
  > /tmp/combi2-replay.json
python -B scripts/combi2/evaluate.py /tmp/combi2-replay.json --tickets /tmp/combi2-tickets.json \
  > /tmp/combi2-results.json
PYTHONPATH=scripts/m3 python -B -m unittest discover -s scripts/combi2
```

## Besluit

De historische uitkomsten geven onvoldoende grond om V3, een vaste voordeeldrempel of versoepelde frequentie in te voeren. Voor een eventuele onafhankelijke meting blijven V3 en V1 de vooraf gekozen vergelijking in de band 2,00 tot onder 2,50. Daarvoor is één gezamenlijke, verifieerbare Unibet-momentopname per speeldag nodig. Met 22 ticketdagen in dit archief is een schatting van de benodigde looptijd onzeker. De live meetproef en het productiebesluit staan open.

## Vervolgproef met recente vorm

Voor elk toetsseizoen kiest de proef de drempel met het hoogste nettoresultaat op alle eerdere seizoenen vanaf 2023/24. Bij gelijke resultaten wint de strengste drempel. Per ploeg tellen de laatste vijf competitieduels. De laagste van beide aantallen Over 1,5 bepaalt of het duel in aanmerking komt. De builder kiest vervolgens de hoogste gezamenlijke V3-kans binnen de band 2,00 tot onder 2,50.

Beide keren koos de training vijf uit vijf. In 2024/25 en het beschikbare deel van 2025/26 vielen 217 van de 335 speeldagen binnen de ruimste drempel. Een overgeslagen dag telt als nul bij het vergelijken van nettoresultaten. De rendementen hieronder gelden per ingezette eenheid.

| Minimum per ploeg | Tickets | Gewonnen | Netto | Rendement |
| --- | ---: | ---: | ---: | ---: |
| 5 uit 5 | 14 | 8 | +3,17 | +22,65% |
| 4 uit 5 | 150 | 68 | −9,49 | −6,33% |
| 3 uit 5 | 217 | 102 | −5,68 | −2,62% |

De gepaarde weekintervallen voor beide versoepelingen ten opzichte van vijf uit vijf omvatten nul. De beperkte 14 tickets geven weinig zekerheid over toekomstig rendement. De eerder gerapporteerde 22 tickets bevatten ook het eerste trainingsseizoen.

Een logistische regressie gebruikt de logit van de bestaande schotenvariant als vaste basis. Ze leert per seizoen een constante en een gewicht voor het laagste aantal treffers min vier met een straf van 50 maal de som van de gekwadrateerde parameters. Alleen eerdere seizoenen met beschikbare kandidaatkansen tellen voor de training. België gebruikt Basis. Op 2.808 toetsduels ging de Brier-score van 0,172046 naar 0,171941. Het gepaarde 95%-interval voor het verschil over 2.000 trekkingen van kalenderweken liep van −0,000506 tot +0,000294. Alle 14 gekozen tickets bleven identiek. De proef gebruikt dezelfde eerder onderzochte seizoenen en historische prijsbron.

Herhaal de replay hierboven met de aanvullende telling per ploeg en voer daarna de vervolgproef uit. [Resultaten per seizoen](frequentie.json)

```sh
OPENBLAS_NUM_THREADS=1 python -B scripts/combi2/frequency.py /tmp/combi2-replay.json > /tmp/frequentie.json
```

## Gemengde markten en betrouwbaarheid

In 2024/25 en 2025/26 tot 7 maart toetsten we op 2.886 duels uit de vijf grote competities of de geschatte kansen overeenkomen met de uitslagen. De gemengde builder vereist minstens twee markten op verschillende wedstrijden. De vrije builder mag ook overal dezelfde markt kiezen. Elke builder kiest per dag en band het ticket met de hoogste productkans uit twee of drie duels met unieke ploegen. De ondergrens per prijs is 1,10. Per ticket rekenen we één fictieve eenheid.

| Oddbereik | Gemengd | Na kalibratie | Vrij | Na kalibratie |
| --- | ---: | ---: | ---: | ---: |
| 2 tot onder 2,50 | −10,21% | −7,08% | −6,62% | −4,33% |
| 2,50 tot onder 3 | −4,23% | −7,97% | −4,81% | −6,72% |
| 3 tot en met 4 | −4,77% | −6,87% | −3,02% | −6,38% |

In de laagste band veranderden 15 van de 272 gemengde tickets. Het aantal winnaars steeg van 114 naar 118. Het verschil in netto per beschikbare dag bedroeg +0,0305 met een indicatief 95%-weekinterval van −0,0013 tot +0,0673. Bij hogere odds nam het verlies toe. De vrije variant koos na kalibratie in de laagste band 165 keer uitsluitend Over 1,5, 112 keer gemengde markten en 2 keer uitsluitend Over 2,5.

De gemiddelde kans voor beide ploegen scoren steeg van 53,35% naar 54,59% bij 54,50% werkelijk. De gepaarde weekintervallen van de verandering in Brier-score omvatten nul voor alle drie de markten. Er is onvoldoende bewijs om de kalibratie of een verplichte mix te activeren.

Deze verkennende vergelijking gebruikt de bestaande onderzoeksregressies met tegenstanderkenmerken uit de studie over 18 competities. Training liep tot en met 2020/21 en parameterkeuze tot en met 2022/23. De toets en de aanvullende kalibratie gebruiken Engeland, Spanje, Duitsland, Italië en Frankrijk. Per markt leren we een constante en een helling op de logit van eerdere voorspellingen vanaf 2023/24, met een straf van 50 maal de som van de gekwadrateerde afwijkingen van de identiteitsfunctie. Voor elk seizoen gebruiken we alleen voorafgaande seizoenen. De eis van twintig eerdere competitieduels per team vervangt hier de frequentiefilter. Daardoor zijn de cijfers niet rechtstreeks vergelijkbaar met de productiezoeker.

De gekoppelde FootyStats-prijzen voor alle drie de markten komen uit hetzelfde archief. Bookmaker en gelijktijdige beschikbaarheid zijn onbekend. Het rapport bevat ook uitkomsten bij 1% lagere individuele prijzen, uitsplitsingen per seizoen en vergelijkingen op gemeenschappelijke dagen. [Resultaten](mixed.json)

```sh
OPENBLAS_NUM_THREADS=1 PYTHONPATH=scripts/m3 python -B scripts/combi2/mixed.py "$ARCHIVE" "$FOOTYSTATS_CSV" > /tmp/mixed.json
PYTHONPATH=scripts/m3 python -B -m unittest discover -s scripts/combi2
```
