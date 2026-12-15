# G0 · Capaciteit bij uitbreiding

Referentie 15 december 2026, `bb85943`. Dit zijn herleidbare scenario’s uit de code. Werkelijk verkeer, facturatie en beschikbare ruimte zijn alleen vast te stellen met de gekoppelde productieprojecten en hun actuele abonnementen.

## 1. Kalender en Netlify

| Taak in [netlify/functions](../../netlify/functions) | Geplande starts per dag | Achtergrondstarts per dag bij volledige uitvoering |
| ---------------------------------------------------- | ----------------------: | -------------------------------------------------: |
| `program-prewarm` om de 5 minuten                    |                     288 |                                                288 |
| `model-v2-shadow` om de 15 minuten                   |                      96 |                                                 96 |
| `nightly-refresh` met Brusselse uurcontrole          |                       4 |                                                  2 |
| Totaal                                               |                     388 |                                                386 |

Bij ingeschakelde taken en succesvolle dispatches geeft dit 774 starts per dag of 23.220 in 30 dagen. Bezoekers, retries en handmatige runs komen daar nog bij. De maandelijkse rekentijd in GB-uren volgt uit de som van starts × gemiddelde seconden × toegewezen GB / 3.600 per functie. Elke extra seconde in alle 8.640 maandelijkse voorbereidingen kost bij 1 GB nog 2,4 GB-uur.

**G1 is haalbaar als proef binnen een vast bronbudget.** Laat de bestaande taak alleen op geplande momenten een aparte Champions League-kalender vullen. Bij één aanvraag per verversing, één per dag en op speeldagen elke 30 minuten extra, zijn dat 30 + 48 × speeldagen per 30 dagen. Bij vier speeldagen is dat 222 bronaanvragen. Dit veronderstelt één compleet antwoord per aanvraag, etmalen van 24 uur en geen retries. Vermenigvuldig bij paginering met het aantal pagina’s. Geen nieuwe functiestarts of bookmakerverzoeken nodig. Controleer dekking, bronvoorwaarden en duur vóór activering. Dit schema levert geen livescores.

## 2. Weekodds en Supabase

[Weektaak](../../server/program-prewarm.ts), [Unibet](../../server/providers/unibet.ts), [cache](../../server/service.ts) en [database](../../server/repositories/supabase.ts). Drukke dag met dezelfde komende zeven dagen gedurende 288 rondes. Iedere actieve competitie heeft één lijst. Alle duels zijn gekoppeld. Elke lijst en geselecteerd detail vereist telkens een geslaagde bronverversing. Geen fouten, retries of gelijktijdige cachevullingen.

| Scenario                                        | Actieve lijsten | Duels | Details voorbereid | Unibet per dag | Supabase-verzoeken per dag |
| ----------------------------------------------- | --------------: | ----: | -----------------: | -------------: | -------------------------: |
| Vijf nationale competities, 47 gekoppelde duels |               5 |    47 |                 47 |         14.976 |                     90.720 |
| Idem en 18 Europese duels                       |               6 |    65 |                 60 |         19.008 |                    114.912 |
| 15 competities × 9 duels                        |              15 |   135 |                 60 |         21.600 |                    130.464 |
| 20 competities × 9 duels                        |              20 |   180 |                 60 |         23.040 |                    139.104 |

Berekening met L lijsten, D = minimum van 60 en aantal duels. Unibet = 288 × (L + D). Supabase = 288 × (6 × (L + D) + 1 + naar boven afgerond D / 40). Per verversing tellen lock, hercontrole, reservekopie, cacheopslag, log en vrijgave. De eerste lezing gebeurt per groep van maximaal 40 sleutels. De tabel omvat uitsluitend de weekprijzen. Vandaag, historische berekeningen, wedstrijdopslag, bezoekers en Model 2.0 vallen erbuiten. Cachehits kunnen het volume verlagen. De worker behandelt prijzen met hoogstens 255 seconden resterende geldigheid al als te vernieuwen.

**Houd de limiet van 60 aan.** Bij 65 wedstrijden vallen de vijf laatste buiten de voorbereiding, ook als dit nationale wedstrijden zijn. Een volle week kan bestaande wedstrijden dus vertragen. Begin Europese prijzen met alleen de competitielijst indien de feed die dekt. Dat kost in dit voorbeeld 288 extra bronaanvragen per dag en verdringt geen nationale details. Meet detaildekking en wachttijd per competitie voordat extra detailplaatsen worden toegekend.

## 3. Opslag en controle

Reken voor vijf seizoenen met 8–16 KiB per wedstrijd als gevoeligheidsanalyse voor wedstrijdgegevens, statistieken en koppelingen. Geen gemeten gemiddelde. Vijf competities met drie keer 380 en twee keer 306 duels per seizoen vereisen dan 68–137 MiB. Bij 189 CL-duels per seizoen zonder kwalificaties (formaat 2025/26) komt daar 7,4–14,8 MiB bij. Voor 15 of 20 competities met gemiddeld 340 duels per seizoen geeft dezelfde formule 199–398 of 266–531 MiB. Berekening in MiB = duels × 5 × KiB / 1.024. Historische formaten verschillen per seizoen. Houd afzonderlijk ruimte voor onder meer teamdata, indexen, broncache, logs, revisies en modelmetingen.

De [eerste migratie](../../supabase/migrations/001_initial.sql) gebruikt unieke cachesleutels. Overschrijven van dezelfde sleutel voegt geen blijvende rij toe. De synchronisatielog groeit wél per verversing. Bij 66 prijsverversingen per ronde gedurende 30 dagen zijn dat 570.240 rijen, circa 87 MiB bij een hypothetische 160 bytes per rij. In de repo staat geen retentie voor die log. Controleer eventuele externe opschoning. Het verlopen van een cache maakt op zichzelf geen opslag vrij.

**Vrijgavevoorwaarde.** Meet minimaal een week inclusief piekdag en vergelijk de groei met de resterende ruimte, dataverkeer, rekentijd en bronlimieten. Meet op het juiste Supabase-project op twee momenten met onderstaande alleen-lezen query. Gebruik daarnaast het verbruiksdashboard voor het gefactureerde volume. Stel pas daarna eventuele bewaartermijnen vast, met uitsluiting van modelregistraties.

```sql
select now() as gemeten_op, relname, n_live_tup as geschatte_rijen,
       pg_total_relation_size(relid) as bytes_inclusief_indexen
from pg_stat_user_tables
where schemaname = 'public'
order by bytes_inclusief_indexen desc;
```
