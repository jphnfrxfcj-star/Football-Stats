# Samenstelling van weekendtickets · W10–W14

Alle zeven varianten kozen op 63 weekenden twee tickets zonder gedeelde wedstrijden. We rekenen één fictieve eenheid per ticket. Alleen de samenstelling en de rangschikking verschillen. Dezelfde historische dagen en marktprijzen zijn eerder gebruikt bij [W2 en W6](markt.md).

| Strategie | Raak op 126 | Winstweekenden | Beide verloren | Langste verliesreeks | Maximale terugval | Rendement |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| W2 · Model | 63 | 46 | 16 | 3 | 9,28 | +3,16% |
| W6 · Model en markt gelijk gewogen | 63 | 42 | 20 | 3 | 9,70 | +1,83% |
| W10 · Twee wedstrijden | 63 | 47 | 15 | 3 | 9,24 | +3,48% |
| W11 · Drie wedstrijden | 50 | 37 | 26 | 3 | 28,98 | −16,69% |
| W12 · Favoriete selectie en hogere odd | 45 | 37 | 26 | 6 | 37,85 | −25,05% |
| W13 · Verschillende competities per ticket | 64 | 45 | 17 | 3 | 13,27 | +4,98% |
| W14 · Conservatieve kans per selectie | 56 | 38 | 24 | 4 | 17,60 | −10,42% |

De verliesreeks telt opeenvolgende onderzochte weekenden met negatief saldo. De terugval meet de daling vanaf de hoogste eerdere balans na afrekening per weekend. Een gelijkspel in saldo telt apart.

## Stabiliteit

| Strategie | 2024/25 | 2025/26 t/m 2 maart | Beide perioden met 1% lagere losse prijzen |
| --- | ---: | ---: | ---: |
| W2 | −4,97% | +14,72% | +0,96% |
| W6 | −5,66% | +12,49% | −0,24% |
| W10 | −7,22% | +18,70% | +1,42% |
| W11 | +0,05% | −40,51% | −19,16% |
| W12 | −25,72% | −24,11% | −26,54% |
| W13 | −4,63% | +18,66% | +2,80% |
| W14 | −15,67% | −2,96% | −12,21% |

W13 won één ticket meer dan W2 en had twee extra weekenden waarop beide verloren. W10 won evenveel tickets als W2. De gepaarde 95%-intervallen voor het verschil in netto per weekend tegenover W2 omvatten nul voor W10 (−0,154 tot +0,168 eenheid) en W13 (−0,182 tot +0,238). De cijfers geven onvoldoende grond om een nieuwe standaard te kiezen.

## Onderzoekskeuzes

W10 tot W13 rangschikken zoals W2 op productkans. W12 vereist voor één duel minstens 80% modelkans en een odd tot en met 1,35. De andere odd is minstens 1,60. Deze grenzen zijn een onderzoekshypothese. Bij W13 moeten alle competities binnen één ticket verschillen. W14 gebruikt per selectie de laagste van modelkans en proportioneel voor marge gecorrigeerde marktkans. Dit is een eenvoudige voorzichtige regel. Ze koos 125 keer twee wedstrijden en eenmaal drie.

Elk ticket heeft een totale odd van 2 tot en met 4. De eerste keuze krijgt voorrang. De volgende keuze sluit de al gebruikte wedstrijden uit. De prijsproef houdt de tickets vast. De intervallen gebruiken 5.000 gepaarde trekkingen van weekenden zonder correctie voor meerdere vergelijkingen. De bookmaker en het waarnemingstijdstip van de archiefprijzen zijn onbekend. [Alle cijfers per positie en seizoen](samenstelling.json)

```sh
OPENBLAS_NUM_THREADS=1 PYTHONPATH=scripts/m3 python -B scripts/combi2/composition.py "$ARCHIVE" "$FOOTYSTATS_CSV" > /tmp/samenstelling.json
PYTHONPATH=scripts/m3 python -B -m unittest discover -s scripts/combi2
```
