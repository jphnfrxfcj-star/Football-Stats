# Uitslagcorrecties bij Model 2.0

## Uitrol van migratie 003

De oude schrijver gebruikt een unieke sleutel die migratie 003 verwijdert. Voer de migratie en de deploy daarom samen uit, bij voorkeur buiten de registratievensters. Een onderbreking kan een venster kosten. Controleer vooraf de aftrappen van morgen en de beschikbaarheid van een recente back-up.

1. Zet `MODEL_V2_SHADOW=false` voor de geplande Netlify-functie, activeer de configuratie en controleer dat er geen nieuwe taken starten. Wacht tot de reeds gestarte achtergrondtaken klaar zijn.
2. Voer na migratie 002 de volledige [migratie 003](../../supabase/migrations/003_model_v2_result_versions.sql) in één transactie uit. De bestaande versies blijven intact.
3. Deploy de versie met `mv2_append_results` en controleer met de schakelaar nog uit of de applicatie en het rapport laden.
4. Activeer de geplande functie weer. Controleer de eerstvolgende uitvoering in `mv2_runs`, de resultaten na een speeldag en de dekking op `/model-v2`. Controleer ook een eventuele gemiste registratie tijdens de onderbreking.

Bij fouten zet je de geplande functie opnieuw uit en wacht je tot de lopende achtergrondtaken klaar zijn. Je kunt de vorige webversie terugzetten met de registratie uit. Bewaar migratie 003 en de uitslaggeschiedenis. Zodra een score tweemaal in de geschiedenis voorkomt, kan de oude unieke sleutel niet meer worden hersteld zonder versies kwijt te raken. Herstart de registratie alleen met een schrijver die migratie 003 ondersteunt.

## Werking en verificatie

De database vergelijkt per wedstrijd de nieuwe waarneming met de laatste versie onder een rijvergrendeling. Bij 2–1, 1–1, 2–1 blijven alle drie de versies bestaan. Opeenvolgende identieke uitslagen worden overgeslagen. Een oudere taak kan geen uitslag vervangen die na de start van die taak is opgeslagen.

Naast de gebruikelijke drie dagen terug bekijkt de taak elke dag tussen 00.00 en 06.45 UTC per kwartier één extra brondag, van vier tot en met 31 dagen terug. Dit gebeurt na de registratie van nieuwe voorspellingen. Alleen eerder geregistreerde wedstrijden krijgen een uitslag. Er worden geen oude voorspellingen aangemaakt. Bij een storing schuift de leeftijd van de wedstrijd de volgende dag mee. Correcties na 31 dagen en oudere seizoenen die de actuele bron niet meer aanbiedt vereisen aparte controle.

Draai `npm test -- tests/model-v2/shadow-run.test.ts` voor het tijdvenster en de storingstest. Voer de [SQL-controle](../../tests/model-v2/result-versions.sql) uit in een wegwerpdatabase met migraties 002 en 003 en de Supabase-rollen. Het script draait de testgegevens terug.
