# V1 · Besluit en vooraf vastgelegd meetplan

**13 december 2026 · Beide markten blijven in onderzoek.** De bestaande berekening en de historische zoeker blijven actief. De proefweergave blijft standaard uit. De projecteigenaar van Matchday beslist over toelating per markt en over een eventuele productieactivering. Deze versie legt het onderzoeksplan vast. Er loopt nog geen prospectieve registratie.

## Wat de historische vergelijking aantoont

De analyse omvat 2.676 vergelijkbare duels per markt in 74 actieve weken uit 2024/25 en 2025/26. Van 2.892 duels vielen er 216 buiten de gezamenlijke selectie. De modellen zijn gekozen op 2024/25. Ook 2025/26 is al herhaaldelijk bekeken. De cijfers dienen voor de planning en zijn geen onafhankelijke bevestiging. Zie de [berekening per seizoen](v1/planning.json) en de [resultaten per competitie en kansgroep](m1/report.json.gz).

| Markt en kandidaat             | Referentie | Verschil Brier | 95%-interval            | Verschil log loss |
| ------------------------------ | ---------- | -------------: | ----------------------- | ----------------: |
| Beide scoren · Elo             | Competitie |      −0,000082 | −0,000710 tot +0,000572 |         −0,000151 |
| Beide scoren · Elo             | V1-minimum |      −0,000891 | −0,004226 tot +0,002372 |         −0,001902 |
| Meer dan 2,5 · schoten op doel | Competitie |      −0,002336 | −0,004145 tot −0,000502 |         −0,004731 |
| Meer dan 2,5 · schoten op doel | V1-minimum |      −0,003458 | −0,006624 tot −0,000218 |         −0,007383 |

Een negatief verschil is gunstig voor de kandidaat. Voor beide scoren laten de intervallen ook een verslechtering toe. Bij meer dan 2,5 goals is het resultaat gunstig, maar de kleine groep die de historische drempel haalt laat een ander beeld zien. In 2025/26 scoort de kandidaat daar slechter dan de competitie. Zie [M2](10-selection-engine.md). De historische prijzen missen tijdstippen, dus er is geen bewijs voor uitvoerbare marges of rendement.

## Vastgelegde proef

- **Versie** — [M1](m1/model.json) met SHA-256 van het geserialiseerde artifact `88413f34cbb36b348728c7dca66ac063ea90f60127bc99f3cdd3a128fd5098a3`. Gebruik de kenmerken en berekeningen van commit `47377f2eb4c01bf6fe8596a1c08012480193eb78`. Geen hertraining, herkalibratie of modelkeuze op de meetreeks.
- **Markten** — primair beide ploegen scoren (`btts`, variant `elo`), secundair meer dan 2,5 doelpunten (`over25`, variant `shots`). Uitslag na reguliere speeltijd inclusief blessuretijd. Bij een ontbrekend optioneel blok geldt uitsluitend de eerder geëvalueerde kern voor die markt. Registreer welk kenmerk ontbrak. Bij ontbrekende kerninvoer volgt onthouding.
- **Referenties** — het per competitie voortschrijdende aandeel successen met één fictief succes en één fictieve mislukking, en het minimum van de bestaande gewogen kans en Poisson-kans volgens B2. Registreer alle drie de schattingen op hetzelfde moment en in dezelfde eenheid tussen 0 en 1.
- **Populatie** — alle competitieduels van E0, SP1, I1 en F1, ongeacht odds of 4/5. Houd de Bundesliga apart. De noemer voor dekking bevat ook gemiste voorspellingen en wedstrijden met te weinig historie. Pas voor alle drie de methodes dezelfde basisregel toe van twintig eerdere bekende competitieduels per ploeg. Houd de bij M1 gebruikte historie vanaf 2022/23 aan en verwerk daarna uitsluitend op dat moment beschikbare eerdere speeldagen.
- **Meetperiode** — zeven volledige seizoenen, aftrappen van 1 juli 2027 inclusief tot 1 juli 2034 exclusief in UTC. Sluit de uitslagen op 8 juli 2034 om 00.00 UTC. Geen vervroegd besluit bij gunstige tussenstanden en geen automatische verlenging bij uitval. Als de registratie niet op tijd beschikbaar is, documenteer gemiste momenten. Een gewijzigd ontwerp vereist een aparte vooraf vastgelegde versie.
- **Voorspeltijd** — per gebeurtenis en markt één registratie 24 uur voor de toen bekende aftrap met een tolerantie van 15 minuten aan beide kanten. Gebruik de eerste geldige registratie. Bewaar aftrap, kennistijdstip, bronversies, kenmerken, hashes, ontbreekredenen en kans of onthouding volgens [B1](03-data-model.md). Bewaar oorspronkelijke versies bij correcties. Vul gemiste registraties nooit achteraf aan.
- **Uitval** — markeer een ontbrekende planning of gemist tijdvenster als gemist zodra een gespeelde wedstrijd in het register bekend is. Zonder tijdige registratie blijven alle kansen leeg. Bij een na registratie verschoven aftrap, afgelasting of ontbrekende eindstand op de sluitdatum blijft het oorspronkelijke record bewaard en buiten de score en dekkingsnoemer. Rapporteer deze gevallen apart. Controleer het volledige wedstrijdregister onafhankelijk van de voorspellingen.

