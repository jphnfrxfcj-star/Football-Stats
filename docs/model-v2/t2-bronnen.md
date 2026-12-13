# Taak 2 · Bronnen en beslispunten voor het meetplan

Stand op 13 december 2026. Dit is voorbereidend werk voor de projecteigenaar. Het meetplan zelf ([decision.md](decision.md)) is niet gewijzigd. Dit document is geen juridisch advies. Controleer gebruiksvoorwaarden zelf of laat ze nakijken voordat een registratie van zeven jaar start.

## Samenvatting

Het meetplan steunt op vier externe bronnen. Twee daarvan zijn een risico voor een meting van zeven jaar:

1. **Football-Data.co.uk** beperkt het gratis gebruik tot privépersonen en onderzoek, met hooguit twee automatische downloads per week. Matchday haalt dezelfde bestanden nu per uur of per zes uur op.
2. **Unibet België via de openbare Kambi-feed** is geen gelicentieerde databron. Kambi levert zijn officiële feed alleen zakelijk aan operators. Voor zeven jaar prijzen opslaan is er geen afspraak.

Zonder oplossing voor punt 1 kan de meting alleen gebruikmaken van uitslagen en schoten uit een andere bron. Punt 2 blokkeert alleen de prijsanalyse. Het meetplan zegt al dat ontbrekende prijzen alleen die analyse blokkeren.

## Bronnen per gegevenssoort

| Gegevens                          | Huidige bron                       | Voorwaarden (samengevat)                                                                            | Kosten                              | Huidig ophaalritme           | Risico voor de meting                                        |
| --------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------- | ------------------------------------------------------------ |
| Programma (seizoen)               | OpenFootball `football.json`       | Publiek domein (CC0), vrij te gebruiken. Vrijwilligersproject zonder updategarantie.                | Gratis                              | Elke 6 uur                   | Middel: aftrappen vaak onbekend of plaatshouder (zie taak 5) |
| Programma (komende speeldag)      | Football-Data.co.uk `fixtures.csv` | Bedoeld voor privégebruik en onderzoek; max. twee automatische downloads per week; niet commercieel | Gratis                              | Elk uur                      | **Hoog**: ritme en gebruik vallen buiten de fair-use-tekst   |
| Uitslagen en schoten              | Football-Data.co.uk seizoens-CSV   | Idem                                                                                                | Gratis                              | Elke 6 uur (huidig seizoen)  | **Hoog**: schoten op doel zijn een kernkenmerk van `over25`  |
| Uitslagen (aanvulling)            | ESPN scoreboard                    | Geen openbare API-voorwaarden; ongedocumenteerd endpoint                                            | Gratis                              | Elke 5 min bij recente duels | Middel: kan zonder aankondiging wijzigen                     |
| Programma en uitslagen (terugval) | football-data.org                  | Gratis niveau: 12 competities, 10 aanvragen per minuut, vertraagde uitslagen; geen odds of schoten  | Gratis; betaald vanaf ca. €12/maand | Alleen bij uitval            | Laag; kandidaat voor betrouwbare aftraptijden                |
| Prijzen                           | Unibet België (Kambi-feed)         | Geen licentie; officiële Kambi-feed is B2B voor operators                                           | Gratis                              | Elke 5 min                   | **Hoog** voor de prijsanalyse; niet voor de Brier-meting     |

## Beslispunten voor de eigenaar

1. **Meetplan goedkeuren of aanpassen.** Zeven seizoenen (1 juli 2027 tot 1 juli 2034), een minimale Brier-verbetering van 0,003, Engeland, Spanje, Italië en Frankrijk samen en Duitsland apart. De historische verschillen voor _beide ploegen scoren_ zijn kleiner dan 0,003. Die markt blijft dus waarschijnlijk onbeslist, ook na zeven jaar. Overweeg _meer dan 2,5 goals_ als enige formele markt, of aanvaard dit vooraf.
2. **Football-Data.co.uk.** Kies één van de volgende:
   - Toestemming vragen via het contactadres van de site, met uitleg over Matchday en het gevraagde ophaalritme.
   - Het ophaalritme terugbrengen tot twee keer per week en dat vastleggen. Dan zijn uitslagen pas na enkele dagen bekend; dat past bij de sluitdatum van de meting, maar niet bij de live app.
   - Overstappen op een betaalde bron met schoten op doel. Football-Data.co.uk verwijst zelf naar een betaalde API-partner. Dit verandert de invoer van M1 en vraagt een nieuwe versie van het meetplan.
3. **Prijzen.** Accepteren dat de prijsanalyse alleen informatief is, of een gelicentieerde oddsbron kiezen. Bewaar in elk geval niet langer dan nodig en publiceer geen ruwe prijsreeksen.
4. **Aftraptijden.** Football-data.org gebruiken om onbekende aftrappen aan te vullen (zie [taak 5](t5-odds-diagnose.md)). Dat is nodig voor de registratie 24 uur vooraf.
5. **Verantwoordelijke voor bronstoringen.** Wie krijgt de melding als een bron wegvalt, en binnen welke termijn moet die reageren?

## Bewaartermijnen (voorstel)

- Voorspellingen, kenmerken, hashes en uitslagen: tot minstens één jaar na de sluitdatum (8 juli 2035), want dan is het rapport controleerbaar.
- Ruwe bronbestanden: alleen de hash en de bron-URL met ophaaltijd. Het bestand zelf alleen bewaren als de voorwaarden dat toestaan.
- Prijzen: alleen de velden uit taak 5, met het echte waarnemingstijdstip.

## Wat nog niet is nagegaan

- De volledige gebruiksvoorwaarden van Unibet België en ESPN.
- Of de Netlify- en Supabase-abonnementen zeven jaar opslag en geplande functies dekken. Dat hoort bij taak 3.
- Toestemming van Football-Data.co.uk. Dat vraagt contact door de eigenaar.

## Bronnen

- OpenFootball `football.json`: README en licentie op GitHub
- Football-Data.co.uk: pagina's _data_, _contact_ (fair data usage policy) en _matches_
- football-data.org: algemene voorwaarden en prijzenoverzicht
- Kambi: productinformatie over Odds Feed+
