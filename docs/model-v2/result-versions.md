# Uitslagcorrecties bij Model 2.0

## Uitrol van migratie 003

Deze versie werkt met migraties 002 en 003. Deploy eerst de compatibele versie. Als PostgREST meldt dat de functie ontbreekt (`PGRST202`), gebruikt de server de bestaande unieke sleutel van 002 en schrijft een waarschuwing. Andere fouten blijven zichtbaar. Zolang 002 actief is, kan een uitslag die terugkeert naar een eerdere stand nog ontbreken.

1. Controleer of de compatibele versie op productie draait en alle achtergrondtaken van de vorige versie zijn afgelopen. Controleer de beschikbaarheid van een recente back-up en kies een tijdstip tussen twee uitvoeringen, buiten een registratievenster.
2. Voer de [migratie 003](../../supabase/migrations/003_model_v2_result_versions.sql) in één transactie uit. De bestaande versies blijven intact. Controleer of de functie beschikbaar is via de API voordat de volgende taak begint.
3. Na de migratie gebruikt dezelfde versie automatisch de nieuwe functie. Controleer de eerstvolgende uitvoering in `mv2_runs`, de resultaten na een speeldag en de dekking op `/model-v2`. Als de API nog een verouderd schema gebruikt, vernieuw dan de PostgREST-schemacache en controleer de volgende uitvoering.

Bij fouten zet je de geplande functie opnieuw uit en wacht je tot de lopende achtergrondtaken klaar zijn. Je kunt de vorige webversie terugzetten met de registratie uit. Bewaar migratie 003 en de uitslaggeschiedenis. Zodra een score tweemaal in de geschiedenis voorkomt, kan de oude unieke sleutel niet meer worden hersteld zonder versies kwijt te raken. Herstart de registratie alleen met een schrijver die migratie 003 ondersteunt.

## Werking en verificatie

De database vergelijkt per wedstrijd de nieuwe waarneming met de laatste versie onder een rijvergrendeling. Bij 2–1, 1–1, 2–1 blijven alle drie de versies bestaan. Opeenvolgende identieke uitslagen worden overgeslagen. Een oudere taak kan geen uitslag vervangen die na de start van die taak is opgeslagen.

Naast de gebruikelijke drie dagen terug bekijkt de taak elke dag tussen 00.00 en 06.45 UTC per kwartier één extra brondag, van vier tot en met 31 dagen terug. Dit gebeurt na de registratie van nieuwe voorspellingen. Alleen eerder geregistreerde wedstrijden krijgen een uitslag. Er worden geen oude voorspellingen aangemaakt. Bij een storing schuift de leeftijd van de wedstrijd de volgende dag mee. Correcties na 31 dagen en oudere seizoenen die de actuele bron niet meer aanbiedt vereisen aparte controle.

Draai `npm test -- tests/model-v2/shadow-run.test.ts` voor het tijdvenster en de storingstest. Voer de [SQL-controle](../../tests/model-v2/result-versions.sql) uit in een wegwerpdatabase met migraties 002 en 003 en de Supabase-rollen. Het script draait de testgegevens terug.
