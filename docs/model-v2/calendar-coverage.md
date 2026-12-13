# K1 · Beschikbaarheid bekerkalenders

Op 13 december 2026 zijn 90 ESPN-jaarbestanden offline verwerkt. Van 5.676 unieke wedstrijden zijn 5.674 als afgelopen gemarkeerd. Dit zijn archiefstanden. Een historische versie van de oorspronkelijke planning ontbreekt. Gebruik voor bekendheid het echte registratiemoment van het archief. Een latere download mag een vroegere voorspelling niet aanvullen met voorkennis.

## Bron en herhaling

Gebruik voor elk onderstaande ESPN-label en elk kalenderjaar 2022–2026 het [scoreboard](https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard?dates=2024&limit=500) met de betreffende slug en dates=YYYY&limit=500. Bewaar per antwoord SLUG-YYYY.json. De gebruikelijke standaardlimiet van 100 kapt sommige jaren af. De import weigert bestanden die de limiet van 500 bereiken.

```sh
node scripts/model-v2/calendar/inventory.mjs "$ARCHIVE" "$OBSERVED_AT" > inventory.json
```

OBSERVED_AT is het UTC-moment waarop de volledige set beschikbaar was, met milliseconden. Het rapport bevat SHA-256 per bestand. Tijdstippen worden vanuit de bronoffset naar UTC omgezet. Indeling naar juli–juni, met het ESPN-seizoen voor voorrondes vanaf juni. Een ontbrekend tijdstip blijft onbekend. Strafschoppen alleen bewijzen geen verlenging. De thuisrol zegt bij een neutrale locatie niets over reisbelasting.

De geraadpleegde websitefeeds en officiële controlepagina's waren zonder sleutel of betaling leesbaar. De proef betreft interne analyse van beschikbaarheid. Een licentie voor structureel commercieel hergebruik of herpublicatie van de feeds is niet vastgesteld. De repository bevat alleen de adapter en de afgeleide tellingen.

## Aantallen per seizoen

| ESPN                  | 22/23 | 23/24 | 24/25 | 25/26 |
| --------------------- | ----- | ----- | ----- | ----- |
| uefa.champions        | 125   | 125   | 189   | 189   |
| uefa.champions_qual   | 89    | 89    | 90    | 92    |
| uefa.europa           | 141   | 141   | 189   | 189   |
| uefa.europa_qual      | 34    | 34    | 80    | 82    |
| uefa.europa.conf      | 141   | 141   | 153   | 153   |
| uefa.europa.conf_qual | 274   | 276   | 256   | 256   |
| uefa.super_cup        | 1     | 1     | 1     | 1     |
| eng.fa                | 144   | 149   | 123   | 123   |
| eng.league_cup        | 93    | 93    | 93    | 93    |
| eng.charity           | 1     | 1     | 1     | 1     |
| esp.copa_del_rey      | 126   | 126   | 126   | 137   |
| esp.super_cup         | 3     | 3     | 3     | 3     |
| ita.coppa_italia      | 45    | 45    | 45    | 45    |
| ita.super_cup         | 1     | 3     | 3     | 3     |
| fra.coupe_de_france   | 63    | 63    | 63    | 63    |
| fra.super_cup         | 1     | 1     | 1     | 1     |
| ger.dfb_pokal         | 63    | 63    | 63    | 63    |
| ger.super_cup         | 1     | 1     | 1     | 1     |

Alleen Engeland heeft in deze vijf landen gedurende deze periode een afzonderlijke nationale ligabeker voor de hoogste divisie. De Franse bekerfeed bevat per seizoen 63 duels vanaf de laatste 64. Eerdere rondes vallen buiten die dekking. Cesena–Padova en Avellino–Juve Stabia van 4 augustus 2024 zijn bij ESPN nog gepland (712591 en 712588). Behandel de betreffende vensters als onvolledig.

## Controle met officiële archieven

