# Wie droeg bij aan Over 1,5?

De getrainde correctie verlaagt de kans te sterk bij twee zwakke aanvallen en kwetsbare defensies. Pro blijft ongewijzigd. De specifieke situatie waarin beide teams vaak helemaal niet bijdragen aan hun overs kwam maar één keer voor.

## Toets van 2023/24 tot en met 2025/26

Het profiel vereist per ploeg hooguit 12 goals voor en minstens 15 tegen in de laatste tien competitieduels. Een over is een wedstrijd met minstens twee goals. De rijen overlappen en de kansen zijn groepsgemiddelden.

| Selectie                                                                               |       Overs | Werkelijk |   Pro | Correctie toegepast |
| -------------------------------------------------------------------------------------- | ----------: | --------: | ----: | ------------------: |
| Alle toetswedstrijden                                                                  | 3.844/4.938 |     77,8% | 77,5% |               77,4% |
| Profiel                                                                                |     184/240 |     76,7% | 76,9% |               73,2% |
| Profiel en beide ≥8 overs                                                              |       74/93 |     79,6% | 79,0% |               75,5% |
| Idem en voor beide bij minstens de helft van de overs ≥2 tegengoals                    |       70/88 |     79,5% | 79,0% |               75,6% |
| Profiel en minstens één ploeg met ≥8 overs waarvan minstens de helft zonder eigen goal |       19/25 |     76,0% | 78,1% |               74,6% |

Bij 1–2 had de tegenstander alleen al genoeg goals voor een over. Dat betekent niet dat de eigen aanval niets bijdroeg. Bij 0–2 klopt dat wel. Als beide ploegen aan de laatste rij moeten voldoen, blijft één duel over. Voor die groep valt geen betrouwbaar percentage te geven. Bij 25 duels verandert één uitkomst het percentage al met vier procentpunt.

De Brier-score meet de gemiddelde gekwadrateerde fout per wedstrijd. Lager is beter. Binnen het profiel ging de score van 0,17776 naar 0,17939 en de log loss van 0,53999 naar 0,54408. De Brier-score verslechterde in elk toetsseizoen. Het indicatieve 95%-interval voor het verschil loopt van −0,00231 tot +0,00544 (2.000 gepaarde trekkingen van kalenderweken). De richting is onzeker. De bevinding ondersteunt geen automatische aftrek.

## Werkwijze

- Engeland, Spanje, Italië, Frankrijk en Duitsland. De 55 CSV-bestanden van Football-Data.co.uk worden gecontroleerd met [bestandshashes](contribution-archive.json). België ontbreekt. De eerste twee seizoenen vanaf 2015/16 dienen als aanloop. Per competitie worden alle wedstrijden op een dag voorspeld voordat de uitslagen aan de historie worden toegevoegd. Pro vereist twintig eerdere competitieduels per team. Latere broncorrecties zijn mogelijk.
- Train op 10.050 duels van 2017/18 tot en met 2022/23, waaronder 538 profielduels. Gebruik de logit van de vaste M3-kans als uitgangspunt. M3 is zelf tot en met 2022/23 getraind. De correctie leert dus op historische modeluitkomsten binnen de oorspronkelijke trainingsperiode. De drie latere seizoenen zijn alleen gebruikt voor toetsing van deze correctie. Ze zijn in eerder onderzoek al bekeken. De grens van 12 en 15 komt uit de eerdere Genoa-verkenning. Dit blijft verkennend onderzoek.
- Logistische regressie met vaste L2-straf (50 maal de som van de gekwadrateerde coëfficiënten), zonder extra constante. Kenmerken uit tien duels per team omvatten goals voor en tegen, overs, duels zonder eigen goal, beide teams scoren, de twee soorten afhankelijkheid, de laagste afhankelijkheid van beide teams, een interactie met hoe zelden de huidige tegenstander zelf minstens tweemaal scoort met een clean sheet en het gezamenlijke profiel. Bij nul overs krijgt het aandeel nul. Standaardisering gebruikt alleen de training. [Parameters en resultaten](contribution-results.json) volgen de volgorde in de functie `features`.
- Een vervolgtoets kan de kwaliteit van gecreëerde kansen per ploeg gebruiken zodra er voldoende historische xG beschikbaar is. Houd daarvoor nieuwe seizoenen apart.

## Herhalen

Gebruik de projectafhankelijkheden en Python 3.12 met NumPy 2.3.5 en SciPy 1.17.0. ARCHIVE verwijst naar de lokale CSV-map.

```sh
node scripts/m3/contribution.mjs "$ARCHIVE" > /tmp/contribution.json
python scripts/m3/test_contribution.py
OPENBLAS_NUM_THREADS=1 python scripts/m3/train_contribution.py /tmp/contribution.json > /tmp/contribution-results.json
```
