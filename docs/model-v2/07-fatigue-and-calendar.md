# K1 en K2 · Wedstrijdbelasting

## K1 · Bronproef

Inventariseer per seizoen en competitie de beschikbare nationale beker, ligabeker, supercup, Champions League, Europa League en Conference League. Vergelijk met officiële schema’s voor een controleweek per toernooi. Noteer bron, toegestane toepassing, tijdzone, historische versies, bereik, kosten en ontbrekende duels in `docs/model-v2/calendar-coverage.md`. Geen betaalde afhankelijkheid aannemen.

Maak een offline adapter in `scripts/model-v2/calendar/` volgens B1. Test thuis/uit, twee ontmoetingen, aliases, uitstel, afgelasting, verlenging en zomertijd met kleine synthetische voorbeelden. Geen automatische koppeling bij onzekere clubnaam. Lever per ploeg en venster een expliciete volledigheidsstatus.

## K2 · Kenmerken

Maak `src/analysis/v2/load.ts` en bijbehorende tests. Houd gespeelde wedstrijden gescheiden van geplande tussenwedstrijden. Bereken voor beide ploegen:

- Uren tussen de vorige bekende gespeelde aftrap en de doelaftrap. Dit is een benadering van hersteltijd. Bij bekende eindtijd ook echte rusturen afzonderlijk berekenen.
- Aantal gespeelde duels in de 7, 14 en 28 dagen vóór asOf, interval [begin, asOf). Markeer Europese uitwedstrijd binnen 96 uur, bekende verlenging en opeenvolgende uitduels.
- Verschil thuis min uit per kenmerk. Registreer een geplande Europese wedstrijd binnen 96 uur ná de doelaftrap alleen als het programma toen al bekend was. Zonder historisch programmasnapshot vervalt die variant.
- Bij een nog te spelen tussenduel blijft de uiteindelijke rust onbekend. Onvolledige kalender of ontbrekend uur geeft null voor afhankelijke waarden. Geen vermoeidheidsaftrek op voorhand.

Test donderdag 20.00 UTC tot zondag 14.00 UTC (66 uur) tegenover 168 uur (verschil −102). Controleer exact 7 dagen, onbekende dekking en een verschoven aftrap. Vergelijk rust alleen, daarna Europese context op dezelfde populatie. Reisafstand en spelersminuten wachten op betrouwbare dekking.

## K2 · Historische proef van 13 december 2026

**Advies voor M1** — behoud Elo als referentie voor beide ploegen scoren. Het aftrapinterval geeft een kleine, onzekere verbetering in de vier referentiecompetities. De extra Europese indicator verslechtert daar de voorspellingen in beide seizoenen. Deze proef meet voorspelkracht op wedstrijdniveau. Ze kan geen uitspraak doen over de vermoeidheid van individuele spelers.

De [berekening](../../src/analysis/v2/load.ts) en [grensgevallen](../../tests/model-v2/load.test.ts) scheiden de tijd tussen aftrappen van rust na het eindsignaal. Voor de [vergelijking](../../scripts/model-v2/load-comparison.mjs) ontbreken betrouwbare eindtijden. We gebruiken per ploeg de uren sinds de vorige aftrap, daarna ook per ploeg een Europese uitwedstrijd in de vorige 96 uur. De correcties op de vaste E1-voorspelling zijn getraind op dezelfde 1.183 wedstrijden uit 2023/24 met de methode van F1. Duitsland blijft apart. Alle drie modellen gebruiken binnen elke rij dezelfde wedstrijden.

### Brier-score per competitie

Lager is beter. De kolom Europa telt duels waarin minstens één ploeg de indicator heeft. De vier referentiecompetities zijn Engeland, Spanje, Italië en Frankrijk.

