# G0 · Van vijf nationale competities naar een gemengde kalender

Ontwerp op basis van `bb85943`, 15 december 2026. Het voorstel laat de huidige app, caches en modelregistraties ongemoeid. De eerste proef is de Champions League (CL) zonder kwalificatieronden. De schaaldoelstelling van 15–20 competities vereist nog een belastingtest.

## 1. Houd het programma gescheiden van voorspellingen

**Bevinding.** [Het kalenderonderzoek](../model-v2/calendar-coverage.md) telt voor 2025/26 189 CL-duels en 92 afzonderlijke kwalificatieduels. De repo bevat een importadapter en afgeleide tellingen. De liveplanning, correcties, dekking en rechten voor publicatie moeten per bron worden vastgesteld. [De divisiekoppeling](../../src/domain/competitions.ts) valt bij onbekende competities terug op de Premier League. [De modelregistratie](../../server/model-v2/shadow.ts) gebruikt dezelfde koppeling. [M1](../../server/model-v2/features.ts) vereist twintig eerdere competitieduels per team en rekent per nationale competitie.

**G1, middelgrote inspanning.** Maak een register met per competitie een stabiele sleutel, seizoen, bron-ID’s, tijdzone en afzonderlijke schakelaars voor programma, uitslagen, prijzen en modellen. Toon CL eerst als afzonderlijk kalenderblok bij Wedstrijden, met uitslag en bronstatus in NL en EN. Gebruik een eigen kalenderantwoord zodat de bestaande fixturecache van Matchanalyse geen CL-rijen overneemt. Alleen expliciet ondersteunde divisies mogen door naar Unibet, Model 2.0, Spotlight en de combizoeker.

Bewaar per duel het vaste bron-ID, de competitie, het seizoen, de fase, heen- of terugwedstrijd, beide club-ID’s, de UTC-aftrap of onbekende tijd, de status, de bron en het waarnemingstijdstip. Behoud de identiteit bij uitstel. Leg stand na 90 minuten, verlenging en strafschoppen afzonderlijk vast. Koppel clubs via gecontroleerde externe ID’s. Houd twijfelgevallen buiten analyses.

**Vrijgaveproef.** Test twee identieke affiches in verschillende fasen, uitstel over een datumgrens, onbekende clubs en een strafschoppenreeks. Vereis nul dubbele wedstrijden, nul CL-rijen in nationale statistieken of proefregistraties en dezelfde vijf nationale resultaten bij in- en uitschakelen van de proef. Valideer een internationaal model apart op latere seizoenen voordat G4/G5 voorspellingen toestaan.

## 2. Laat kalenderwerk meegroeien met de speeldagen

**Bevinding.** [MultiLeagueProvider](../../server/providers/multi-league.ts) vraagt de providers van alle divisies parallel aan. Een uitbreiding van vijf naar twintig langs die route verviervoudigt het aantal deelopdrachten. Het aantal externe downloads hangt af van cachegebruik. Een trage of falende bron kan de volledige groep ophouden.

**G1, middelgrote inspanning.** Laat de [bestaande taak](../../server/program-prewarm.ts) uit de planning bepalen welke bronnen aan vernieuwing toe zijn. Gebruik een afzonderlijke lock per competitie en seizoen en begrens de gelijktijdige bronlezingen. Verwerk correcties in zowel de oude als de nieuwe datum. Publiceer complete versies per competitie en een gebundeld overzicht per Brusselse kalenderdag met de actieve competities, versienummers en dekkingsstatus. Laat de browser één samengesteld kalenderantwoord lezen, onafhankelijk van het aantal competities. Toon de nationale rijen zodra beschikbaar. Hergebruik het dagantwoord voor lokale filters.

Markeer een dag alleen als leeg bij bevestigde dekking. Laat een mislukte bron de laatste complete versie met tijdstip en waarschuwing behouden. Toon zonder eerdere versie een melding over ontbrekende dekking. Isoleer fouten en reserveer tijd voor de bestaande vijf competities. Schakel bij terugval alleen de betrokken competitie uit en vernieuw haar datumindex.

**Kostentoets met infra.** Bij één bronaanvraag per verversing kost een dagelijkse kalendercontrole plus een extra controle elke 30 minuten op speeldagen maximaal 49 aanvragen op een speeldag van 24 uur. Dit is een rekenvoorbeeld voor periodieke uitslagen zonder livebelofte. Paginering, extra bronnen en retries apart begroten. Hergebruik van de bestaande taak vermijdt een extra geplande start, maar kost rekentijd en databaseverkeer. Zie [capaciteit](capaciteit.md).

## 3. Bewaak prijsdekking en responstijd

**G2, middelgrote tot grote inspanning.** [De weektaak](../../server/providers/unibet.ts) bereidt de eerste 60 gekoppelde detailwedstrijden op aftraptijd voor. Bij 47 nationale en 18 Europese duels blijven vijf detailsets buiten de voorbereiding. Ook nationale wedstrijden kunnen daardoor later laden. Begin na controle van bookmaker-ID’s, clubs en aftrap uitsluitend met beschikbare CL-lijstprijzen. Behoud de nationale capaciteit en besluit op basis van gemeten kosten over een apart detailbudget. Toon ontbrekende prijzen expliciet. Houd de bestaande geldigheidsduur en oorspronkelijke waarnemingstijden aan.

**Vrijgaveproef voor verdere groei.** Vergelijk 5, 6, 15 en 20 competities op een lege dag, een nationaal weekend en een gemengde speeldag met achttien Europese duels. Gebruik synthetische gegevens, ook met één trage of uitgevallen bron. Meet per scenario ten minste 30 koude en 30 warme bezoeken op mobiel en desktop. Registreer mediaan en p95 van de zichtbare nationale rijen, Europese rijen en eerste prijzen apart. Meet ook bytes, databaseaanvragen, taakduur en cachemissers. Voorgestelde grens is maximaal 10% regressie op de nationale p95, geen extra externe bronaanvragen vanuit de bezoekersroute voor de kalender en geen overlap van opeenvolgende geplande rondes onder normale belasting. Schaal pas op bij aantoonbare ruimte binnen het werkelijke abonnement.