Vergelijk bij [UEFA](https://match.uefa.com/v5/matches?competitionId=1&seasonYear=2025&limit=500&offset=0) per eindjaar 2023–2026 de aantallen per UTC-minuut, inclusief kwalificatie. De aantallen per editie komen overeen voor Champions League (1), Europa League (14) en Conference League (2019). Dit toetst de tijdstippen, de ploegkoppeling vraagt een eigen controle. In de finaleweken van 19, 26 en 26 mei 2025 komen respectievelijk Tottenham–Manchester United (21 mei), Paris–Inter (31 mei) en Betis–Chelsea (28 mei) overeen. De [Super Cup](https://www.uefa.com/uefasupercup/history/2024/) gebruikt het kalenderjaar (9), met Real Madrid–Atalanta op 14 augustus 2024.

Vijf tijdvakken verschillen. Controleer geplande en werkelijke aftrap voor gebruik in rusturen.

| UEFA UTC         | ESPN UTC         |
| ---------------- | ---------------- |
| 2022-09-08 16:45 | 17:40            |
| 2022-10-04 16:45 | 17:00            |
| 2023-09-21 16:45 | 16:55            |
| 2025-10-23 16:45 | 24 oktober 14:00 |
| 2026-01-22 20:00 | 20:50            |

De nationale steekproef vergelijkt één wedstrijd per toernooi in de genoemde week met officiële club- of bondspagina’s. De deelnemers en speeldag komen overeen. Voor de twee supercups met halve finales is één halve finale gekozen. Volledigheid van alle rondes en exacte minuten blijft open.

- [17 mei 2025 · Crystal Palace–Manchester City](https://www.mancity.com/matchday/fixtures/mens/2024/fa-cup/c-palace-v-man-city-17-may-2025)
- [16 maart 2025 · Liverpool–Newcastle](https://efl.com/news/2025/march/16/live--carabao-cup-final-liverpool-fc-v-newcastle-united/)
- [10 augustus 2024 · Manchester City–Manchester United](https://www.mancity.com/matchday/fixtures/mens/2024/community-shield/man-united-v-man-city-10-aug-2024)
- [26 april 2025 · Barcelona–Real Madrid](https://www.realmadrid.com/en-US/football/games/copa-del-rey/barcelona-real-madrid/26-04-2025)
- [9 januari 2025 · Real Madrid–Mallorca](https://www.realmadrid.com/en-US/football/games/supercopa/real-madrid-mallorca/09-01-2025)
- [14 mei 2025 · Milan–Bologna](https://www.acmilan.com/en/news/articles/coppa-italia/2025-05-14/defeat-in-the-final)
- [3 januari 2025 · Juventus–Milan](https://www.acmilan.com/en/news/articles/supercoppa-italiana/2025-01-03/rossoneri-into-supercoppa-final)
- [24 mei 2025 · PSG–Reims](https://www.psg.fr/archive/fr/2025/5/diaporama-paris-saint-germain-stade-de-reims-coupe-de-france-2024-2025/)
- [5 januari 2025 · PSG–Monaco](https://www.psg.fr/archive/fr/2025/1/diapo-le-trophee-et-la-joie-des-parisiens-en-images-psg-trophee-des-champions-monaco-doha-qatar-tour-2025/)
- [24 mei 2025 · Bielefeld–Stuttgart](https://www.dfb.de/news/42-gegen-bielefeld-stuttgart-feiert-vierten-pokalsieg/)
- [17 augustus 2024 · Leverkusen–Stuttgart](https://www.dfb.de/news/detail/bayer-gewinnt-supercup-im-elfmeterschiessen-263706/)

## Overdracht aan K2

Gebruik importScoreboard met een revisienummer per snapshot. calendarWindow verwacht expliciet gecontroleerde koppelingen van espn:teamnummer naar club-ID. Gebruik uitsluitend geverifieerde vensters met sleutel JSON.stringify([teamId, competitionId, from, asOf]). Zonder koppeling blijft de dekking unknown, zonder volledige kalendercontrole partial. Controleer ook de binnenlandse competitiewedstrijden apart. Historische invoer voor een retrospectieve reconstructie vraagt een apart protocol voor bronvertraging. Koppel geen nulbelasting aan ontbrekende observaties.
