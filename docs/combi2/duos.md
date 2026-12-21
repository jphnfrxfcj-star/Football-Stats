# Twee wedstrijden uit verschillende competities · W15–W19

Over 63 weekenden had W17 het hoogste gesimuleerde rendement. De eerste keuze won 29 van 63 keer (−3,89%) en de tweede 35 van 57 keer (+25,98%). Het historische resultaat van beide voorstellen samen geeft dus een vertekend beeld voor wie alleen de eerste kiest. De rangorde vraagt onafhankelijke validatie.

| Strategie | Raak | Winstweekenden | Volledig verloren | Overgeslagen | Rendement | 2024/25 | 2025/26 t/m 2 maart |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| W10 · Twee wedstrijden | 63/126 | 47 | 15 | 0 | +3,48% | −7,22% | +18,70% |
| W13 · Verschillende competities | 64/126 | 45 | 17 | 0 | +4,98% | −4,63% | +18,66% |
| W15 · Beide voorwaarden | 66/126 | 45 | 17 | 0 | +8,31% | −1,67% | +22,51% |
| W16 · Gelijk gewicht voor model en markt | 59/126 | 43 | 19 | 0 | −4,50% | −13,77% | +8,68% |
| W17 · Alleen Over 1,5 | 64/120 | 47 | 16 | 0 | +10,30% | −0,50% | +24,91% |
| W18 · Odd tot en met 2,25 | 66/126 | 45 | 17 | 0 | +7,54% | −2,99% | +22,51% |
| W19 · Extra filter | 10/29 | 9 | 14 | 40 | −23,81% | −28,50% | −18,04% |

We hergebruiken het [weekendprotocol](weekend.md) en reproduceren de [referenties W10 en W13](samenstelling.md). Elke strategie kiest maximaal twee tickets per weekend zonder gedeelde wedstrijden, met een fictieve eenheid per ticket. De eerdere onderzoeksmodellen zijn bevroren. W15 combineert twee duels uit verschillende competities met een totale odd van 2 tot en met 4. W16 middelt per duel de modelkans en de voor marge gecorrigeerde marktinschatting. W17 en W18 beperken elk de zoekruimte van W15. W19 behoudt uitsluitend vooraf gekozen W15-tickets met meer dan 5% berekend voordeel volgens de gemengde W16-kansen, zonder vervanging. De drempel is een onderzoekshypothese.

W17 leverde in 57 weekenden twee tickets en in zes één. De maximale terugval bedroeg 9,23 eenheden. Met alle individuele prijzen 1% lager op dezelfde tickets bleef +8,11% over. W17 en W15 kozen in 46 weekenden precies dezelfde tickets. Het 95%-interval van het verschil in netto per weekend met W15 liep van −0,135 tot +0,209 eenheid. Ook tegenover W10 en W13 omvatten de intervallen nul. De 5.000 gepaarde trekkingen van weekenden houden geen rekening met de vele eerder geteste varianten.

Het opnieuw opgehaalde FootyStats-bestand heeft dezelfde SHA-256 als het oorspronkelijke archief. De laatste prijs is van 7 maart 2026. Het laatste volledige weekend eindigde maandag 2 maart. De bookmaker en het waarnemingstijdstip zijn onbekend. Een toets op een latere, ongebruikte periode staat open. [Resultaten per positie en seizoen](duos.json)

```sh
OPENBLAS_NUM_THREADS=1 PYTHONPATH=scripts/m3 python -B scripts/combi2/pairs.py "$ARCHIVE" "$FOOTYSTATS_CSV" > /tmp/duos.json
PYTHONPATH=scripts/m3 python -B -m unittest discover -s scripts/combi2
```
