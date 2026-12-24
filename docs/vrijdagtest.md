# Vrijdagtest

Vastgelegd op 22 december 2026, vóór de eerste registratie. Virtueel; geen bewezen winst en geen advies om in te zetten.

## Onderdelen

| Onderdeel        | Regel                                                                                        | Historische toets                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Slotprijsmodel 1 | Verwachte slotkans × Unibet-odd > 1, odd 2–3, één keuze per duel, hoogstens drie per weekend | 190 keuzes bij bet365 (2021/22–dec. 2026): +2,2% tegenover de slotkans (95% +1,1 tot +3,3), rendement +7,9% |
| Laatste 20       | Kans × Unibet-odd ≥ 1,03, odd 1,15–1,40                                                      | 583 duels (juli 2023–maart 2026): +3,3% (95% −0,4 tot +6,9); beste van tien bekeken varianten               |
| Eigen oordeel    | Ja, twijfel of nee vóór de aftrap; grote vijf en België, odd 1,15–1,40                       | Geen                                                                                                        |

De historische cijfers zijn mee gebruikt om de regels te kiezen. Alleen de nieuwe weekends zijn een onafhankelijke toets.

## Model

- Bron: Football-Data.co.uk, 18 competities, 2010/11 tot 16 december 2026. Kenmerken komen uit eerdere speeldagen.
- Slotprijsmodel: 150 LightGBM-bomen per uitkomst op vroege marktprijzen en vorm. Doel is de marktgemiddelde slotkans zonder marge. Het voordeel verdween zonder vormkenmerken.
- Het voordeel zat vooral buiten de grote competities; in de grote vijf en België was het niet aantoonbaar. Daarom volgt de test alle 18.
- Laatste 20: logistische regressie op goals, schoten, schoten op doel en Over 1,5 van de laatste 20 duels van beide ploegen, plus het competitiegemiddelde.
- `tests/friday-model.test.ts` toont dat de server dezelfde kenmerken en kansen berekent als de training.

## Slotprijsmodel 2

- Extra kenmerken uit slotodds van eerdere duels: sterkte van beide ploegen volgens de markt, eerdere koersbeweging en goals tegenover de verwachting.
- Verband met de echte koersbeweging: 0,35 tot en met 2024/25 en 0,27 daarna, tegenover 0,26 en 0,20 voor de kenmerken van versie 1. Opzet en mislukte varianten staan in `docs/market/closing-model-2.md` op de tak `research/market-odds`.
- `/slotprijs` toont hetzelfde model op elk moment. Die bètalijst telt niet mee in de test.

## Beoordelen

- Slotkansen worden sinds 24 december, vóór de eerste registratie, met de machtmethode van marge ontdaan. De proportionele methode schatte het voordeel bij odds 2–3 te hoog in; een model met de kenmerken van versie 1 komt met de nieuwe methode op ongeveer +1,2% in plaats van +2,2%.
- Slotprijsmodel: eerst op waarde tegenover `AvgC`, daarna op rendement. Laatste 20 en oordeel: raakpercentage tegenover de Unibet-kans zonder marge.
- Tussenstand na ongeveer 150 oordelen. De regels veranderen niet tijdens de test; een nieuwe variant krijgt een nieuwe versie.

## Beperkingen

- Unibet kan een andere marge hebben dan bet365. Registratie is geen bewijs dat een inzet mogelijk was.
- Vrijdagse duels die vóór de avondregistratie beginnen, tellen niet mee in het slotprijsmodel.
- De clubnamen van 2. Bundesliga, La Liga 2, Ligue 2, Süper Lig en een deel van Griekenland en Portugal waren door de winterstop niet in de feed te controleren. Onbekende namen worden overgeslagen en gemeld.
- Op vrijdagmiddag kan de uitslag van een midweekse speelronde nog ontbreken.

## Opnieuw trainen

Seizoensbestanden als `<competitie>-<seizoen>.csv` in één map; daarna `scripts/friday/features.py`, `scripts/friday/train.py` en `scripts/friday/train2.py`. Vereist pandas, scikit-learn en LightGBM.
