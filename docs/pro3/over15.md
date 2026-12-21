# Pro 3.0 · Eerste implementatie voor Over 1,5

[P1–P8](../pro-3-implementatie.md) · [Meetresultaten](over15-results.json)

## Uitkomst

De bestaande proef met schoten op doel en tegenstanders blijft de kandidaat voor Over 1,5. De extra kalibratie gaf geen betere resultaten. De onafhankelijke bevestiging voor een productieactivering staat nog open.

| Variant                                   | Brier op 3.287 duels |
| ----------------------------------------- | -------------------: |
| Huidig Pro                                |             0,172676 |
| Bestaande schoten- en tegenstandervariant |             0,172268 |
| Alleen de schotentermen                   |             0,172566 |
| Alleen de tegenstandertermen              |             0,172490 |
| Huidig Pro met kalibratie                 |             0,172835 |
| Bestaande kandidaat met kalibratie        |             0,172333 |

Lager is beter. De schoten- en tegenstandertermen zijn afzonderlijk aangezet met de bestaande gewichten. Dit meet hun bijdrage aan de vaste correctie. Voor 2024/25 is de logistische kalibratie getraind op 2023/24. Voor 2025/26 zijn beide eerdere toetsseizoenen gebruikt. Een vaste L2-straf van 50 op de gekwadrateerde coëfficiënten houdt de kalibratie dicht bij de oorspronkelijke kansen. De toets gebruikt alleen duels waarop beide modellen een schatting hebben.

Het gepaarde 95%-weekinterval voor kandidaat min Pro is −0,000824 tot −0,000008 op deze twee seizoenen. De bestaande drie-seizoensvergelijking omvatte nul. De twee seizoenen zijn eerder onderzocht, dus deze uitsplitsing bevestigt geen productiewinst. Het rapport bevat ook uitsplitsingen per competitie, kansen rond 80% en de overlappende zwakke profielen. Deze groepen dienen als diagnostiek. Ze zijn geen gevalideerde betrouwbaarheidsscore.

## Reproductie

De herberekening gebruikt de productiecode uit de versie op main met commit `6dbf344` en het [gecontroleerde CSV-archief](../m3/contribution-archive.json). Voorspellingen en uitkomsten worden apart opgeslagen en gekoppeld op wedstrijd-ID. In de replay komt een uitslag pas na verwerking van de volledige speeldag in de historie. Het peiltijdstip is het begin van de speeldag. Het aftrapveld gebruikt een vaste middagwaarde voor de reconstructie. Deze voorspellingen komen uit een dagarchief.

Van 16.111 duels vanaf 2017/18 hadden 1.123 onvoldoende historie en 22 een Pro-kans zonder voldoende schotgegevens voor de kandidaat. Alle 14.988 beschikbare Pro-kansen zijn numeriek identiek aan de eerdere replay. De maximaal gemeten afwijking voor de kandidaat was 3,33 × 10⁻¹⁶ op 14.966 duels, met de onafhankelijk in Python opgebouwde kenmerken. Er zijn vijf competities. Voor België gebruiken we Basis als referentie in een latere, afzonderlijke proef met alleen reguliere duels.

```sh
node scripts/m3/contribution.mjs "$ARCHIVE" > /pad/naar/archived-pro.json
node scripts/pro3/replay.mjs "$ARCHIVE" > /pad/naar/replay.json
OPENBLAS_NUM_THREADS=1 PYTHONPATH=scripts/m3 python -B scripts/pro3/evaluate.py \
  /pad/naar/replay.json /pad/naar/archived-pro.json "$ARCHIVE"
PYTHONPATH=scripts:scripts/m3 python -B -m unittest discover -s scripts/pro3
```

Met deze levering zijn de Over 1,5-replay en de evaluatie van de vaste kandidaat, haar kenmerken en kalibratie uitvoerbaar. Nieuwe marktmodellen, het Belgische traject, een afzonderlijke betrouwbaarheidsscore, de combitoets met nieuwe kansen en productieactivering blijven open.
