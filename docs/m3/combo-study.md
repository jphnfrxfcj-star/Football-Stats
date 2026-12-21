# Vier combibuilders over elf seizoenen

De historische controle leverde 18.992 keuzes en 9.459 unieke tickets op. Tickets zijn gelijk bij dezelfde datum, markt en wedstrijden, ongeacht de volgorde. 4.473 keuzes bevatten minstens één Belgische wedstrijd. De inzet is één fictieve eenheid per ticket. Geen van de vier strategieën sloot het volledige oddbereik positief af.

| Strategie                                  | Over 1,5 | Beide scoren | Over 2,5 |
| ------------------------------------------ | -------: | -----------: | -------: |
| A · hoogste kans                           |   −1,54% |       −5,55% |  −11,43% |
| B · hoogste berekende voordeel             |   −6,55% |       −6,73% |   −9,33% |
| C · hoogste kans met tegenstanderkenmerken |   −2,51% |       −6,94% |   −8,27% |
| D · kans, prijs en spreiding               |   −2,54% |       −6,92% |  −11,65% |
| Tickets per strategie                      |    1.615 |        1.469 |    1.664 |

Voor A bij Over 1,5 tussen 2 en 2,5 waren er 286 winnaars uit 575 tickets. Het rendement was +3,54%, met indicatief 95%-interval van −4,47% tot +12,05%. Per seizoen was dat +5,81%, −0,72% en +6,21%. Voor A bij beide scoren in dezelfde band was dat +4,37% met interval −8,41% tot +16,93%. Er is geen overtuigend bewijs van winstgevendheid.

## Werkwijze

- 72.971 duels uit 18 competities. Gebruik minimaal twintig eerdere competitieduels per team binnen dezelfde divisie. Na deze eis blijven 31.892 trainingsduels over van 2015/16 t/m 2020/21, 12.489 voor parameterkeuze in 2021/22 en 2022/23 en 18.538 ter controle vanaf 2023/24. De controlejaren zijn in ander onderzoek al bekeken. De modellen zijn aparte onderzoeksvarianten. De live modellen blijven ongewijzigd.
- Per markt twee logistische regressies. Kies de L2-straf uit 10, 100 en 1.000 op laagste Brier-score in de middelste periode. Alleen eerdere speeldagen leveren kenmerken. Het eerste model gebruikt competitie, dagen sinds vorig competitieduel (afgekapt op 14 en een indicator voor maximaal vier dagen), goals voor en tegen in vijf en twintig duels, schoten op doel voor en tegen in tien duels. Bij ontbrekende schotgegevens gebruiken we het beschikbare gemiddelde of vier bij volledige uitval, plus een indicator. Bekers, interlands en Europese wedstrijden ontbreken. Tijd tussen competitieduels is een beperkte benadering van vermoeidheid.
- Het tweede model voegt prestaties tegen vooraf als zwak ingeschatte tegenstanders, scoringsdroogte, afhankelijkheid van tegengoals en het gezamenlijke [profiel](quality.md) toe. Bij de historische tegenstanderclassificatie tellen alleen toen eerdere speeldagen. De extra kenmerken verbeteren de gemiddelde Brier-score licht op alle drie de markten.
- Per datum en markt gebruiken alle builders dezelfde maximaal twaalf hoogst ingeschatte wedstrijden volgens het eerste model. Individuele prijs minimaal 1,10. Twee tot zes verschillende duels, zonder herhaling van een ploeg. Maximaal één voorstel per builder voor [2, 2,5), [2,5, 3) en [3, 4]. Ook wanneer er geen positief verwacht rendement is. Met p en q de producten van de losse kansen van respectievelijk het eerste en tweede model en o de totale odd, maximaliseren A, B en C respectievelijk p, p × o en q. D maximaliseert √(p × q × o) × 0,95 per extra duel uit dezelfde competitie. Dit veronderstelt onafhankelijke wedstrijden. De voorselectie kan A bevoordelen.
- [Resultaten](combo-study.json) bevatten per seizoen en groep het aantal tickets, winst, rendement, maximale terugval en verliesreeks in volgorde van datum en daarna oddgroep. De intervallen gebruiken 2.000 trekkingen van kalenderweken met teruglegging. De vele onderzochte groepen en samenhang tussen weken zijn niet verrekend.
- Aanvullende vergelijking Over 1,5 op dezelfde 126 dagen zonder de voorselectie van twaalf, steeds de hoogste kans per ticketgrootte tussen 2,35 en 2,60. Twee duels leverden 51 winnaars op bij gemiddelde odd 2,4136 en −2,08% rendement. Drie duels leverden ook 51 winnaars op bij 2,4137 en −2,38%. Deze 252 simulaties staan buiten de hoofdtest.

## Bronnen en herhaling

Gebruik [Football-Data.co.uk](https://www.football-data.co.uk/data.php) met de bestandsnamen uit het manifest en de [FootyStats-tabel uit Dados_Futebol](https://github.com/santos-guidev/Dados_Futebol/blob/4440cb0dd959fe6f2961ccdb23d83e92c1a62c2c/Bases_de_Dados/FootyStats/Base_de_Dados_FootyStats.csv) als fstats.csv. De clubkoppeling gebruikt de thuis- en uitkalender, minstens zes overeenkomsten en drie meer dan de tweede kandidaat. Alleen unieke namen, gelijke datum, teams en eindscore worden aanvaard. 17.170 van 17.246 bronduels gekoppeld. De kalender van de hele controleperiode dient uitsluitend voor identificatie. In coverage staan per divisie totaal, externe bron en gekoppeld. Controleer de SHA-256-waarden in manifest bij herhaling.

Over 1,5 en beide scoren gebruiken Odd_Over15_FT en Odd_BTTS_Yes uit 17 competities tot 7 maart 2026. De bookmaker en het exacte waarnemingstijdstip zijn onbekend. Over 2,5 gebruikt B365>2.5 uit alle 18 competities tot 31 mei 2026. Gelijktijdige beschikbaarheid van de prijzen en acceptatie van de combinatie zijn onbevestigd. Er zijn geen ontbrekende prijzen geschat.

```sh
OPENBLAS_NUM_THREADS=1 python scripts/m3/combo_study.py "$ARCHIVE" /tmp/fstats.csv > /tmp/study.json
python scripts/m3/combo_summary.py /tmp/study.json > /tmp/summary.json
python -B -m unittest discover -s scripts/m3
```
