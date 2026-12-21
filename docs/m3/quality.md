# Over 1,5 tegen vergelijkbare tegenstanders

**Behoud Pro.** Schoten op doel samen met prestaties tegen zwakke tegenstanders zijn interessant voor een volgende onafhankelijke toets. De verbeteringen zijn klein en onzeker. Deze proef wijzigt geen live kansen.

## Uitslag van 2023/24 tot en met 2025/26

Onderstaande Brier-scores meten de gemiddelde kwadratische fout per duel. Lager is beter. Elke rij vergelijkt exact dezelfde duels met Pro. Het profiel vereist voor **elk** team maximaal twaalf goals voor en minstens vijftien tegen in de laatste tien competitieduels. De groepen overlappen.

| Extra informatie                     | Aantal profielduels |     Pro | Kandidaat |
| ------------------------------------ | ------------------: | ------: | --------: |
| Aanval tegen zwakke defensies        |                 240 | 0,17776 |   0,17748 |
| Defensie tegen zwakke aanvallen      |                 240 | 0,17776 |   0,17774 |
| Beide                                |                 240 | 0,17776 |   0,17757 |
| Schoten op doel voor en tegen        |                 237 | 0,17947 |   0,17963 |
| Beide met schoten op doel            |                 237 | 0,17947 |   0,17915 |
| xG voor en tegen in drie competities |                 138 | 0,14737 |   0,14715 |
| Alle kenmerken in drie competities   |                 138 | 0,14737 |   0,14861 |

Met schoten en beide tegenstanderkenmerken daalde de fout in de volledige reeks van 4.920 duels in alle drie de seizoenen, gemiddeld van 0,16944 naar 0,16915. In het profiel steeg de fout in 2024/25. Het indicatieve 95%-interval voor het verschil binnen het profiel loopt van −0,00236 tot +0,00168.

- **Beide teams minstens acht overs in tien duels binnen het profiel.** 74 van 93 wedstrijden haalden Over 1,5 (79,6%). Pro gaf gemiddeld 79,0% en de combinatie 77,9%. De Brier-score ging van 0,16282 naar 0,16083 (verschilinterval −0,00485 tot +0,00059). De voorspellingen waren per wedstrijd gemiddeld iets beter, terwijl het groepsgemiddelde verder van het werkelijke percentage af lag.
- **Minstens één team met minstens acht overs waarvan minstens de helft zonder eigen goal binnen het profiel.** 19 van 25 haalden de grens. Pro gaf 78,1% en de combinatie 76,3%. De Brier-score ging van 0,18174 naar 0,17950. Eén andere uitslag verschuift het percentage al vier procentpunt.

## Wat voegt xG toe?

Met dezelfde 2.680 trainingsduels en 2.930 toetsduels in Engeland, Duitsland en Spanje verbeterde toevoeging van xG aan schoten en tegenstanderkenmerken de Brier-score van 0,15561 naar 0,15529 (Pro 0,15568). Binnen de 138 profielduels ging die van 0,14931 naar 0,14861. Pro bleef daar beter in elk toetsseizoen. Van die 138 wedstrijden haalden er 114 de grens (82,6%), boven de gemiddelde Pro-kans van 77,5%. Dit geeft geen reden om de kans standaard te verlagen.

## Methode en herhaling

- Volg de [eerdere trainingsopzet](contribution.md) met dezelfde vaste Pro-kans, regularisatie en 2.000 gepaarde trekkingen per kalenderweek. De toetsjaren zijn eerder onderzocht. De intervallen vergelijken elke variant met Pro en corrigeren niet voor meerdere vergelijkingen.
- Gebruik 2017/18 tot en met 2022/23 voor training (maximaal 10.050 duels). Voor schoten en xG vereisen we tien volledige voorafgaande wedstrijden per team. Ontbrekende gegevens blijven onbekend. Gemiddelden staan per team in de volgorde voor en tegen, thuisteam eerst. Het xG-archief begint in 2020/21.
- Classificeer eerdere tegenstanders vóór hun speeldag op basis van hun toenmalige laatste tien duels. Gebruik dezelfde grenzen van twaalf voor of vijftien tegen, afzonderlijk. Neem uit de laatste twintig duels eigen goals tegen zwakke defensies en tegengoals tegen zwakke aanvallen. Voeg per gemiddelde vijf fictieve duels op het eigen twintigduelsgemiddelde toe om kleine aantallen te dempen. De historie omvat maximaal vijf seizoenen.
- Gebruik naast Football-Data.co.uk de drie onbewerkte CSV-bestanden met achtervoegsel _raw.csv van [Fahri Syaifullah, European Football Leagues Match Statistics Dataset](https://www.kaggle.com/datasets/fahrisyaifullah/european-football-leagues-match-statistics-dataset) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). De code controleert hashes, normaliseert teamnamen en koppelt uitsluitend bij gelijke datum, teams en eindstand. 6.391 van 6.396 wedstrijden kwamen overeen. Alleen historische gemiddelden worden gebruikt. Italië, Frankrijk en België vallen buiten de xG-toets. België valt ook buiten de andere varianten.
- [Scores en parameters](quality-results.json) bevatten alle zeven varianten en de extra vergelijking op identieke xG-dekking. Gebruik de omgeving uit het eerdere onderzoek met de lokale CSV-mappen ARCHIVE en XG.

```sh
node scripts/m3/contribution.mjs "$ARCHIVE" > /tmp/withteams.json
python -B -m unittest discover -s scripts/m3
OPENBLAS_NUM_THREADS=1 python scripts/m3/quality.py /tmp/withteams.json "$ARCHIVE" "$XG" > /tmp/quality-results.json
```

## Parallelle praktijktest

Vanaf de uitrol van `over15-shots-opponents-v1` tot 1 juli 2027 UTC vergelijkt de bestaande M3-taak Pro met de vaste variant `shots attack defence`. Geen xG in deze kandidaat. Dezelfde registratie op T−24 uur (±15 minuten) bevat de voorspelling, de acht invoerwaarden in trainingsvolgorde, de profielgroep en een eventuele reden voor onthouding. De taak vult oude registraties niet aan. Bij ontbrekende schoten blijft Pro beschikbaar. De vijf nationale Pro-competities nemen deel.

Het [rapport](https://matchday-be.netlify.app/api/model-v2/report) bevat tijdens de proef een veld `quality`. Vergelijk de Brier-scores van dezelfde afgewerkte wedstrijden. De hoofdvraag is of de fout binnen `weak` afneemt. Controleer ook `all` op achteruitgang. De overlappende deelgroepen `weak8` en `dependent` zijn verkennend en volgen de definities hierboven. Nul afgewerkte wedstrijden geeft geen score. Nieuwe aftraptijden en afgekeurde registraties volgen de M3-uitsluitingen. De recentste uitslag telt. De proef kan geen automatische modelwissel veroorzaken.

Uitschakelen kan met `M3_QUALITY_SHADOW=false`. De reguliere M3-proef blijft dan lopen.
