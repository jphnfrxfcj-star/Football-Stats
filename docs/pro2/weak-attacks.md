# Genoa–Udinese en de kans op Over 1,5

**Geen automatische aftrek of uitsluiting uit combi’s.** Het doelpuntenprofiel laat over vijf competities geen systematische overschatting zien. De Italiaanse uitkomst verdient opvolging. Het xG-profiel is nog onvoldoende onderzocht.

## Het voorbeeld

Vóór 20 december 2026 gaf Pro 74,12% kans op minstens twee goals. Dat laat 25,88% kans op nul of één goal. Genoa–Udinese zelf telt niet mee in de toets.

| Laatste tien competitieduels | Goals voor | Goals tegen | Over 1,5 | xG voor per duel | xG tegen per duel |
| ---------------------------- | ---------: | ----------: | -------: | ---------------: | ----------------: |
| Genoa                        |         12 |          15 |        9 |            1,061 |             1,554 |
| Udinese                      |          8 |          22 |        8 |            1,038 |             2,043 |

De eerdere grens van tien goals voor zou Genoa uitsluiten. De nieuwe grenzen zijn op dit voorbeeld afgestemd. Deze analyse is daarom verkennend. De oorspronkelijke M3-vergelijking gebruikte bovendien de gewogen kans voor de selectie. Hier doen we dat met de vaste Pro-kans.

## Drie volledige seizoenen

Van 4.938 duels in 2023/24 tot en met 2025/26 zijn de onderstaande groepen geselecteerd. Het hoofdprofiel vereist per ploeg hooguit twaalf goals voor en minstens vijftien tegen in de laatste tien competitieduels. De Pro-kans ligt in [70%, 80%). De deelgroepen overlappen.

| Groep                                         | Over 1,5 | Werkelijk | Gemiddelde Pro-kans |
| --------------------------------------------- | -------: | --------: | ------------------: |
| Hoofdprofiel                                  |  119/155 |     76,8% |               76,0% |
| Alleen kansen in [72%, 76%)                   |    39/50 |     78,0% |               74,4% |
| Maximaal tien goals voor per ploeg            |    58/76 |     76,3% |               76,2% |
| Beide ploegen ook minstens acht keer Over 1,5 |    38/50 |     76,0% |               76,9% |
| Alleen Serie A                                |    32/47 |     68,1% |               75,3% |

Voor 154 van de 155 duels vonden we andere wedstrijden buiten het profiel in dezelfde competitie, hetzelfde seizoen en dezelfde kansband met maximaal twee procentpunt verschil in Pro-kans. Elk profielduel krijgt hetzelfde gewicht. Zijn vergelijkingsduels delen dat gewicht. Het verschil tussen werkelijk en voorspeld lag voor het profiel 0,5 procentpunt hoger dan voor de vergelijkingsduels. Het indicatieve 95%-interval loopt van −6,2 tot +7,2 procentpunt.

**Serie A.** Voor de 47 Italiaanse duels waren er 32 overs tegen 35,4 verwacht. De verdeling per seizoen was 9/14, 12/16 en 11/17. De vergelijkingsduels haalden 71,6% bij een verwachting van 75,3%. Na correctie voor die afwijking blijft voor het profiel −3,5 procentpunt over, met een interval van −17,6 tot +10,6. De onzekerheid is te groot voor een aparte Italiaanse correctie.

De intervallen gebruiken 2.000 trekkingen van kalenderweken met teruglegging en vaste vergelijkingsgewichten. Hergebruikte wedstrijden blijven samen in hun week. Overlap tussen weken, meerdere deelgroepen en de keuze van grenzen achteraf beperken de bewijskracht.

## Wat de xG-gegevens toelaten

De aparte terugblik op 2026/27 stopt vóór 13 december om de lopende registratie buiten de analyse te houden. Van 572 duels halen er 13 het doelpuntenprofiel, met 10 overs. Slechts 170 duels hebben voor beide ploegen tien voorafgaande duels met volledige xG. Bij maximaal 1,2 xG voor en minstens 1,5 xG tegen per ploeg voldoet één duel over alle kansen en geen enkel duel in [70%, 80%). De xG-hypothese blijft open.

Controleer bij uitbreiding van het archief eerst de algemene kalibratie in de Serie A en daarna de extra afwijking voor dit vaste profiel. Bewaar ook duels waar het model geen schatting geeft voor een aparte dekkingsanalyse.

## Reproductie

Gebruik het [lokale archief en de omgeving](README.md) van Pro 2.0. De replay controleert de bestandshashes en gebruikt alleen eerdere speeldagen. M3 vereist twintig eerdere competitieduels per ploeg. De uitkomsten zijn reconstructies zonder historische publicatietijden. De 3.877 overlappende voorspellingen vanaf 2024/25 zijn tot negen decimalen gecontroleerd tegen de eerdere replay.

```sh
node scripts/pro2/weak-attacks.mjs "$ARCHIVE" > /tmp/weakrows.json
python scripts/pro2/test_weak.py
python scripts/pro2/weak_report.py /tmp/weakrows.json > /tmp/weak-results.json
```

[Geaggregeerde resultaten](weak-results.json)