## Steekproef en beslissing

Als planningsaanname is vóór de berekening een absolute Brier-verbetering van 0,003 gekozen, circa 1,2% van een score van 0,25. Dit is een keuze voor de gevoeligheid van de proef. Kleinere werkelijke verschillen kunnen onbeslist blijven. De historische verschillen bij beide scoren zijn kleiner dan deze aanname.

De [steekproefberekening](../../scripts/model-v2/validation-size.mjs) groepeert de verschillen per maandag tot en met zondag in UTC. Per actieve week delen we de som van de rond het globale gemiddelde gecentreerde verschillen door het gemiddelde aantal duels per week. Met de steekproefstandaardafwijking s van die waarden is de planning per referentie het naar boven afgeronde kwadraat van (1,960 + 1,282) × s / 0,003. Dit benadert 90% onderscheidingsvermogen per vergelijking bij een tweezijdig 95%-interval, dus minstens 80% voor beide Brier-vergelijkingen samen onder de planningsaannames. Dat geldt niet voor de aanvullende toelatingsvoorwaarden.

| Markt              | Vereiste actieve weken | Vereiste gezamenlijke duels |
| ------------------ | ---------------------: | --------------------------: |
| Beide scoren       |                    232 |                       8.390 |
| Meer dan 2,5 goals |                    233 |                       8.426 |

Per markt geldt de grootste van beide berekende aantallen weken. Het verwachte aantal duels bij 36,16 per week is als tweede ondergrens vastgezet. Historisch waren er 37 actieve weken per seizoen. De schatting veronderstelt onafhankelijke weken en vergelijkbare spreiding en dekking. Veranderende competities, afhankelijkheid tussen weken en uitval kunnen de looptijd ontoereikend maken.

Na afsluiting berekenen we per markt op dezelfde duels met alle drie de kansen het gemiddelde verschil in Brier-score, kandidaat min referentie. Trek 2.000 keer volledige kalenderweken met teruglegging en startwaarde 42. Gebruik de 2,5%- en 97,5%-grenzen. Rapporteer log loss, dekking, aantallen en kalibratie in kansgroepen van tien procentpunten, ook per competitie en ontbrekend kenmerk. Groepen met ontbrekende kenmerken kunnen overlappen.

Alleen bij een volledig gecontroleerd register, voldoende actieve weken én duels, beide bovengrenzen strikt onder nul, geen hogere log loss en geen lagere dekking tegenover elk van beide referenties, en geen kritieke regressie van de [productregels](01-functional-requirements.md) wordt de markt kandidaat voor beoordeling. Alle andere uitkomsten blijven op `hold`. De secundaire markt krijgt een eigen beoordeling. Deze procedure doet geen gezamenlijke claim over beide markten.

## Uitvoering en terugval

Het [rapportprogramma](../../scripts/model-v2/validation-report.mjs) verwerkt een vooraf gecontroleerde export per markt. Het programma controleert de aangeleverde gegevens en voert geen registratie, planning of publicatie uit. Voor de eerste echte voorspelling zijn een tijdgestuurde registratie, onveranderlijke opslag en een onafhankelijk wedstrijdregister nodig. Die zijn in deze fase niet in productie ingericht.

Bij een probleem blijft de bestaande berekening actief. Verwijder `VITE_MODEL_V2_PREVIEW` of zet deze op `false`, bouw opnieuw en herhaal de [U2-controles](11-user-interface.md). Bewaar alle eerdere voorspellingen en registreer de storing. De schakelaar bestuurt alleen het fictieve schermvoorbeeld.
