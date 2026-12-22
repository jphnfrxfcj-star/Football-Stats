# Slotprijsmodel · training van 22 december 2026

**Eerste kandidaat, geen bewezen winst.** Een model dat de slotkans voorspelt, vindt bij bet365 weddenschappen aan odds 2–3 die gemiddeld beter geprijsd waren dan de slotprijs. Het echte rendement is nog niet van geluk te onderscheiden.

## Opzet

- Football-Data.co.uk, 18 competities, 2010/11 tot december 2026: 109.350 duels, 143 kenmerken (vorm, schoten, corners, thuis/uit, sterkte), alleen uit eerdere speeldagen.
- Doel: verschil tussen de vroege marktkans en de slotkans (`Avg` → `AvgC`, marge proportioneel verwijderd). LightGBM, gemiddelde van vier startwaarden, vaste instellingen. Per seizoen getraind op uitsluitend eerdere seizoenen vanaf 2019/20.
- Toets: 2021/22 tot en met december 2026, vrijdag tot en met maandag, odds 2–3, 1X2 en Over/Under 2,5, maximaal drie duels per weekend.

## Uitkomst bij bet365

| Selectie | Aantal | Tegenover slotkans | 95% (weken) | Rendement |
|---|---:|---:|---:|---:|
| Alles | 51.551 | -6,2% | | -7,1% |
| Altijd top 3 | 744 | -0,3% | -0,8 tot +0,2 | +0,5% |
| Alleen verwacht voordeel > 0, max. 3 | 220 | **+1,8%** | +0,8 tot +2,7 | +6,3% (-10,4 tot +23,2) |

- 220 selecties in 133 van 248 weekends: ongeveer 0,9 per weekend. Raak 42,7%, break-even 40,5%.
- Tegen de Pinnacle-slotprijs: +2,2% ± 1,2 (204 selecties met prijs).
- Slotwaarde positief in vijf volledige seizoenen, -0,5% in het lopende 2026/27.
- Met één startwaarde: rendement +3,6%, slotwaarde gelijk (+1,8%).

## Over 1,5

- Alleen vorm blijft duidelijk slechter dan de marktprijs. Markt + boosting is in de toets 0,00008 Brier beter (95% 0,00002 tot 0,00014): te klein tegenover de marge. In de afstelperiode was er geen verbetering.
- 16.104 duels gekoppeld aan echte Over 1,5-prijzen (FootyStats, juli 2023 tot maart 2026): blind -3,4%. Voordeel > 2% volgens markt + boosting: 197 duels, +3,4% (-4,3 tot +10,7).
- Viervoud per weekend, totale odd 2–2,5: beste varianten rond 0% (-0,2%, 120 weekends, -21,6 tot +21,7). Geen van de 14 varianten is aantoonbaar positief.

## Beperkingen

- Unibet België zit niet in de bron; bet365 is een vervanger.
- Prijsmoment (vrijdagmiddag voor weekendduels) en slot zijn volgens de bron; speelbaarheid en limieten zijn niet gecontroleerd.
- Meerdere drempels en prijzen zijn bekeken; de seizoenen zijn deels eerder gebruikt. Alleen nieuwe weekends zijn een onafhankelijke toets.
- Niet voor echte inzet.

## Opnieuw uitvoeren

Seizoensbestanden als `<competitie>-<seizoen>.csv` in `/tmp/fd`, het FootyStats-bestand als `/tmp/fs/f.csv`. Draai vanuit `/tmp/fd`: `features.py`, `goals_long.py`, `over15_fourfold.py`, `closing.py`, `closing_check.py`.
