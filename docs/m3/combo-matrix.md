# Over 1,5 bij odds van 2 tot onder 2,50

Deze vervolgtest gebruikt het [bestaande archief](combo-study.md) en onderzoekt eerder bekeken seizoenen. De prijzen lopen tot 7 maart 2026. De bookmaker en het waarnemingstijdstip zijn onbekend. Eén fictieve eenheid per ticket. De resultaten kunnen geen winstgevendheid bevestigen.

## Opzet

- Voor elke controledag maximaal twaalf wedstrijden met de hoogste Over 1,5-kans volgens de vorm over twintig duels. Selecteer binnen die lijst het ticket met de hoogste productkans. Twee tot zes wedstrijden, elke ploeg hoogstens één keer. De ondergrens per prijs is 1,10. Daarmee krijgt de twintigduelsvariant een mogelijk selectievoordeel.
- Hertrain de logistische regressie vóór elk seizoen 2023/24 tot en met 2025/26 met alle eerdere seizoenen vanaf 2015/16. Elk team heeft twintig eerdere wedstrijden in dezelfde competitie. Alle varianten gebruiken competitie en dezelfde L2-straf (1.000). Vorm betekent gemiddelde goals voor en tegen in 5, 10 of 20 duels. De locatievariant gebruikt ook maximaal tien eerdere thuis- respectievelijk uitduels en vijf fictieve wedstrijden op het eigen twintigduelsgemiddelde. De profielvariant gebruikt de eerdere tegenstanderclassificatie, scoringsdroogte en afhankelijkheid van tegengoals. Rust is het aantal dagen sinds het vorige competitieduel (maximaal veertien) en een indicator voor vier of minder dagen.
- Het volledige model combineert deze kenmerken. De vaste versie houdt de parameters uit de training tot en met 2022/23 aan. De vergelijking met de oorspronkelijke A gebruikt apart de oorspronkelijke voorselectie van A met schoten op doel en parameters getraind tot en met 2020/21. In iedere variant worden kenmerken uit de voorafgaande speeldagen bijgewerkt.
- De regel voor overeenstemming vereist een positief verwacht rendement op het hele ticket volgens alle drie varianten met locatie, profiel en volledige kenmerken. Maximaliseer hun gemiddelde ticketkans. De vergelijking op dezelfde dagen gebruikt het gewone volledige model.
- De kalendervergelijking gebruikt het [bestaande kalenderarchief](../model-v2/07-fatigue-and-calendar.md) voor de vijf grote competities. Corrigeer de volledige voorspelling met de uren sinds de vorige bekende aftrap inclusief bekers, daarna ook met een Europese uitwedstrijd binnen 96 uur per ploeg. Train de correcties met eerdere seizoensvoorspellingen vanaf 2023/24. Alleen duels met bruikbare kalender op beide zijden in 2024/25 en 2025/26 tellen mee. De indicator meet kalenderbelasting. Speelminuten en daadwerkelijk herstel zijn onbekend.
- De Brier-score meet de gemiddelde kwadratische fout op afzonderlijke wedstrijden, ook zonder prijs. Het rendement beschrijft alleen gekozen tickets. De intervallen gebruiken 2.000 trekkingen van kalenderweken, zonder correctie voor het aantal varianten. Competitieparen tellen tickets van het volledige model met beide competities. Tickets kunnen in verschillende groepen voorkomen. Alleen paren vanaf twintig tickets zijn opgenomen.

## Bevindingen

De oorspronkelijke A reproduceert de eerdere 286/575 en +3,54% (indicatief 95%-interval −4,47% tot +12,05%). Met dezelfde voorselectie haalt jaarlijkse hertraining 281/575 (+1,73%) en het volledige nieuwe model zonder schoten 266/575 (−3,74%). De modellen verschillen op meerdere kenmerken. Schoten alleen verklaren dit verschil niet aantoonbaar.

In de vormselectie verbetert de voorspelfout van vijf naar twintig wedstrijden. De twintigduelsvariant haalt −4,79%, de locatievariant −5,14%, het tegenstanderprofiel −5,14% en het volledige model −4,50%. Overeenstemming levert −0,79% op 335 dagen tegenover −0,87% op dezelfde dagen zonder die eis. De 30 tickets met België en Nederland halen +10,00%, met interval −27,80% tot +45,59%. Het aantal is te klein voor een voorkeursregel.

De kalenderproef omvat 3.209 wedstrijden, waarvan 336 na een Europese uitwedstrijd van minstens één ploeg. Op die 336 duels ging de Brier-score van 0,15398 naar 0,15378 met aftrapinterval en 0,15497 inclusief Europese indicator. Op de 218 kalenderdagen met een ticket waren de rendementen respectievelijk −2,29%, −0,47% en −4,10%. Geen automatische Europese aftrek of modelwijziging aanbevolen.

[Resultaten per seizoen en competitiepaar](combo-matrix.json)

Gebruik de archieven uit de historische simulatie en de eerdere kalenderproef. De kalenderadapter controleert de bronbestanden aan de hand van de lokale inventory.json.

```sh
node scripts/m3/combo-calendar.mjs "$ARCHIVE" "$CALENDAR" > /tmp/matrixcal
OPENBLAS_NUM_THREADS=1 python scripts/m3/combo_matrix.py "$ARCHIVE" /tmp/fstats.csv /tmp/matrixcal > /tmp/matrix.json
python -B -m unittest discover -s scripts/m3
```
