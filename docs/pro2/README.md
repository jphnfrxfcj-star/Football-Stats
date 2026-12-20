# Pro 2.0 · Welke extra informatie helpt?

Zie ook de [profielanalyse voor Genoa–Udinese](weak-attacks.md).

Onderzoek van 20 december 2026 op basis van Matchday 1099ef6. **Behoud de drie huidige Pro-berekeningen.** De kandidaat voor Over 2,5 verdient de eerste plaats in een toekomstige vergelijking. De resultaten wisselen per seizoen. De onafhankelijke registratie, productiekansen en combiregels zijn ongemoeid gelaten.

## Vergelijking op dezelfde wedstrijden

De Brier-score is het gemiddelde gekwadrateerde verschil tussen de kans en de uitkomst (0 of 1). Lager is beter. Het interval hoort bij kandidaat min Pro.

| Markt                | Duels in 2024/25 en 2025/26 |   Basis |     Pro | Kandidaat |      95%-weekinterval |
| -------------------- | --------------------------: | ------: | ------: | --------: | --------------------: |
| Over 1,5             |                       3.305 | 0,17623 | 0,17272 |   0,17274 | −0,00013 tot +0,00019 |
| Over 2,5             |                       3.229 | 0,24712 | 0,24404 |   0,24298 | −0,00356 tot +0,00140 |
| Beide ploegen scoren |                       3.229 | 0,24917 | 0,24681 |   0,24665 | −0,00165 tot +0,00133 |

Alle intervallen omvatten nul. De log loss van Pro en de kandidaat is respectievelijk 0,52819 en 0,52827 voor Over 1,5, 0,68109 en 0,67881 voor Over 2,5 en 0,68675 en 0,68644 voor beide ploegen scoren. Er zijn geen prijzen gebruikt. Een gunstigere kansscore bewijst geen rendement.

- **Over 1,5.** De eenvoudigste combinatie won op de ontwikkelperiode. In de band van 70 tot 80% gaf de kandidaat gemiddeld 75,8% en vielen in 75,3% van 1.573 duels minstens twee goals. Het profiel met nul eigen goals en minstens twee tegengoals voegde bij de modelkeuze geen waarde toe. Er is geen basis voor een vaste aftrek bij dit soort wedstrijden.
- **Over 2,5.** De kandidaat met schoten op doel verbeterde de Brier-score met 0,00329 in 2024/25 en verslechterde hem met 0,00111 in 2025/26. De uitkomst was gunstig in Spanje, Frankrijk en Duitsland, ongunstig in Engeland en Italië. Pro gebruikt al schoten. Het verschil kan ook komen door andere trainingsjaren, teamsterkte en de lengte van het schotenvenster.
- **Beide ploegen scoren.** Het gemiddelde van de kandidaat lag dicht bij de uitkomst (54,6% versus 54,9%). Toch scoorden beide ploegen in 51,2% van 641 duels waarvoor hij gemiddeld 47,3% gaf. Een goed gemiddelde kan fouten binnen een kansgroep verbergen.

Een aparte terugblik op 572 duels uit 2026/27 vóór 13 december geeft verschillen van −0,00010, −0,00023 en −0,00301 in dezelfde volgorde. Ook die intervallen omvatten nul. De terugblik is geen prospectieve registratie.

## Wat de bestaande modellen al weten

- [Basis](../../src/analysis/engine.ts) weegt de laatste 5, 10 en 20 duels, locatie en maximaal tien onderlinge ontmoetingen. Dubbele wedstrijden tellen eenmaal. Voor dit onderzoek gebruiken we de gewogen kansen van Odds. De minimumregel van de combizoeker is een andere referentie.
- [Pro voor Over 1,5](../../server/m3/predict.ts) combineert de gewogen kans, het competitiegemiddelde en een Poisson-model met thuisvoordeel, afvlakking, tijdsverval en correctie voor tegenstanders.
- [Pro voor de andere twee markten](../../server/model-v2/features.ts) gebruikt de vastgelegde Elo- en schotenvarianten. Als controle reproduceert de nieuwe doorrekening op de oorspronkelijke vier competities en 2.676 duels de [gepubliceerde Brier-scores](../model-v2/v1/planning.json) tot op negen decimalen. Alle twintig CSV-hashes van die proef komen overeen.

## Gegevens en grenzen

De audit omvat 60 CSV-bestanden van Football-Data.co.uk, met 20.468 duels uit vijf competities vanaf 2015/16 tot en met 14 december 2026. Hiervan hebben 20.466 beide aantallen schoten op doel. Alleen de 705 duels uit 2026/27 hebben beide xG-velden. De 17.139 bruikbare rijen omvatten 20 duels vanaf 13 december die buiten alle modelbeoordelingen blijven.

