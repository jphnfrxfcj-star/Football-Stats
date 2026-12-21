# Wanneer een combi overslaan?

Vervolg op de [historische simulatie](combo-study.md). Dezelfde controledagen zijn opnieuw gebruikt. Dit is verkennend onderzoek met meerdere filters, zonder onafhankelijke bevestiging. Alle percentages zijn simulaties bij de gearchiveerde prijzen met onbekende bookmaker en onbekend meetmoment.

## Filter achteraf op de eerder gekozen tickets

Per builder zijn er 575 dagen met een Over 1,5-ticket in [2, 2,5). Bij overslaan is de inzet nul, anders één eenheid. Geen vervanging op dezelfde dag. Voor A, de hoogste geschatte kans, betekent voordeel de kans maal de totale odd min één.

| Filter A | Tickets | Gewonnen | Netto | Rendement |
| --- | ---: | ---: | ---: | ---: |
| Geen | 575 | 286 | +20,37 | +3,54% |
| Positief voordeel | 301 | 145 | +1,38 | +0,46% |
| Minstens 5% voordeel | 191 | 95 | +8,72 | +4,57% |
| Minstens 10% voordeel | 89 | 50 | +17,39 | +19,54% |
| Individuele odds maximaal 1,30 | 196 | 97 | +1,82 | +0,93% |
| Individuele odds minimaal 1,20 | 338 | 168 | +14,70 | +4,35% |
| Alle competities verschillend | 286 | 145 | +16,55 | +5,79% |
| Minstens één Belgische wedstrijd | 100 | 51 | +4,82 | +4,82% |

Het rendement per ingezette eenheid steeg bij de 10%-grens, terwijl de totale winst daalde. Het indicatieve 95%-interval voor dit rendement loopt van −3,34% tot +42,51%. Ook de gepaarde verschillen in nettowinst per beschikbare dag omvatten nul. Als elke losse prijs 1% lager ligt, daalt het ongefilterde rendement tot +0,55%. De prijsgevoeligheid houdt de oorspronkelijke selectie vast.

## Twee versus drie

De 168 eerder gekozen tickets van A met twee wedstrijden haalden +13,02%. Dit vergelijkt verschillende dagen en prijzen. In een aanvullende vergelijking kiezen we op dezelfde dag uit dezelfde twaalf kandidaten twee tickets met maximaal 0,05 verschil in totale odd. We maximaliseren de som van beide geschatte ticketkansen. De twee tickets mogen wedstrijden delen. Deze selectie wijkt af van de originele tickets.

Op 144 gemeenschappelijke dagen haalden twee wedstrijden 66 winnaars bij gemiddelde odd 2,085 (−4,34%), drie wedstrijden 75 bij 2,089 (+8,79%). Het verschil van twee min drie heeft een indicatief 95%-interval van −33,47 tot +8,42 procentpunt. Alle intervallen gebruiken 2.000 trekkingen van kalenderweken met teruglegging. Geen aantoonbare voorkeur voor een vaste ticketgrootte.

[Alle filters en seizoenen](combo-skip.json) · [Gepaarde vergelijking](combo-matched.json)

Gebruik de archieven en studie-uitvoer uit de eerdere simulatie.

```sh
python scripts/m3/combo_skip.py /tmp/study.json > /tmp/skip.json
OPENBLAS_NUM_THREADS=1 python scripts/m3/combo_matched.py "$ARCHIVE" /tmp/fstats.csv > /tmp/matched.json
python -B -m unittest discover -s scripts/m3
```
