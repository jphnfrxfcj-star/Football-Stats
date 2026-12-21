# Wie maakt de tweede goal?

[Onderzoeksregister](../onderzoek.md) · [Meetgegevens per competitie en seizoen](team-goals.json)

## Uitkomst

Over 18.538 toetsduels had het [directe model](dynamic-leagues.md) de kleinste gemiddelde kwadratische fout voor Over 1,5. Beide ploegmodellen geven meer inzicht in de mogelijke uitslagen. Geen van beide rechtvaardigt een wissel van het live model.

| Model | Brier alle duels | Brier 871 profielduels | Gemiddelde voorspelling profiel |
| --- | ---: | ---: | ---: |
| Direct | 0,180629 | 0,204584 | 71,1% |
| Poisson per ploeg | 0,180780 | 0,204495 | 71,5% |
| Nul en tweede goal apart | 0,180777 | 0,204509 | 71,3% |

Het profiel vereist per ploeg hooguit twaalf goals voor en minstens vijftien tegen in de laatste tien duels. In 620 van 871 duels vielen twee of meer goals (71,2%). De kleine verbeteringen binnen het profiel zijn onzeker. De 95%-intervallen voor het verschil met het directe model zijn −0,001099 tot +0,000950 voor Poisson en −0,000827 tot +0,000720 voor de aparte kansen.

## België

Bij alle 875 Belgische duels haalde 76,5% Over 1,5. Bij de 56 profielduels was dit 60,7%. Het directe model gaf daar 74,7%, Poisson 74,8% en de aparte kansen 75,2%.

| Belgische profielduels | Voorspeld | Werkelijk |
| --- | ---: | ---: |
| Gemiddeld aantal thuisgoals, Poisson | 1,49 | 1,48 |
| Gemiddeld aantal uitgoals, Poisson | 1,20 | 1,02 |
| Uitploeg scoort niet, apart model | 30,8% | 42,9% |
| Thuisploeg maakt minstens twee goals, apart model | 43,6% | 33,9% |
| 1–0, apart model | 10,2% | 25,0% |

Van de 24 duels zonder uitgoal eindigden er vijf in 0–0, veertien in 1–0 en vijf met twee of meer thuisgoals. Het gemiddelde aantal thuisgoals benadert de werkelijkheid goed. Toch overschat het aparte model hoe vaak de thuisploeg tweemaal of vaker scoort.

| Seizoen | Profielduels | Uitploeg op nul | 1–0 | Over 1,5 |
| --- | ---: | ---: | ---: | ---: |
| 2023/24 | 27 | 16 | 9 | 13 |
| 2024/25 | 23 | 6 | 4 | 16 |
| 2025/26 | 6 | 2 | 1 | 5 |

De groep is klein en selectief, met historische play-offs. Het grote aandeel 1–0 in 2023/24 verklaart veel van de afwijking. Een vaste Belgische correctie zou voorbarig zijn.

## Methode

Train jaarlijks op alle eerdere seizoenen vanaf 2015/16. Toets op 2023/24 t/m 2025/26. Voor alle varianten gelden dezelfde invoer en tijdsgrenzen als bij het gecombineerde dynamische model. Elk team heeft twintig eerdere competitieduels. Dezelfde toetsjaren zijn eerder geanalyseerd. De resultaten zijn verkennend.

- Het directe model voorspelt Over 1,5 met logistische regressie.
- Twee Poisson-regressies schatten de gemiddelde score voor thuis en uit. Dit zijn geschatte aantallen goals uit wedstrijdhistorie. Er is geen xG-informatie per schot gebruikt.
- Per ploeg schatten twee logistische regressies de kans op nul goals en de kans op minstens twee gegeven dat de ploeg scoort. De tweede regressie wordt getraind op historische wedstrijden met minstens één eigen goal. Vermenigvuldiging met de geschatte scoringskans geeft de onvoorwaardelijke kans op minstens twee.
- Beide ploegmodellen veronderstellen conditionele onafhankelijkheid tussen de teams. Over 1,5 is de som van beide ploegen scoren, minstens twee thuisgoals met nul uitgoals en minstens twee uitgoals met nul thuisgoals. Het verloop na de openingsgoal kan met deze opzet niet worden verklaard.
- De vaste L2-straf is 1.000. De intervallen gebruiken 2.000 gepaarde trekkingen van kalenderweken. Gebruik voor reproductie dezelfde invoer als bij de [combistudie](combo-study.md). De broncontrole vereist het prijsbestand, maar de modellen gebruiken geen prijzen.

```sh
OPENBLAS_NUM_THREADS=1 python scripts/m3/team_goals.py "$ARCHIVE" /tmp/fstats.csv > /tmp/team-goals.json
python -B -m unittest discover -s scripts/m3
```
