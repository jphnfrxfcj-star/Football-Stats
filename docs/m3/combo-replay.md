# Historische combitest van 21 december 2026

Per datum en model kiest de simulatie maximaal één ticket per interval [2, 2,5), [2,5, 3) en [3, 4]. Twee tot zes wedstrijden, elke ploeg één keer per ticket, prijs vanaf 1,10. Beide modellen moeten een kans hebben. We maximaliseren het product van prijs en geschatte kans, ook als het onder één ligt. De kans is het product van de losse kansen onder de aanname van onafhankelijkheid. De simulatie gebruikt een vaste fictieve inzet van één eenheid. Dit is een afzonderlijke onderzoeksregel. De app verandert niet.

## Over 1,5

Twee bewaarde Matchday-dagoverzichten van 15 december 2026 rond 07.56 UTC bevatten 34 Unibet België-prijzen voor 19 en 20 december. Beide teams moeten minstens zes overs in tien duels hebben. De reconstructie gebruikt de beschikbare competitiehistorie tot en met 14 december. De tickets zijn achteraf samengesteld. Eerder besproken uitslagen waren al bekend. Matchday leverde de eindstanden met controle van clubs en aftrap.

Pro haalde 6/6 (+10,18 eenheden), de kandidaat met schoten en tegenstandersterkte 5/6 (+6,86 eenheden, afgerond). Samen waren er tien unieke tickets waarvan negen gewonnen, met maar vijftien verschillende wedstrijden. De uitkomsten zijn sterk afhankelijk. Geen bewijs voor een modelwissel of winstgevendheid.

## Over 2,5

Football-Data.co.uk, Bet365-kolom B365>2.5, vijf competities, 2024/25 en 2025/26. Beide ploegen minstens vijf overs in tien duels. Pro gebruikt hier M1, Basis de gewogen kans. De aparte Over 1,5-kandidaat is hier niet toepasbaar. De historie begint in 2022/23 en bevat alleen eerdere speeldagen. De modellen zijn eerder onderzocht op deze seizoenen. De exacte tijd van de prijzen en gezamenlijke beschikbaarheid zijn onbekend.

| Model | Tickets gewonnen |  Netto | Rendement |
| ----- | ---------------: | -----: | --------: |
| Pro   |          166/526 | −51,39 |    −9,77% |
| Basis |          168/526 | −39,46 |    −7,50% |

221 dagen met minstens één ticket. Geen combinatie van beide markten in één rendementsgetal. Voor een onafhankelijke vervolgtoets moeten de geselecteerde tickets en prijswaarnemingen vooraf vastliggen.

## Herhalen

Gebruik lokale kopieën van het CSV-archief, de twee odds-board-responses en beide fixtures-responses. De prijsopnamen zijn niet via de huidige API terug te halen. De bronbestanden blijven lokaal.

```sh
node scripts/m3/combo-history.mjs "$ARCHIVE" > /tmp/c25.json
node scripts/m3/combo-snapshot.mjs "$ARCHIVE" "$BOARD19" "$BOARD20" > /tmp/c15.json
python scripts/m3/combo_replay.py /tmp/c15.json /tmp/c25.json "$RESULT19" "$RESULT20" > /tmp/tickets.json
python -B -m unittest discover -s scripts/m3
```
