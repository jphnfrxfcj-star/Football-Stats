# Wat gebeurt er na de openingsgoal?

[Cijfers per groep](opening-goal.json) · [Centraal register](../onderzoek.md)

De eerste vergelijking beschrijft alleen wedstrijden met een bekende openingsgoal. De tweede toetst of het eerdere gedrag van beide ploegen vóór de aftrap helpt. België heeft een eigen berekening. De historische play-offs blijven buiten de reguliere vorm, de trainingsgegevens en de voorspellingstoets.

## Wedstrijdverloop

| Groep | Duels met openingsgoal | Zelf de tweede | Direct 1–1 | Geen tweede | Over 1,5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 16 andere competities | 15.192 | 6.240 | 6.055 | 2.897 | 80,9% |
| België regulier | 648 | 265 | 264 | 119 | 81,6% |
| Belgische play-offs | 133 | 55 | 54 | 24 | 82,0% |

De achterstaande ploeg kwam in België regulier 286 keer terug tot een gelijke stand, met inbegrip van bijvoorbeeld 2–2. In de play-offs gebeurde dat 59 keer. In de reguliere competitie bleef het na een Belgische thuisopener 71 van 357 keer 1–0. Na een uitopener bleef het 48 van 291 keer 0–1.

Bij het zwakke profiel (beide ploegen maximaal twaalf goals voor en minstens vijftien tegen in tien duels) waren er in België regulier 21 overs in 38 duels (55,3%). Na een bekende openingstreffer waren het 21 uit 34 (61,8%). Bij de overige competities waren dat 491/685 en 490/625. De groep met een openingsgoal vereist ook geldige tijdstippen. Vergeleken met eerdere analyses is de einddatum vroeger en zijn de Belgische vormreeksen opnieuw opgebouwd zonder play-offs.

In de 16 andere competities volgde na een openingstreffer in minuut 1–15 in 93,0% van de gevallen een tweede goal, tegen 21,5% na minuut 75. Bij minstens 0,50 punt per wedstrijd verschil in twintig voorgaande duels maakte de sterkere ploeg na haar openingsgoal in 2.091/4.065 gevallen ook de tweede (51,4%). Als de zwakkere ploeg opende was dat 728/2.299 (31,7%). De tegenstander maakte dan vaker direct gelijk (51,3% tegenover 30,0%). Dit zijn beschrijvende cijfers zonder correctie voor het tijdstip of andere verschillen.

## Toets vóór de aftrap

| Groep | Duels | Brier zonder | Brier met | Indicatief 95%-interval verschil |
| --- | ---: | ---: | ---: | ---: |
| 16 andere competities | 9.637 | 0,186084 | 0,186129 | −0,000062 tot +0,000150 |
| België regulier | 420 | 0,181732 | 0,181931 | −0,000216 tot +0,000646 |

Lager is beter. De gemiddelde fout nam in beide toetsseizoenen iets toe. De intervallen omvatten nul. Geen automatische aanpassing van de live kansen.

De proef gebruikt de kenmerken uit het [dynamische model](dynamic-leagues.md). De extra invoer kijkt naar de twintig voorgaande duels vanaf 2023/24 per ploeg, afzonderlijk voor zelf openen en op achterstand komen. Per situatie tellen de frequentie op twintig en de aandelen verdubbelen en gelijkmaken met vijf fictieve waarnemingen (twee van elk en één zonder tweede goal). Bij onvolledige aanloop is de frequentie gedeeld door twintig, ook voor teams met minder beschikbare tijdlijnen. Alleen eerdere speeldagen tellen mee. De actuele openingsminuut is vooraf onbekend en wordt niet gebruikt. Train voor 2024/25 op 2023/24 en voor 2025/26 op beide eerdere seizoenen. Toets tot en met 7 maart 2026 inclusief 0–0 en duels zonder tijdlijn. Intervallen via 2.000 gepaarde trekkingen van kalenderweken. Eerder bekeken seizoenen, dus verkennend.

## Dekking en herhaling

Football-Data.co.uk en de [eerder gekoppelde FootyStats-tabel](combo-study.md) leveren de eindstanden en doelpuntminuten. Van 16.328 duels buiten België eindigden 1.131 op 0–0. Eén tijdlijn ontbrak, twee hadden ongeldige gegevens en twee hadden onduidelijke volgorde door dezelfde minuut bij beide ploegen. Van 700 Belgische reguliere duels waren er 51 met 0–0 en één zonder tijdlijn. Van 144 historische play-offduels eindigden er 11 op 0–0. De play-offs komen uitsluitend uit 2023/24 en 2024/25. De laatste reguliere speeldagen zijn 17 maart 2024, 16 maart 2025 en 22 maart 2026. Turkije heeft geen tijdlijnen en valt buiten de analyse. Extra tijd bij 45 en 90 telt bij de betreffende helft. Profiel- en sterktegroepen vereisen twintig eerdere competitieduels per team en zijn niet berekend voor de play-offs.

```sh
OPENBLAS_NUM_THREADS=1 python scripts/m3/opening_goal.py "$ARCHIVE" /tmp/fstats.csv > /tmp/opening-goal.json
python -B -m unittest discover -s scripts/m3
```
