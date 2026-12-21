# Eerste weekendkeuze en strengere W4

De eerste combi won 27 van 63 keer (42,9%) bij gemiddeld 59,0% voorspeld. Het indicatieve 95%-interval voor de overschatting is 3,3 tot 28,4 procentpunt. Bij de tweede keuze waren 36 tickets raak. Het verschil tussen beide posities ontstond in één seizoen. In 2024/25 wonnen ze elk 17 van 37 keer, in 2025/26 respectievelijk 10 en 19 van 26 keer. Het gepaarde interval voor het verschil in trefpercentage loopt van −31,7 tot +3,2 procentpunt.

## Waar loopt het mis?

De eerste tickets bevatten 134 selecties, waarvan 129 voor Over 1,5. Al bij de losse selecties zien we overschatting. De werkelijke frequentie was 69,4% bij gemiddeld 78,1% voorspeld.

| Modelkans min 1/odd per selectie | Aantal | Verwacht | Uitgekomen |
| --- | ---: | ---: | ---: |
| Minder dan 10 procentpunt | 110 | 78,9% | 74,5% |
| Minstens 10 procentpunt | 24 | 74,6% | 45,8% |

De grootste afwijking zit bij een groot berekend voordeel. De prijs bevat mogelijk een marge. De prijsbron en het meetmoment zijn onbekend. Deze verkennende uitsplitsing wijst op een verband en geeft geen bewijs voor een vaste uitsluitingsgrens. Het profiel van twee zwakke aanvallen en veel tegengoals kwam slechts drie keer voor.

## Wat doet de filter?

| Variant | Actieve weekenden van 63 | Raak / tickets | Netto in eenheden | Rendement |
| --- | ---: | ---: | ---: | ---: |
| Oorspronkelijke W4 | 63 | 89 / 189 | −4,66 | −2,47% |
| Oorspronkelijke kans, meer dan 5% voordeel | 61 | 84 / 179 | −5,11 | −2,86% |
| Getraind, meer dan 0% | 59 | 65 / 141 | −5,77 | −4,09% |
| Getraind, meer dan 5% | 27 | 22 / 43 | +4,35 | +10,12% |
| Getraind, meer dan 10% | 7 | 3 / 15 | −6,70 | −44,66% |

De positieve 5%-variant speelde in 2024/25 42 tickets op 26 weekenden. In het beschikbare deel van 2025/26 was er slechts één ticket in 26 weekenden. Daardoor is de dekking voor regelmatig gebruik te wisselvallig. Het 95%-interval voor het verschil in netto per weekend tegenover W4 loopt van −0,22 tot +0,49 eenheid. De cijfers ondersteunen geen uitrol.

## Reproductie

We gebruiken de [weekendproef](weekend.md) en controleren de resultaten tegen de opgeslagen W2 en W4. Een logistische correctie per seizoen gebruikt de oorspronkelijke logit als basis, een constante, tienmaal de afwijking van de ticketkans tegenover 55% en tienmaal het grootste verschil tussen een selectiekans en 1/odd. De straf is tienmaal de som van de gekwadrateerde gewichten. De eerste training gebruikt 39 weekenden uit 2023/24 met de oorspronkelijke onderzoeksmodellen. Bij de volgende training komen 37 weekenden uit 2024/25 erbij. In de eerste trainingsperiode ontbreekt eerdere marktcalibratie. Latere voorspellingen gebruiken de bestaande jaarlijkse kalibratie.

De extra filter behoudt alleen oorspronkelijke W4-tickets waarvoor gecorrigeerde kans maal odd min één boven de gekozen grens ligt. Afgewezen tickets worden niet vervangen. De intervallen gebruiken 5.000 trekkingen van weekenden. De hypotheses komen voort uit eerdere analyses van dezelfde toetsjaren. De intervallen houden geen rekening met het zoeken tussen varianten. [Alle cijfers per seizoen en positie](selectie.json)

```sh
OPENBLAS_NUM_THREADS=1 PYTHONPATH=scripts/m3 python -B scripts/combi2/selection.py "$ARCHIVE" "$FOOTYSTATS_CSV" > /tmp/selectie.json
```
