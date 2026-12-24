# Matchday · onderzoeksresultaten

[Besluitlogboek combi’s — W17, historische afrekening en volgende toets](combi2/besluit.md)

[Nieuwste proef na de openingsgoal](m3/opening-goal.md) · [Live dashboard](https://matchday-be.netlify.app/model-v2) · [Actuele meetgegevens](https://matchday-be.netlify.app/api/model-v2/report)

[Implementatieplan Pro 3.0 met taken P1–P8](pro-3-implementatie.md)

De historische onderzoeken op deze tak vormen één naslagwerk. De links naar Pro 2.0 verwijzen naar de oorspronkelijke, vastgelegde versie op GitHub. Simulaties, live metingen en productievoorspellingen hebben verschillende doelen. Een historische kandidaat wordt nooit automatisch actief in Matchday.

## Voorspellingen

| Onderzoek | Bevinding of status | Cijfers |
| --- | --- | --- |
| [Pro 3.0 voor Over 1,5](pro3/over15.md) | Pro en de schotenvariant gereproduceerd. Extra kalibratie verbeterde de kandidaat niet. | [JSON](pro3/over15-results.json) |
| [Na de openingsgoal](m3/opening-goal.md) | België apart, play-offs uitgesloten van de reguliere training. Geen duidelijke verbetering vóór de aftrap. | [JSON](m3/opening-goal.json) |
| [Goals en nul goals per ploeg](m3/team-goals.md) | Het directe model blijft het nauwkeurigst voor Over 1,5 over alle duels. | [JSON](m3/team-goals.json) |
| [Competitie, ploegsterkte en profiel](m3/dynamic-leagues.md) | 18.538 toetsduels. Sterkte geeft een kleine, onzekere verbetering. | [JSON](m3/dynamic-leagues.json) |
| [Competitieverschillen](m3/league-effects.md) | Eigen basisniveau als referentie. Belgische play-offs apart bekeken. | [JSON](m3/league-effects.json) |
| [Schoten, xG en zwakke tegenstanders](m3/quality.md) | Variant met schoten en tegenstanders loopt parallel mee zonder xG. | [JSON](m3/quality-results.json) |
| [Afhankelijkheid van tegengoals](m3/contribution.md) | De getrainde correctie drukte de kans te sterk. | [JSON](m3/contribution-results.json) |
| [Over 1,5 en M3](m3/README.md) | Oorspronkelijke vergelijking en registratie rond T−24 uur. | [JSON](m3/results.json) |
| [Pro 2.0](https://github.com/jphnfrxfcj-star/Football-Stats/tree/43876fc109c19831e82f0d641f6c309fd12efd22/docs/pro2) | Tien kandidaten per markt en het voorbeeld Genoa–Udinese. | [Modellen](https://github.com/jphnfrxfcj-star/Football-Stats/blob/43876fc109c19831e82f0d641f6c309fd12efd22/docs/pro2/results.json) · [Profiel](https://github.com/jphnfrxfcj-star/Football-Stats/blob/43876fc109c19831e82f0d641f6c309fd12efd22/docs/pro2/weak-results.json) |
| [Model 2.0 en meetplan](model-v2/decision.md) | [Elo](model-v2/05-elo-rating.md), [vorm](model-v2/06-team-form.md), [wedstrijdkalender](model-v2/07-fatigue-and-calendar.md), [statistieken](model-v2/08-match-statistics.md). | [M1](model-v2/m1/report.json.gz) · [M2](model-v2/m2/report.json.gz) · [Planning](model-v2/v1/planning.json) |

## Combi’s

| Onderzoek | Bevinding of status | Cijfers |
| --- | --- | --- |
| [Marktprijs als vertrekpunt, losse 2–3 en Over 1,5](market/README.md) | Geen aanpak aantoonbaar winstgevend. Prijsvergelijking gaf een aanwijzing, bij Belgische merken zelden. | [Uitvoer](market/README.md) |
| [Slotprijsmodel voor losse weddenschappen 2–3](market/closing-model.md) | Eerste kandidaat: gemiddeld beter dan de slotprijs bij bet365. Winst niet bewezen. | [Uitvoer](market/closing-model.md) |
| [Slotprijsmodel 2](market/closing-model-2.md) | Voorspelt de slotprijs aantoonbaar beter dankzij slotodds en koersbeweging van eerdere duels. Winst niet bewezen. | [Uitvoer](market/closing-model-2.md) |
| [Twee wedstrijden uit verschillende competities W15–W19](combi2/duos.md) | W17 eindigde bovenaan. De eerste keuze was verlieslatend. | [JSON](combi2/duos.json) |
| [Samenstelling W10–W14](combi2/samenstelling.md) | W10 had de meeste winstweekenden, W13 het hoogste rendement. Beide verloren in 2024/25. | [JSON](combi2/samenstelling.json) |
| [Marktprijzen W6–W9](combi2/markt.md) | W6 schatte het gemiddelde trefpercentage goed in. W2 hield het hoogste historische rendement. | [JSON](combi2/markt.json) |
| [Eerste weekendkeuze en strengere W4](combi2/selectie.md) | Grote verschillen tussen model en prijs gingen samen met overschatting. De 5%-variant selecteerde in het laatste seizoen slechts één ticket. | [JSON](combi2/selectie.json) |
| [Weekendselectie W1–W5](combi2/weekend.md) | 63 weekenden. W2 eindigde positief over beide seizoenen samen, met een verlies in het eerste seizoen. | [JSON](combi2/weekend.json) |
| [Spreiding tussen combi’s](combi2/spreiding.md) | Op 137 dagen met drie tickets per strategie daalde het aantal dagen met drie verliezen van 57 naar 41. | [JSON](combi2/spreiding.json) |
| [Gemengde markten en betrouwbaarheid](combi2/onderzoek.md#gemengde-markten-en-betrouwbaarheid) | Kalibratie hielp in de laagste oddband en verslechterde de twee hogere banden. | [JSON](combi2/mixed.json) |
| [Combi 2.0](combi2/onderzoek.md) | Zes builders op de huidige Over 1,5-filters. In de hoofdband waren er 22 ticketdagen op 526 speeldagen. | [JSON](combi2/resultaten.json) |
| [Vorm, rust en competitieparen](m3/combo-matrix.md) | 575 dagen, aparte kalenderproef op 218 dagen. | [JSON](m3/combo-matrix.json) |
| [Dagen overslaan en ticketgrootte](m3/combo-skip.md) | Geen overtuigend bewijs voor een vaste drempel of ticketgrootte. | [Filters](m3/combo-skip.json) · [Gelijke prijzen](m3/combo-matched.json) |
| [Vier builders, elf seizoenen](m3/combo-study.md) | 18.992 keuzes, 9.459 unieke tickets. Over het hele oddbereik 2–4 was geen strategie winstgevend. | [JSON](m3/combo-study.json) |
| [Eerste combitest](m3/combo-replay.md) | Twee Unibet-speeldagen en aparte Bet365-simulatie. | [Script](../scripts/m3/combo_replay.py) |
| [Oorspronkelijke combiregels](combo-model-review.md) en [prijscontrole](combo-policy-review.md) | Historische frequenties en kansmodel afzonderlijk beoordelen. | [Audit](combo-model-audit.json) · [Prijsbeleid](combo-policy-audit.json) |

## Opslag en gebruik

- Historische rapporten en geaggregeerde cijfers staan in Git. De bronbestanden en afzonderlijke tickets staan niet allemaal in Git. Bewaar de bronarchieven apart voor een exacte herhaling. [Onderzoeksscripts](../scripts/m3)
- De live proef bewaart nieuwe registraties en uitslagversies in Supabase. Het actuele rapport bevat de velden m3 en quality tijdens de technische proef. Raadpleeg [de projectcontext](../PROJECT_CONTEXT.md) voor de productieregels.
- Vergelijk een lagere Brier-score op dezelfde duels. Rendement is een aparte maat en hangt af van prijzen. Tel overlappende proeven niet op. De prijsbron voor de grote Over 1,5- en BTTS-simulaties heeft geen vaste bookmaker of exact meetmoment.
- Voeg bij een nieuwe proef een rij toe met de methode, de toetsperiode, de bevinding en een link naar de cijfers. Bewaar eerdere resultaten onder hun oorspronkelijke naam.
