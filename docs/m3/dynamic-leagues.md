# Competitie, ploegsterkte en wedstrijdprofiel

Over 1,5, historische controle over 2023/24 tot en met 2025/26. [Cijfers per competitie, seizoen en krachtsverhouding](dynamic-leagues.json) · [Centraal overzicht](../onderzoek.md)

| Model | Brier alle 18.538 | Brier profiel 871 | Gemiddelde voorspelling profiel |
| --- | ---: | ---: | ---: |
| Referentie met eigen basisniveau per competitie | 0,180655 | 0,204846 | 73,0% |
| Plus recente competitiecijfers | 0,180682 | 0,204851 | 73,2% |
| Plus ploegsterkte bij de referentie | 0,180608 | 0,204757 | 72,5% |
| Beide met wedstrijdprofiel en interacties | 0,180629 | 0,204584 | 71,1% |

Een lagere Brier-score betekent een kleinere gemiddelde kwadratische fout per duel. Bij twee zwakke aanvallen en defensies vielen in 620 van 871 wedstrijden minstens twee goals (71,2%). De gecombineerde variant schat het groepsgemiddelde goed. Het verschil in Brier met de referentie is −0,000262 met indicatief 95%-interval −0,001518 tot +0,000987. De winst over alle duels is klein en wisselt per seizoen. Geen aanleiding voor een modelwissel.

## België

- 875 duels, gemiddeld 1,55 thuisgoals en 1,21 uitgoals. De sterkere ploeg maakte zelf twee of meer goals in 206 van 353 duels met een duidelijk puntenverschil. In 63 daarvan bleef de andere ploeg op nul.
- Van 56 profielduels eindigden er 5 op 0–0, 14 op 1–0 en 3 op 0–1. Over 1,5 viel 34 keer (60,7%). De schatting daalde van 76,7% naar 74,7%. De steekproef omvat historische play-offs. Zie ook de [uitsplitsing zonder play-offs](league-effects.md).
- De gemiddelde fout van de gecombineerde variant daalde over alle Belgische duels in elk van de drie seizoenen. Het interval over alle Belgische duels omvat nul. De cijfers betreffen onderzoeksmodellen. België gebruikt in de app Basis.

## Methode

De [eerdere referentie](league-effects.md) wordt voor elk toetsseizoen getraind op de eerdere seizoenen vanaf 2015/16. De invoer gebruikt uitsluitend eerdere speeldagen binnen dezelfde divisie. Minimaal twintig eerdere competitieduels per team, ook over seizoensgrenzen. Tijd sinds promotie of terugkeer wordt niet apart gewogen. De eerder bekeken seizoenen maken dit verkennend onderzoek.

De competitievorm gebruikt de laatste maximaal 300 duels, met gemiddelde thuis- en uitgoals en aandelen Over 1,5, beide scoren, 0–0, 1–0 en 0–1. Ploegsterkte gebruikt punten per wedstrijd over twintig duels. Laag is onder 1,10, midden van 1,10 tot onder 1,80 en hoog vanaf 1,80. De cijfers 0, 1 en 2 in de JSON geven deze drie groepen aan. Dit zijn vormgroepen, geen officiële rangschikkingen. De sterkere ploeg telt als favoriet bij minimaal 0,50 punt verschil. Deze definitie gebruikt geen bookmakerprijzen.

De gecombineerde variant bevat ook het profiel (voor beide teams maximaal twaalf goals voor en minstens vijftien tegen in tien duels), de wisselwerking met de Over 1,5-frequentie en krachtsverschillen, en de wisselwerking tussen de frequentie en laag–laag of laag–hoog. De gewichten van deze kenmerken zijn gedeeld over competities. Tactiek en speelstijl zijn niet rechtstreeks gemeten. Intervallen gebruiken 2.000 gepaarde trekkingen van kalenderweken zonder correctie voor het aantal groepen.

Gebruik de archieven uit de [combistudie](combo-study.md). De prijstabel wordt alleen door de gedeelde invoercontrole vereist.

```sh
OPENBLAS_NUM_THREADS=1 python scripts/m3/dynamic_leagues.py "$ARCHIVE" /tmp/fstats.csv > /tmp/dynamic-leagues.json
python -B -m unittest discover -s scripts/m3
```