| Seizoen | Competitie     | Gebruikt / beschikbaar | Europa |      Elo | + interval | + interval en Europa |
| ------- | -------------- | ---------------------: | -----: | -------: | ---------: | -------------------: |
| 2024/25 | Vier samen     |            1299 / 1329 |    141 | 0,247430 |   0,247325 |             0,247826 |
| 2024/25 | Premier League |              351 / 360 |     40 | 0,244613 |   0,243805 |             0,242889 |
| 2024/25 | La Liga        |              351 / 360 |     32 | 0,249766 |   0,251291 |             0,253255 |
| 2024/25 | Serie A        |              319 / 323 |     40 | 0,248948 |   0,248692 |             0,249649 |
| 2024/25 | Ligue 1        |              278 / 286 |     29 | 0,246295 |   0,245191 |             0,245116 |
| 2024/25 | Bundesliga     |              267 / 267 |     36 | 0,243920 |   0,243383 |             0,243437 |
| 2025/26 | Vier samen     |            1243 / 1347 |    119 | 0,247710 |   0,247385 |             0,249582 |
| 2025/26 | Premier League |              334 / 360 |     42 | 0,242730 |   0,240965 |             0,243774 |
| 2025/26 | La Liga        |              317 / 341 |     28 | 0,247205 |   0,247564 |             0,249432 |
| 2025/26 | Serie A        |              336 / 360 |     26 | 0,250119 |   0,249809 |             0,251665 |
| 2025/26 | Ligue 1        |              256 / 286 |     23 | 0,251670 |   0,252360 |             0,254610 |
| 2025/26 | Bundesliga     |              271 / 286 |     29 | 0,234681 |   0,236061 |             0,237113 |

Voor de vier samen in 2025/26 is het 95%-interval voor het verschil in Brier-score van interval tegenover Elo [−0,001238, +0,000536]. Voor de toevoeging van Europa tegenover alleen interval is dat [+0,000820, +0,003685]. We trekken 2.000 gepaarde steekproeven van volledige kalenderweken met startwaarde 42. De log loss volgt dezelfde richting (0,68855 → 0,68790 → 0,69243). Per competitie zijn er weinig Europese uitduels.

### Reconstructie en beperkingen

- Combineer de B2-competitiebestanden met de 90 [K1-archieven](calendar-coverage.md). De [125 clubkoppelingen](../../scripts/model-v2/calendar/club-ids.json) zijn gecontroleerd op naam, thuis- of uitrol en gelijke aftraptijden na omzetting van Britse tijd naar UTC.
- Alleen voor deze verkennende reconstructie nemen we dekking binnen de geselecteerde bronnen aan. Beide clubs moeten in de voorafgaande 28 dagen een duel hebben. We sluiten vensters uit bij een onafgewerkt duel, een eerder duel op dezelfde UTC-dag of een UEFA-duel op een datum met een K1-tijdsconflict. Ontbrekende rondes en wedstrijden buiten de bronnen, waaronder lagere divisies, blijven mogelijk.
- Bij ontbrekende locatiegegevens gebruiken we de officiële uitrol. Gemelde neutrale duels, als finale aangeduide duels en supercups tellen niet als uitduel. Dit benadert de uitrol en meet geen reisafstand.
- De archieven zijn achteraf geregistreerd op 13 december 2026 om 12.43 UTC. De proef veronderstelt dat uitslagen van eerdere speeldagen beschikbaar waren bij de doelaftrap. Historische publicatietijden en programmawijzigingen zijn onvoldoende bekend voor een productieproef. Toekomstige Europese duels blijven buiten de vergelijking.

### Herhalen

Gebruik de mappen uit B2 en K1 en het werkelijke registratiemoment van de download. De evaluator controleert de SHA-256-waarden tegen de lokale inventaris en geeft ze terug naast de scores.

```sh
node scripts/model-v2/calendar/inventory.mjs "$ARCHIVE" "$OBSERVED_AT" > "$ARCHIVE/inventory.json"
node scripts/model-v2/evaluate-elo.mjs "$B2" --load "$ARCHIVE" > k2.json
```
