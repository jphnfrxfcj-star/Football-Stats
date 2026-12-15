# G0 · Kan Matchday de Champions League erbij nemen?

**Advies op 15 december 2026.** Bereid een afzonderlijke kalenderproef voor. Stel het toevoegen van Europese odds en voorspellingen uit. De huidige vijf competities missen bij het eerste testbezoek vier van de vijf snelheidsdoelen. De ruimte binnen beide abonnementen is nog onbevestigd. G0 omvat onderzoek en ontwerp. Er zijn geen wijzigingen aan de applicatie, database of planning.

De [nulmeting](nulmeting.md) beschrijft de gebruikerservaring. De [capaciteitsraming](capaciteit.md) rekent de bronaanvragen en opslag door. Het [ontwerp](architectuur.md) beschrijft de gegevenskoppelingen, foutafhandeling en vrijgaveproef voor 5, 6, 15 en 20 competities.

## Productieverbruik

Netlify Observability, project `matchday-be`, van 14 december 18.40 tot 15 december 18.40 UTC. De liveversie bij de nulmeting was `bb85943`. Het etmaal bevat ook eerdere builds en testverkeer. De cijfers zijn geen maandprognose.

- Netlify bevestigt het Pro-team. De functieoverzichten tellen 239 API-uitvoeringen en 768 uitvoeringen voor planning en achtergrondwerk, samen 1.007. Dat is 286 + 286 voor voorbereiding, 95 + 95 voor modelregistratie en 4 + 2 voor nachtelijke updates. De meting omvat alle deploys van het project. De 774 geplande en verwachte achtergrondstarts per dag in de raming veronderstellen volledige uitvoering.
- Van 286 achtergrondaanvragen voor programmavoorbereiding bevatten er 49 de logmelding `Unibet served last good copy` en 11 de melding `Unibet request failed`. Deze groepen kunnen overlappen. Het zijn aantallen aanvragen met ten minste één melding. Een HTTP 202 bevestigt alleen ontvangst. Een reservekopie kan ook bij een bezette cachelock worden gebruikt. Onderzoek daarom bronfouten en lockwachttijd apart.
- De ronde van 15 december 18.30 UTC rapporteerde 39 wedstrijden, 4 lijsten, 39 detailsets, 333 quotes en 4 voorbereide speeldagen. De ronde van 18.35 UTC gebruikte reservekopieën. Eén geslaagde ronde zegt weinig over de volgende.
- Het beschikbare overzicht toont geen resterend teamtegoed of gefactureerde achtergrondrekentijd. De gekoppelde Supabase-projectlijst bevat geen overeenkomst met de productie-URL van Matchday. De opslag, uitgaand verkeer en het Supabase-abonnement konden daarom niet worden gecontroleerd. De query in de capaciteitsraming is alleen bedoeld voor de juiste productiedatabase.

### Wachttijd per API-route

Netlify Observability, functies en URL-overzicht, filter `FunctionName = api`, zelfde etmaal. Alleen de onderstaande productie-URL’s, gegroepeerd zonder queryparameters. Tijden in seconden, van netwerkverzoek tot antwoord. De p90 is de grens waarbinnen circa 90% van de verzoeken viel. De browserweergave wordt apart gemeten.

| Route                   | Verzoeken | Mediaan |  p90 |
| ----------------------- | --------: | ------: | ---: |
| /api/program            |        72 |    0,85 | 2,84 |
| /api/fixtures           |        28 |    0,59 | 1,56 |
| /api/odds-board         |        88 |    1,41 | 8,26 |
| /api/spotlight          |        28 |    0,89 | 6,21 |
| /api/model-v2/estimates |        53 |    2,41 | 8,42 |

## Aanbevolen volgorde

1. **Controleer de trage aanvragen en het budget.** Meet gedurende een week inclusief piekdag de cachedekking, de ouderdom van prijzen, fouten en wachttijden per bron. Vergelijk werkelijke databasegroei, dataverkeer en teamverbruik met de abonnementsruimte. Bewaak ook de groei van de synchronisatielog.
2. **Beperk G1 tot programma en uitslagen.** Valideer de kalenderbron, publicatierechten en clubkoppelingen. Bij vier speeldagen per maand en één antwoord per controle vraagt het voorgestelde schema 222 extra bronaanvragen per 30 dagen. De precieze kosten hangen af van de bron en de uitvoeringstijd. Test terugval en uitschakelen zonder effect op de vijf nationale competities.
3. **Beslis daarna over G2 en verdere groei.** Test de prijsdekking apart. In het drukke scenario met 47 nationale en 18 Europese duels blijven door de limiet van 60 vijf detailsets buiten de voorbereiding. Verhoog die limiet pas na de capaciteitstest. Voor internationale voorspellingen is bovendien een aparte modelvalidatie nodig.
