# U1 en U2 · Proefweergave

U1 maakt een afzonderlijke proefcomponent in `src/components/` met vertalingen in `src/i18n/en.json`. Gebruik eerst synthetische data achter een standaard uitgeschakelde schakelaar. Toon in de matchanalyse v1 en de proef naast elkaar, met markt, modelversie, kennistijdstip, dekking en uitleg bij ontbrekende gegevens. Historische frequentie als breuk, modelkans als percentage, odd met bookmaker en prijsdatum.

Voorbeeld: “Beide teams scoorden in 4 van de laatste 5 duels. Modelschatting 61%. De Europese kalender is onvolledig.” Schrijf een effect alleen toe aan rust als het model dat aantoonbaar ondersteunt. Laat de bestaande navigatie, filters, historie en standaardselectie intact.

U2 controleert met Playwright op 360, 390 en 1280 px in NL en EN. Test lange namen, ontbrekende kalender, verouderde prijs, toetsenbord, terugnavigatie en mislukte refresh. Controleer dat ondernavigatie geen actie bedekt, de pagina niet horizontaal scrolt en de uitgeschakelde proef geen extra aanvraag doet. Lever schermafbeeldingen en reproduceerbare bevindingen zonder persoonsgegevens.

## U1 · Fictieve vergelijking

De [proefcomponent](../../src/components/ModelV2Preview.tsx) staat onder de kansen op de wedstrijdpagina. Alleen een build met `VITE_MODEL_V2_PREVIEW=true` laadt de component en de bijbehorende CSS. Laat de variabele weg of gebruik `false` en bouw opnieuw om de proef uit te schakelen. De schakelaar is geen toegangscontrole. Iedereen die de ingeschakelde build gebruikt, ziet hetzelfde fictieve voorbeeld.

De wedstrijd, de twee clubs, de historische reeksen en de prijs zijn verzonnen. De geopende wedstrijd en de beschikbare bookmakerprijzen leveren geen invoer. De vaste percentages illustreren het verschil tussen twee schattingen. Bij v1 past 56% bijvoorbeeld bij het minimum van een gewogen kans van 59% en een Poisson-kans van 56%. De [M1-parameters](m1/model.json) voor beide ploegen scoren leveren met een competitiegemiddelde van 59% en 50 Elo-punten verschil (`league = 0.59`, `gap = 0.5`) afgerond 61%. De interface gebruikt alleen de voorbeeldwaarden en downloadt geen modelbestand.

De thuisploeg haalt 4/5, de uitploeg 3/5. De historische zoeker zou deze wedstrijd bij 80% uitsluiten. De Europese kalender is onvolledig en telt niet mee. De prijs van 1,95 was op het getoonde kennistijdstip 29 minuten oud. Er wordt geen actuele marge getoond.

Voor lokale inspectie in demomodus start je een nieuwe server en open je `/match/demo-2026-09-12-0`.

```sh
VITE_DEMO_MODE=true VITE_MODEL_V2_PREVIEW=true npm run dev
```

## U2 · Controle op 13 december 2026

De [Playwright-proef](../../tests/e2e/model-v2.spec.ts) draait met de demogegevens en een vaste klok. De test vervangt de namen in de wedstrijdkop door lange fictieve namen en simuleert een mislukte vernieuwing van de analyse. De vergelijking blijft staan, de foutmelding verschijnt en de terugknop en browsernavigatie werken. Enter en spatie openen en sluiten de onderbouwing. De actie blijft boven de mobiele navigatie en de pagina scrolt nergens horizontaal. Ook als een titel over twee regels loopt, staan de percentages op dezelfde hoogte.

| Venster    | Nederlands                        | Engels                            |
| ---------- | --------------------------------- | --------------------------------- |
| 360 × 800  | [Scherm](u2/model-v2-360-nl.png)  | [Screen](u2/model-v2-360-en.png)  |
| 390 × 800  | [Scherm](u2/model-v2-390-nl.png)  | [Screen](u2/model-v2-390-en.png)  |
| 1280 × 800 | [Scherm](u2/model-v2-1280-nl.png) | [Screen](u2/model-v2-1280-en.png) |

Alle zes combinaties zijn gecontroleerd in Chromium 156 op Linux met Playwright 1.63. De mobiele afmetingen zijn gesimuleerd. De screenshots tonen de toetsenbordfocus. Andere browserengines en fysieke telefoons zijn niet getest.

### Standaard uit

Op `/match/demo-2026-09-12-0` is de standaardbuild bij 390 px vergeleken met een afzonderlijke build van M2 (`c7dd3b9`). In NL en EN waren de zichtbare tekst en de acht aangevraagde paden na weglaten van bundelhashes gelijk. De component en eigen CSS ontbreken in de standaardbuild. De gedeelde Engelse vertaaltabel bevat de nieuwe teksten ook als de proef uitstaat. In de ontwikkelserver voert React Strict Mode de initiële effecten tweemaal uit. De test controleert daarom twee lokale aanroepen per bron en nul aanvragen voor de proefmodule.

### Herhalen

Gebruik een vrije poort 5173 en een nieuwe server per opdracht. De variabele `CI=1` voorkomt hergebruik van een server met de andere instelling. De ingeschakelde test stelt zelf alle drie breedtes in. Zonder `M2_SCREENSHOTS` worden geen afbeeldingen opgeslagen.

```sh
npx playwright install chromium
CI=1 VITE_MODEL_V2_PREVIEW=false npm run test:e2e -- tests/e2e/model-v2.spec.ts tests/e2e/analysis-refresh.spec.ts -g 'default-off|combined refresh' --workers=1
CI=1 VITE_MODEL_V2_PREVIEW=true M2_SCREENSHOTS=/tmp/matchday-u2 npm run test:e2e -- tests/e2e/model-v2.spec.ts --project=desktop -g 'preview at' --workers=1
```
