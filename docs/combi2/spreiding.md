# Spreiding tussen gemengde combi’s

Op 137 speeldagen kon elke strategie drie tickets maken. Volledige spreiding bracht het aantal dagen waarop alle drie verloren van 57 naar 41. Dat is een daling van 41,6% naar 29,9%. Het indicatieve gepaarde 95%-interval voor het verschil loopt van −18,7 tot −4,3 procentpunt. Bij alle zes volgordes van de oddsbanden daalde het aandeel dagen met drie verloren tickets in de groep met drie voorstellen per strategie. De samenstelling van die groep varieerde per volgorde.

| Gebruik per wedstrijd | Alle drie verloren | Langste reeks van zulke dagen | Grootste terugval in eenheden | Rendement |
| --- | ---: | ---: | ---: | ---: |
| Onbeperkt | 57 | 4 | 82,01 | −15,20% |
| Maximaal twee keer | 53 | 5 | 81,01 | −13,70% |
| Eenmaal | 41 | 3 | 51,23 | −7,48% |

Elke strategie zette hier 411 fictieve eenheden in. Het interval voor het verschil in nettoresultaat per dag tussen eenmaal en onbeperkt loopt van −0,155 tot +0,607 eenheid. Een winstgevend voordeel is daarmee onzeker.

## Wat als er minder wedstrijden beschikbaar zijn?

De oorspronkelijke gemengde builder leverde op 283 dagen minstens twee tickets. Bij volledige spreiding leverde de zoeker op 90 daarvan één ticket, op 56 twee en op 137 drie. Iedere strategie speelde op alle 283 dagen.

| Gebruik | Tickets | Dagen met minstens twee verloren tickets | Dagen waarop alles verloor | Langste reeks van zulke dagen | Grootste terugval | Rendement |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Onbeperkt | 830 | 193 | 113 | 5 | 86,41 | −7,19% |
| Maximaal twee keer | 777 | 183 | 111 | 8 | 106,95 | −8,60% |
| Eenmaal | 613 | 114 | 107 | 5 | 53,97 | −3,82% |

Het verschil in dagen waarop alles verloor wordt kleiner als ook schaarse dagen meetellen. Het 95%-interval loopt dan van −6,35 tot +2,20 procentpunt. In 2024/25 daalde het aantal van 67 naar 60 op 165 dagen. In het beschikbare deel van 2025/26 steeg het van 46 naar 47 op 118 dagen. Bij twee keer gebruik bleef op 278 dagen minstens één wedstrijd terugkomen. Bij volledige spreiding vervalt de mogelijkheid dat één wedstrijd meerdere tickets doet verliezen.

## Werkwijze

We herhalen de gekalibreerde gemengde onderzoeksvariant op de vijf grote competities tot 7 maart 2026. De oude uitkomsten per band moeten exact overeenkomen. Elk ticket bevat twee of drie duels en minstens twee verschillende markten uit Over 1,5, Over 2,5 en beide ploegen scoren. De historische prijsbron vermeldt geen verifieerbare bookmaker of waarnemingstijd. De proef betreft de onderzoeksbuilder met maximaal drie voorstellen per speeldag. De app kan ook over meerdere dagen zoeken.

We kiezen eerst de hoogste productkans in 2 tot onder 2,50, dan in 2,50 tot onder 3, dan in 3 tot en met 4. Eerdere keuzes blijven vast. Een wedstrijd telt ook bij een andere markt mee voor het maximum. Een band zonder geldige keuze vervalt. Een gezamenlijke optimalisatie van alle tickets zou soms meer voorstellen kunnen opleveren. De vijf andere volgordes zijn gevoeligheidsanalyses. In het resultaatbestand staan 0, 1 en 2 voor de oplopende banden en de sleutels 3, 2 en 1 voor het toegestane aantal keer per wedstrijd.

Elke inzet bedraagt één eenheid. Terugval is de grootste daling van het cumulatieve saldo vanaf een eerdere piek, gemeten na afrekening per dag. Verliesreeksen tellen opeenvolgende onderzochte speeldagen waarop alle gespeelde tickets verloren. Eén gewonnen ticket kan nog altijd een negatief dagsaldo geven. De intervallen gebruiken 2.000 gepaarde trekkingen van kalenderweken op eerder onderzochte seizoenen.

[Bronnen en gemengde proef](onderzoek.md#gemengde-markten-en-betrouwbaarheid) · [Meetresultaten](spreiding.json)

```sh
OPENBLAS_NUM_THREADS=1 PYTHONPATH=scripts/m3 python -B scripts/combi2/spread.py "$ARCHIVE" "$FOOTYSTATS_CSV" > /tmp/spreiding.json
PYTHONPATH=scripts/m3 python -B -m unittest discover -s scripts/combi2
```