- **xG.** Bewaar in een vervolgonderzoek de oorspronkelijke bron, tijd en definitie. De [catalogus van StatsBomb Open Data](https://github.com/statsbomb/open-data/blob/master/data/competitions.json) dekt de vijf mannencompetities in deze jaren onvoldoende. Meng verschillende leveranciers pas na een vergelijkbaarheidstoets. Er is geen abonnement nodig voor deze proef.
- **Vermoeidheid.** Het competitie-interval mist bekers en Europees voetbal. De [eerdere kalenderproef](../model-v2/07-fatigue-and-calendar.md) vond voor BTTS een onzeker effect van rust en een verslechtering bij toevoeging van een Europese uitwedstrijd binnen 96 uur in vier competities in 2025/26. Dit is geen conclusie over Over 2,5. Voor een nieuwe proef zijn volledige bekerkalenders en tijdstippen nodig. De kosten en gebruiksrechten van de bronnen blijven een [aandachtspunt](../model-v2/t2-bronnen.md).
- **Promovendi.** Minimaal twintig eerdere competitieduels per team zijn vereist. Clubnamen zijn de sleutels binnen de competitie. Naamswijzigingen en onderbrekingen kunnen dekking kosten. De resultaten gelden alleen voor duels met voldoende historie. Voor de twee oudere Pro-varianten vielen nog 76 van de 3.305 controleduels weg door het kortere archief vanaf 2022/23.

## Onderzoeksopzet

1. Gebruik 2015/16 als aanloop. Per competitie worden alle wedstrijden op een datum voorspeld voordat een uitslag van die dag wordt toegevoegd. De berekening gebruikt maximaal vier voorgaande seizoenen plus het lopende seizoen. Definitieve uitslagen kunnen later zijn gecorrigeerd. De reconstructie op daggrenzen is geen exacte kopie van de registratie op T−24 uur.
2. Train op 9.901 duels van 2016/17 tot en met 2021/22. Kies per markt de laagste Brier-score op 3.341 duels in 2022/23 en 2023/24. Pas daarna de gekozen methode opnieuw aan op beide periodes samen. De [eerdere selectie van Pro](../model-v2/decision.md) gebruikte de controlejaren al. De huidige vergelijking is verkennend.
3. Vergelijk tien methoden per markt. De logistische kern gebruikt competitie, Basis en de tegenstandergecorrigeerde Poisson-kans. Voeg afzonderlijk per ploeg goals voor en tegen, laatste vijf tegenover twintig, locatieverschil, schoten op doel voor en tegen, competitierust (maximaal 14 dagen en indicator voor hooguit vier dagen) of scoringsprofiel toe. Test ook alle blokken samen, histogram gradient boosting en de afzonderlijke Poisson-kans. De thuisploeg staat steeds voor de uitploeg. Voor de geselecteerde schotenvariant volgen na de kern per ploeg de gemiddelde schoten op doel voor en tegen over twintig duels. Imputatie en standaardisering gebruiken alleen de trainingsset.
4. Vergelijk op dezelfde beschikbare duels. Trek 2.000 gepaarde steekproeven van volledige kalenderweken met teruglegging. De intervallen beschrijven steekproefvariatie, zonder correctie voor eerdere modelkeuze of afhankelijkheid tussen weken.
5. Bevries de parameters uit [results.json](results.json) voor een eventuele latere proef. Registreer de kandidaat voor Over 2,5 apart en gelijktijdig met Pro, zonder invloed op de formele meting. Beoordeel vooraf vastgelegde kansen, dekking en kalibratie per competitie voordat een modelwissel wordt overwogen.

## Herhalen

Gebruik een toegelaten lokaal archief met de 60 bestanden uit het veld audit in results.json. Controleer de SHA-256-waarden. De scripts downloaden niets. Gebruik de Node-dependencies uit het project en Python 3.12 in een aparte omgeving.

```sh
python -m pip install -r scripts/pro2/requirements.txt
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
python scripts/pro2/test_train.py
node scripts/pro2/replay.mjs "$ARCHIVE" > /tmp/pro2data.json
python scripts/pro2/train.py /tmp/pro2data.json > /tmp/pro2results.json
```

Het rapport bevat per markt de parameters, alle ontwikkelscores, uitsplitsingen per seizoen en competitie en kalibratie per tien procentpunten. De tussenliggende wedstrijdgegevens blijven lokaal.
