# Eén tot drie combi’s per weekend

De vijf strategieën zijn vergeleken op 63 weekenden met bruikbare historie in de vijf grote competities. Elk ticket krijgt één fictieve eenheid. Alle strategieën gebruiken dezelfde wedstrijden, drie mogelijke markten en dezelfde gekalibreerde kansen. Binnen elk voorstel komt een ploeg hoogstens eenmaal voor. Tussen voorstellen van dezelfde strategie mag een wedstrijd nooit terugkomen, ook bij een andere markt.

| Strategie | Tickets | Raak | Gem. odd | Netto | Rendement | Winstweekenden | Alles verloren | Langste verliesreeks | Maximale terugval |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| W1 · Eerste | 63 | 27 | 2,11 | −6,83 | −10,85% | 42,9% | 57,1% | 6 | 11,51 |
| W2 · Eerste twee | 126 | 63 | 2,10 | +3,98 | +3,16% | 73,0% | 25,4% | 3 | 9,28 |
| W3 · Eerste drie | 189 | 89 | 2,10 | −4,85 | −2,56% | 49,2% | 15,9% | 4 | 14,61 |
| W4 · Positief berekend voordeel | 189 | 89 | 2,10 | −4,66 | −2,47% | 49,2% | 15,9% | 4 | 14,43 |
| W5 · Gezamenlijk | 189 | 88 | 2,10 | −8,00 | −4,23% | 47,6% | 17,5% | 4 | 19,71 |

De verliesreeks telt opeenvolgende onderzochte weekenden met een negatief saldo. De terugval meet de grootste daling vanaf een eerdere piek in het cumulatieve saldo na elk weekend. Bij W2 eindigde één weekend exact gelijk. W3 verloor alle drie de tickets in 10 weekenden en eindigde in 32 weekenden met een negatief saldo.

## Rangschikking

| Positie bij W3 | Gemiddelde voorspelling | Uitgekomen | Rendement |
| --- | ---: | ---: | ---: |
| 1 | 59,0% | 27/63 (42,9%) | −10,85% |
| 2 | 56,4% | 36/63 (57,1%) | +17,16% |
| 3 | 54,9% | 26/63 (41,3%) | −14,01% |

De eerste keuze haalt de voorspelde kans in deze steekproef onvoldoende. De tweede keuze droeg het positieve resultaat van W2. W2 haalde −4,97% in 2024/25 en +14,72% in het beschikbare deel van 2025/26. Bij 1% lagere individuele odds op dezelfde tickets blijft over beide seizoenen +0,96% over. Het gepaarde 95%-interval voor het verschil in netto per weekend tussen W2 en W1 loopt van −0,083 tot +0,425 eenheid. Deze proef geeft onvoldoende grond om de tweede positie structureel bovenaan te zetten.

## Selectie en controle

- De wedstrijdhistorie wordt per vrijdag tot en met maandag bevroren. Alleen eerdere speeldagen leveren uitslagen en schoten. Rustdagen lopen tot de speeldatum. De simulatie gebruikt de historische speelkalender en de FootyStats-prijzen. Het precieze publicatiemoment van het programma, de bookmaker en de gelijktijdige beschikbaarheid van de prijzen op vrijdag zijn onbekend.
- De onderzoeksmodellen en archiefcontrole volgen de gemengde proef. Per markt gebruiken we voor kalibratie de eerdere seizoenen vanaf 2023/24. De toets omvat 37 weekenden in 2024/25 en 26 in 2025/26 tot en met maandag 2 maart 2026. Het laatste gedeeltelijke weekend vervalt. Minimaal twintig eerdere competitieduels per team zijn vereist. [Bronnen en modellen](onderzoek.md#gemengde-markten-en-betrouwbaarheid)
- Elk ticket omvat twee of drie duels met Over 1,5, Over 2,5 of beide ploegen scoren. Eén markt of een mix is toegestaan. Elke prijs bedraagt minimaal 1,10 en de totale odd ligt tussen 2 en 4 inclusief. De geschatte kans is het product van de losse kansen. Bij gelijke kans beslissen de hoogste odd en vervolgens de vaste wedstrijd- en marktvolgorde.
- W1 tot W3 kiezen achtereenvolgens de hoogste resterende kans. W4 volgt dezelfde volgorde voor maximaal drie tickets waarvoor kans maal odd groter is dan één. Die eis liet in alle 63 weekenden drie tickets toe. W5 maximaliseert eerst het aantal tickets tot drie en daarna de som van hun kansen. Dat veranderde in 13 weekenden de selectie tegenover W3. Het leverde één winnaar minder op.
- De intervallen gebruiken 5.000 gepaarde trekkingen van weekenden. De jaren zijn eerder onderzocht. Alle strategieën delen veel tickets en tellen als alternatieven. De cijfers zijn verkennend. [Alle resultaten per seizoen en positie](weekend.json)

```sh
OPENBLAS_NUM_THREADS=1 PYTHONPATH=scripts/m3 python -B scripts/combi2/weekend.py "$ARCHIVE" "$FOOTYSTATS_CSV" > /tmp/weekend.json
PYTHONPATH=scripts/m3 python -B -m unittest discover -s scripts/combi2
```
