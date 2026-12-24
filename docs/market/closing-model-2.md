# Slotprijsmodel 2 · onderzoek van 24 december 2026

**Betere voorspelling, nog geen bewezen winst.** De lopende weekendtest is niet gewijzigd.

## Wat is toegevoegd

1. **Sterkte volgens de markt.** Per duel zijn uit 1X2 en Over/Under 2,5 de verwachte goals afgeleid. Aanval en verdediging van elke ploeg volgen uit eerdere slotodds in plaats van uitslagen (idee: Wunderlich & Memmert, PLOS ONE 2018).
2. **Koersbeweging.** Hoe de odds bij de vorige duels van beide ploegen bewogen tussen de vroege prijs en het slot, plus de trend per competitie.
3. **Pech.** Goals tegenover de verwachting volgens de slotodds.
4. Meer, kleinere stappen bij het trainen (400 bomen, leersnelheid 0,03) en een margeverdeling (machtmethode) die favorieten niet onderschat.

## Uitkomst

Keuze op 2021/22–2024/25, controle op 2025/26 tot 16 december 2026. Elk seizoen getraind op eerdere seizoenen.

| | Oud | Nieuw |
|---|---:|---:|
| Verband met de echte beweging, keuzeseizoenen | 0,259 | 0,348 |
| Verband met de echte beweging, controle | 0,204 | 0,274 |
| Extra verklaarde beweging, controle (95%) | | +3,5 punten (2,8 tot 4,1) |
| bet365, odds 2–3, max. 3 per weekend: aantal | 353 | 440 |
| … tegenover de slotkans | +1,2% (0,4 tot 2,0) | +1,6% (0,9 tot 2,3) |
| … rendement | -1,7% (-13,2 tot +10,5) | +5,0% (-5,9 tot +15,7) |

Beter in elk van de zes seizoenen. In de controleseizoenen zijn er maar 54 keuzes (slotwaarde +0,5%); dat aantal zegt niets over winst.

De eerder gemelde +1,8% en +2,2% gebruikten een proportionele margeverdeling. Die overschat de slotkans bij odds 2–3 met ongeveer 0,3 punt. Met de machtmethode is de slotwaarde van het oude model ongeveer +1,2%.

## Wat niet hielp

- Langer trainen met Pinnacle-slotprijzen vanaf 2012: slechter.
- Asian handicap als extra invoer: geen verschil.
- Alleen markt zonder vorm: slechter.
- xG (Understat, grote vijf, 2017/18–2025/26, 16.111 duels gekoppeld): verband 0,296 → 0,298 in de keuzeseizoenen en 0,266 → 0,273 in 2025/26. Te klein om een extra bron te rechtvaardigen.
- Over 1,5 vanuit de voorspelde slotprijs van Over 2,5: geen aantoonbaar betere kans.

## Prijs weegt zwaarder dan het model

- Marge van Unibet België op 1X2, 22 en 24 december: Premier League, La Liga en België ongeveer 3,3%; Serie A, Bundesliga en Ligue 1 5,6%; League Two en Portugal meer dan 10%. Over 1,5 en 2,5: 5,7 tot 8,7%. Twee meetdagen; niet bekend of dit blijvend is.
- Simulatie met die marge rond het marktgemiddelde (PL, La Liga, België, odds 2–3): slotwaarde +1,1% (0,0 tot 2,3), rendement -6,3% (-24,2 tot +11,3). Geen bewijs van winst.
- Hoogste marktprijs in plaats van bet365 (eerste nieuwe versie, proportionele marge): 709 keuzes, slotwaarde +5,9%, rendement +9,9% (2,2 tot 18,1). Niet speelbaar als zodanig: het maximum bevat bookmakers zonder Belgische vergunning.
- Wie bij Over 1,5 de slotprijs van Over 2,5 al kende, haalde +3,6% (1,1 tot 6,0) over 1.458 duels. Dat wijst op trage Over 1,5-prijzen, maar het tijdstip van de FootyStats-prijs is onbekend. Het is dus geen speelbare regel.

## Beperkingen

- Ongeveer vijftien varianten bekeken; de seizoenen zijn eerder gebruikt. Alleen nieuwe weekends zijn onafhankelijk.
- Unibet zit niet in de historische bron.
- De koersbeweging vraagt de slotprijs van eerdere duels; die staat in de seizoensbestanden van Football-Data.

Scripts: `scripts/market/v2/`, te draaien in `/tmp/fd` na `features.py`; eerst `ext.py` en `ext2.py`, dan `exp6.py`, `exp7.py`, `exp8.py` en `exp9.py`.
