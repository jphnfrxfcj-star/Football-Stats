# Marktprijzen en weekendkeuzes W6–W9

De vier varianten kozen op dezelfde 63 weekenden telkens twee tickets zonder gedeelde wedstrijden. W2 reproduceert de eerdere cijfers. We gebruiken één fictieve eenheid per ticket en dezelfde zoekruimte van twee of drie duels met een totale odd van 2 tot en met 4. [Weekendproef](weekend.md)

| Methode | Gewonnen van 126 | Gemiddelde voorspelling | Rendement | 2024/25 | 2025/26 t/m 2 maart |
| --- | ---: | ---: | ---: | ---: | ---: |
| W2 · Bestaande onderzoeksvariant | 63 | 57,69% | +3,16% | −4,97% | +14,72% |
| Alleen marktprijzen | 62 | 45,58% | −0,96% | −2,15% | +0,73% |
| W6 · Gelijk gewicht | 63 | 50,40% | +1,83% | −5,66% | +12,49% |
| W7 · Grote afwijkingen uitsluiten | 59 | 56,35% | −4,42% | −11,92% | +6,26% |
| W8 · Getraind per markt | 55 | 50,77% | −12,17% | −15,72% | −7,13% |
| W9 · Extra gewicht per competitie | 57 | 50,96% | −8,94% | −15,64% | +0,60% |

W6 voorspelde gemiddeld 50,40% bij 50% werkelijk. De eerste keuze won 30 van 63 keer tegenover 27 bij W2. W6 verloor wel beide tickets in 20 weekenden tegenover 16 bij W2. Bij 1% lagere individuele odds op dezelfde tickets blijft bij W2 +0,96% rendement over en bij W6 −0,24%. Alle gepaarde 95%-intervallen voor het verschil in netto per weekend met W2 omvatten nul. De vergelijking gebruikt 5.000 trekkingen van weekenden en eerder onderzochte seizoenen.

## Methode

Bij alle 7.721 bruikbare marktprijzen uit de vijf grote competities was de tegenprijs aanwezig. De marktinschatting q is de inverse odd gedeeld door de som van beide inverse odds. Dat verdeelt de marge proportioneel. De bookmaker en het meetmoment van de FootyStats-prijzen zijn onbekend. Gelijktijdige beschikbaarheid op vrijdag is onzeker.

- W6 middelt de twee kansen per wedstrijd vóór vermenigvuldiging.
- W7 verwijdert selecties waarvan de modelkans minstens tien procentpunt boven de ruwe inverse odd ligt, volgens de [eerdere diagnose](selectie.md). De overige selecties behouden hun modelkans.
- W8 gebruikt per markt een logistische regressie met logit(q) als basis. Ze leert een constante, het gewicht voor het verschil tussen de logits van model en markt en een correctie op logit(q). De straf is tienmaal de som van de gekwadrateerde parameters. W9 voegt per competitie een extra gewicht voor het verschil toe. Beide gebruiken alleen eerdere weekendresultaten vanaf 2023/24. De eerste trainingsperiode gebruikt de ongewijzigde onderzoeksmodellen. Vanaf 2024/25 geldt de jaarlijkse kalibratie uit de weekendproef.

De laagste Brier-score op losse selecties kwam bij Over 1,5 van W8 (0,17424), bij beide ploegen scoren en Over 2,5 van de marktinschatting (0,24641 en 0,24150). In het resultaatbestand volgen de markten die volgorde met sleutels 0, 1 en 2. Het verschil tussen losse voorspellingen en geselecteerde tickets verdient onafhankelijke toetsing. [Resultaten](markt.json)

```sh
OPENBLAS_NUM_THREADS=1 PYTHONPATH=scripts/m3 python -B scripts/combi2/market.py "$ARCHIVE" "$FOOTYSTATS_CSV" > /tmp/markt.json
PYTHONPATH=scripts/m3 python -B -m unittest discover -s scripts/combi2
```
