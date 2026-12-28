# Vrijdagtest

Vastgelegd op 22 december 2026, vóór de eerste registratie. Virtueel; geen bewezen winst en geen advies om in te zetten.

## Onderdelen

| Onderdeel            | Regel                                                                                                                              | Historische toets                                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Slotprijsmodel 1     | Verwachte slotkans × Unibet-odd > 1, odd 2–3, één keuze per duel, hoogstens drie per weekend, alleen de acht competities hieronder | Vergelijkbaar model bij bet365 (2021/22–dec. 2026): 139 keuzes, +0,6% tegenover de slotkans (95% −0,5 tot +1,8), rendement +14,0% (−6,3 tot +33,7)     |
| Slotprijsmodel 2     | Zelfde regel, prijzen en duels; alleen het model verschilt                                                                         | 218 keuzes bij bet365: +0,6% tegenover de slotkans (95% −0,3 tot +1,5), rendement +4,9% (−10,3 tot +20,0)                                              |
| Slotprijs 2 · bet365 | Model 2 en dezelfde regel, met de odds van bet365 uit `fixtures.csv` in plaats van Unibet                                          | Dezelfde 218 keuzes: dit is de prijs waarop de historische toets draaide                                                                               |
| Laatste 20           | Kans × Unibet-odd ≥ 1,03, odd 1,15–1,40, alleen de acht competities                                                                | 351 duels (juli 2023–maart 2026): +0,6% (95% −4,5 tot +5,5); over 17 competities 583 duels, +3,3% (−0,4 tot +6,9), de beste van tien bekeken varianten |
| Eigen oordeel        | Ja, twijfel of nee vóór de aftrap; de acht competities, odd 1,15–1,40                                                              | Geen                                                                                                                                                   |

De historische cijfers zijn mee gebruikt om de regels te kiezen. Alleen de nieuwe weekends zijn een onafhankelijke toets.

## Competities

De test richt zich op acht competities: Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Jupiler Pro League, Eredivisie en Primeira Liga. Sinds 24 december, vóór de eerste registratie, komen alle keuzes en oordelen daaruit (`ownLeagues`). Getraind wordt op alle 18: alleen op de acht trainen voorspelt de koersbeweging daar slechter (verband 0,29 en 0,25 tegenover 0,31 en 0,26). De prijzen en kansen van de andere tien worden mee vastgelegd, zonder keuze, voor een latere vergelijking.

In de acht is het historische voordeel kleiner dan over alle 18 (+0,6% tegenover +1,6% bij model 2) en niet aantoonbaar.

## Model

- Bron: Football-Data.co.uk, 18 competities, 2010/11 tot 16 december 2026. Kenmerken komen uit eerdere speeldagen.
- Slotprijsmodel: 150 LightGBM-bomen per uitkomst op vroege marktprijzen en vorm. Doel is de marktgemiddelde slotkans zonder marge. Het voordeel verdween zonder vormkenmerken.
- Het voordeel zat vooral buiten de grote competities.
- Laatste 20: logistische regressie op goals, schoten, schoten op doel en Over 1,5 van de laatste 20 duels van beide ploegen, plus het competitiegemiddelde.
- `tests/friday-model.test.ts` toont dat de server dezelfde kenmerken en kansen berekent als de training.

## Slotprijsmodel 2

- Extra kenmerken uit slotodds van eerdere duels: sterkte van beide ploegen volgens de markt, eerdere koersbeweging en goals tegenover de verwachting.
- Verband met de echte koersbeweging: 0,35 tot en met 2024/25 en 0,27 daarna, tegenover 0,26 en 0,20 voor de kenmerken van versie 1. Opzet en mislukte varianten staan in `docs/market/closing-model-2.md` op de tak `research/market-odds`.
- `/slotprijs` toont hetzelfde model op elk moment. Die bètalijst telt niet mee in de test.

## Dagelijkse odds

Sinds 25 december 2026 bewaart de app elke dag de Unibet-odds van alle 18 competities. Historische bronnen hebben alleen een vroege prijs en een slotprijs. Met eigen dagprijzen kan een later model leren hoe een prijs door de week beweegt. Dat vraagt minstens een half seizoen aan dagen.

## Beoordelen

- Slotkansen worden sinds 24 december, vóór de eerste registratie, met de machtmethode van marge ontdaan. De proportionele methode schatte het voordeel bij odds 2–3 te hoog in; een model met de kenmerken van versie 1 komt met de nieuwe methode op ongeveer +1,2% in plaats van +2,2%.
- Slotprijsmodel: eerst op waarde tegenover `AvgC`, daarna op rendement. Laatste 20 en oordeel: raakpercentage tegenover de Unibet-kans zonder marge.
- Tussenstand na ongeveer 150 oordelen. De regels veranderen niet tijdens de test; een nieuwe variant krijgt een nieuwe versie.

## Beperkingen

- Unibet kan een andere marge hebben dan bet365. Registratie is geen bewijs dat een inzet mogelijk was.
- De registraties van 25 december zijn onvolledig. Unibet kapt een antwoord af bij 2.000 prijzen en de server vroeg tien duels tegelijk op, waardoor de laatste zonder prijs wegvielen. Naast het weekbestand ontbreken in de Over 1,5-lijst 5 van de 75 duels: Tottenham – Bournemouth, Everton – Sunderland, Ipswich – Brentford, Coventry – Chelsea en Mechelen – Zulte Waregem. Ook de slotprijskeuzes met Unibet-odds en de dagelijkse odds van 25 tot en met 28 december missen duels. Er wordt niets achteraf aangevuld.
- Vrijdagse duels die vóór de avondregistratie beginnen, tellen niet mee in het slotprijsmodel.
- De clubnamen van 2. Bundesliga, La Liga 2, Ligue 2, Süper Lig en een deel van Griekenland en Portugal waren door de winterstop niet in de feed te controleren. Onbekende namen worden overgeslagen en gemeld.
- Op vrijdagmiddag kan de uitslag van een midweekse speelronde nog ontbreken.

## Opnieuw trainen

Seizoensbestanden als `<competitie>-<seizoen>.csv` in één map; daarna `scripts/friday/features.py`, `scripts/friday/train.py` en `scripts/friday/train2.py`. Vereist pandas, scikit-learn en LightGBM.
