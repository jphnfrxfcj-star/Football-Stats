# G0 · Laadtijden op productie

Op 15 december 2026 om 18.41 UTC, voor de uitbreiding, overschreed de eerste bezoeker in deze proef vier van de vijf oorspronkelijke tijdsdoelen. Zelfs bij de tweede bezoeker kwamen de 1X2-prijzen pas na 2,22 seconden in beeld. De competitiefilter werkte in beide gevallen vlot.

| Actie op matchday-be.netlify.app                         | 390 px, eerste bezoek | 1360 px, tweede bezoek | Streefwaarde |
| -------------------------------------------------------- | --------------------: | ---------------------: | -----------: |
| Open Wedstrijden op 15 december, lege dag                |               4,778 s |                1,667 s |        < 2 s |
| Kies 19 december, 17 wedstrijden                         |               1,311 s |                0,729 s |        < 1 s |
| Vanaf dezelfde keuze tot 1X2-prijzen                     |               4,082 s |                2,220 s | apart volgen |
| Filter op La Liga, 4 wedstrijden                         |               0,030 s |                0,085 s |      < 0,3 s |
| Herstel alle competities en open Odds & kansen, 17 rijen |               3,891 s |                0,746 s |        < 1 s |
| Open Matchanalyse, lijst met modelkansen                 |               0,691 s |                0,683 s | apart volgen |
| Open eerste duel, Elversberg tegen Hamburg               |               5,030 s |                0,704 s |      < 1,5 s |

## Methode en beperkingen

- Productie op basis van `bb85943`. Eén opeenvolgende reeks per formaat in Chromium 156 op de cloudmachine, telkens in een nieuwe browsercontext, hoogte 844 px, tijdzone Brussel, Nederlands, standaardmodel. Geen kunstmatige vertraging of fysieke telefoons.
- Volg bovenstaande volgorde. Gebruik de lokale browsermetingen `matchday:program`, `program-odds`, `odds-board`, `picker` en `picker-board` (steeds met voorvoegsel `matchday:`). Het eerste programma start bij documentnavigatie. De volgende metingen starten bij de scherm- of datumkeuze. Na de eerste zichtbare prijs zijn 51 prijsvakken geteld. De twee waarden vanaf de datumkeuze overlappen.
- Voor het filter en het detail is gemeten vanaf de wijziging of klik tot twee animatieframes na de DOM-wijziging. Tel echte `button.fixture-row`-elementen en wacht op `.match-hero:not([aria-hidden])`. Laadanimaties tellen niet mee. De detailmeting eindigt bij de wedstrijdkop, vóór eventueel later geladen verrijkingen.
- Netlify stuurde de eerste API-aanvragen door naar de server. Bij de tweede reeks bediende de CDN-cache de aanvragen. De wedstrijdkiezer kon in beide reeksen het zojuist opgehaalde oddsoverzicht hergebruiken. De verschillen zijn geen bewijs van een toesteleffect. Twee reeksen leveren geen percentielen of capaciteitstest op.

## Voor uitbreiding

Bij het eerste bezoek had het programma een geldige wedstrijdlijst. Toch volgde een aparte prijsaanvraag van 2,05 s servertijd. De server meldde bij Spotlight 18 cachemissers en bij Odds & kansen 16. Dit zijn afzonderlijke tellers die overlappend werk kunnen omvatten. Bij het detail bedroeg de servertijd 4,45 s. Onderzoek eerst de dekking en vervaltijden van de voorbereide odds en de wachttijd bij gelijktijdige lezingen. Behoud de bestaande geldigheidsregels.

Herhaal de reeks met afwisselende volgorde van schermformaten en registreer CDN-status per aanvraag. Vergelijk een gewone zaterdag en een Europese speeldag afzonderlijk, ook bij rechtstreeks openen van Matchanalyse. Toets de doelen over meerdere rondes en vergelijk het aantal bronaanvragen met en zonder Europese wedstrijden voordat de uitbreiding breed wordt aangezet.
