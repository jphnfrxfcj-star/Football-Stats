# Matchday Model 2.0 · Openstaande taken

Stand op 13 december 2026 · Basis [PR 14](https://github.com/jphnfrxfcj-star/Football-Stats/pull/14), commit `3be6f84`

> **Update 13 december 2026.** Taak 1 is afgerond (PR #16, op `main`). Taak 5: diagnose (PR #18) en fixes (PR #19) staan op `main`; aftrappen worden aangevuld uit Football-data.org. Taak 3, 4, 6 en 7 zijn gebouwd als parallelle technische proef: zie `PROJECT_CONTEXT.md`, `server/model-v2/` en `/model-v2`. De eigenaar keurde het meetplan goed; de formele meting (taak 8) start op 1 juli 2027. Football-Data.co.uk wordt hooguit twee keer per week opgehaald.

**Eerstvolgende stap.** Volg de [uitrol van migratie 003](result-versions.md). Controleer daarna beide [proefexports](12-validation.md) op productie en vergelijk de dekking met het register. Controleer bij ontbrekende Unibet-prijzen de servermeldingen per competitie. De eerste technische proefweek begon op 13 december 2026 om 15.01 UTC. Evalueer vanaf 20 december om 15.01 UTC en vermeld per bevinding welke versie draaide. Beide markten blijven op `hold`.

**Eerste mijlpaal** — laat de bestaande methode en Model 2.0 op dezelfde echte wedstrijden draaien zonder de live voorstellen te veranderen. Toon na een proefweek voor elke geplande wedstrijd waar de voorspelling, de brongegevens en de uitslag zijn opgeslagen, of waarom ze ontbreken.

## Werkverdeling

De modelnamen zijn een voorstel voor delegatie. Wijs elke taak expliciet toe en noteer bij afronding de PR, de testresultaten en eventuele beperkingen. De projecteigenaar beslist over productie.

| Taak                             | Uitvoerder | Controle        | Kan starten na               |
| -------------------------------- | ---------- | --------------- | ---------------------------- |
| 1. Branches en reviews           | Sol        | Astra           | Nu                           |
| 2. Meetplan en databronnen       | Astra      | Projecteigenaar | Nu                           |
| 3. Wedstrijdregister en opslag   | Sol        | Astra           | 1 en 2                       |
| 4. Voorspellingen vóór de aftrap | Sol        | Astra en Luna   | 3                            |
| 5. Odds en La Liga               | Sol        | Luna            | Diagnose nu, opslag na 3     |
| 6. Uitslagen en controle-export  | Sol        | Astra en Luna   | 4                            |
| 7. Dashboard en proefweek        | Sol        | Terra en Astra  | 4 en 6                       |
| 8. Formele meting en besluit     | Astra      | Projecteigenaar | 7 en akkoord op het meetplan |

## 1. Eén gecontroleerde versie maken

- [ ] Controleer de openstaande reviews, afhankelijkheden en CI van [PR 1 t/m 14](https://github.com/jphnfrxfcj-star/Football-Stats/pulls). Vergelijk de laatste onderzoeksbranch met de actuele `main`. De commits bouwen op elkaar voort. Gebruik één integratiebranch of verwerk de PR's in volgorde, zonder wijzigingen dubbel over te nemen.
- [ ] Controleer of alle onderzoeksbestanden, bronhashes en tests uit de [taakverdeling](13-implementation-tracker.md) aanwezig zijn. Draai `npm test`, `npm run build`, `npm run format:check` en de [browsercontroles met de proef aan en uit](11-user-interface.md).
- [ ] Leg vast welke PR's zijn opgenomen en hoe de vorige versie kan worden hersteld. Houd rekening met de automatische Netlify-deploy bij een wijziging op `main`.

**Klaar wanneer** één gecontroleerde commit alle afgesproken wijzigingen bevat en de standaardweergave, navigatie, filters, odds en combizoeker gelijk blijven. Samenvoegen naar `main` is een apart besluit.

## 2. Meetplan en bronnen bevestigen

- [ ] Laat de eigenaar het [meetplan](decision.md) beoordelen, inclusief de haalbaarheid van zeven seizoenen en de gekozen minimale Brier-verbetering van 0,003. Documenteer een afwijkend ontwerp als nieuwe versie vóór de eerste formele voorspelling.
- [ ] Controleer per competitie de beschikbaarheid, gebruiksrechten, kosten en bewaartermijnen van programma’s, uitslagen, schoten en prijsobservaties. Leg vast wie bronstoringen opvolgt.
- [ ] Scheid de technische proefweek van de formele meetreeks. Leg modelhash, invoerversie en referenties vast. Gebruik tijdens de meting de [vastgelegde M1-parameters](m1/model.json).

| Markt                         | Kandidaat       | Actieve weken | Vergelijkbare duels |
| ----------------------------- | --------------- | ------------: | ------------------: |
| Beide ploegen scoren, primair | Elo             |           232 |               8.390 |
| Meer dan 2,5 goals, secundair | Schoten op doel |           233 |               8.426 |

Het huidige plan loopt van 1 juli 2027 tot 1 juli 2034, einddatum exclusief. De uitslagen sluiten op 8 juli 2034 om 00.00 UTC. Deze planning geldt voor Engeland, Spanje, Italië en Frankrijk samen. Duitsland wordt apart beoordeeld.

**Klaar wanneer** het goedgekeurde protocol een versienummer heeft en alle benodigde gegevens betrouwbaar en rechtmatig kunnen worden opgeslagen. Ontbrekende prijsgegevens blokkeren alleen de prijsanalyse.

## 3. Wedstrijden en voorspellingen duurzaam bewaren

- [ ] Bouw een wedstrijdregister dat onafhankelijk van succesvolle voorspellingen alle geplande duels bijhoudt. Bewaar ook verschoven, afgelaste en gemiste wedstrijden.
- [ ] Vertaal het [B1-gegevenscontract](03-data-model.md) naar opslag voor programmaversies, kenmerken, voorspellingen, prijzen en uitslagcorrecties. Bewaar echte UTC-tijdstippen, bronversies, hashes en redenen voor ontbrekende gegevens.
- [ ] Beperk schrijfrechten tot de server. Test dubbele invoer, gelijktijdige verwerking, herstel uit een back-up en een gecorrigeerde aftrap. Bewaar eerdere versies.

**Klaar wanneer** twee gelijktijdige pogingen één geldige registratie opleveren en een correctie de oorspronkelijke invoer intact laat.

## 4. Beide modellen parallel laten draaien

- [ ] Plan per wedstrijd en markt één registratie 24 uur voor de toen bekende aftrap, met een tolerantie van 15 minuten aan beide kanten. Controleer of de bestaande geplande functies dit venster halen.
- [ ] Bereken tegelijk het competitiegemiddelde, het minimum van de bestaande gewogen kans en Poisson-kans, en de M1-kans. Gebruik uitsluitend gegevens die toen beschikbaar waren. Neem alle duels op, ook zonder odds of bij minder dan 4/5.
- [ ] Pas de afgesproken historie van twintig eerdere duels per ploeg toe. Gebruik bij ontbrekende optionele kenmerken alleen de geteste kernvariant. Schrijf anders de reden voor onthouding weg.
- [ ] Laat Luna uitval, herstart, dubbele uitvoering en een gemist tijdvenster testen. Vul een gemiste voorspelling nooit achteraf in.

**Klaar wanneer** elk duel per markt drie tijdig vastgelegde kansen of een verklaarde uitval heeft, zonder invloed op de live selectie.

## 5. Odds vastleggen en La Liga onderzoeken

- [ ] Volg voor één concrete Spaanse speeldag elke wedstrijd van het bronschema via de clubkoppeling en bookmakerfeed tot de [oddsweergave](../../src/analysis/odds-board.ts). Noteer aantallen en uitval per stap. Controleer datum, tijdzone, competitiecode, clubnamen, bookmaker en markt.
- [ ] Bewaar per prijs de bookmaker, markt, wedstrijd, decimale odd, bron en het echte waarnemingstijdstip. Een cachehit mag dat tijdstip niet vernieuwen.
- [ ] Test de nieuwste geldige prijs, de grens van 15 minuten, conflicten, verouderde gegevens en ontbrekend aanbod. Houd de [regels voor combinaties](10-selection-engine.md) intact.

**Klaar wanneer** de dekking voor La Liga per bron verklaard is en een eventuele fout een regressietest heeft. Dat La Liga in de historische analyse voorkomt, bewijst geen actuele beschikbaarheid bij een bookmaker.

## 6. Uitslagen koppelen en de export controleren

- [ ] Verwerk eindstanden na reguliere speeltijd inclusief blessuretijd. Bewaar latere correcties als nieuwe versies. Pas de uitsluitregels voor verschoven, afgelaste en onafgehandelde wedstrijden toe.
- [ ] Vergelijk het volledige wedstrijdregister met alle opgeslagen voorspellingen. Maak per markt een [controle-export](12-validation.md), inclusief gemiste momenten en ontbrekende kenmerken.
- [ ] Draai `node scripts/model-v2/validation-report.mjs export.json`. Test dat een dubbel duel, een verkeerde modelhash of een te late voorspelling wordt geweigerd. Laat een tweede persoon de volledigheid van het register controleren.

**Klaar wanneer** de aantallen per competitie aansluiten en dezelfde invoer bij dezelfde afsluitstatus hetzelfde rapport geeft.

## 7. Dashboard en technische proefweek

- [ ] Toon intern per competitie de geplande, tijdig geregistreerde, gemiste en afgehandelde wedstrijden, ontbrekende bronnen, gebruik van de kernvariant en ouderdom van prijzen. Stel waarschuwingen in voor stilgevallen verwerking.
- [ ] Houd de formele prestaties afgeschermd tot de afgesproken afsluiting. Gebruik voor het testen van grafieken historische of fictieve gegevens met een duidelijk label.
- [ ] Laat Terra de Nederlandse en Engelse weergave controleren op 360, 390 en 1280 px. Test ook toetsenbordbediening, lange namen, foutmeldingen en lege gegevens.
- [ ] Draai een afzonderlijke proefweek. Simuleer een bronstoring en herstel. Controleer dat de registratie kan worden gestopt zonder bestaande voorspellingen te wissen. De huidige schakelaar `VITE_MODEL_V2_PREVIEW` bedient alleen het fictieve voorbeeld.

**Klaar wanneer** alle geplande duels uit de proefweek verantwoord zijn, de storingsmelding werkt en de eigenaar een controleverslag heeft.

## 8. Formele meting en besluit per markt

- [ ] Start de formele registratie pas na akkoord. Bewaak de gegevenskwaliteit gedurende de afgesproken looptijd. Houd de selectie van modellen en kenmerken vast.
- [ ] Controleer na afsluiting de vereiste aantallen weken en duels, beide gepaarde Brier-intervallen, log loss, dekking en productregels volgens het [besluit](decision.md). Rapporteer ook per competitie, kansgroep en ontbrekend kenmerk.
- [ ] Leg per markt vast of de status `hold` blijft of `candidate` wordt. Laat de eigenaar afzonderlijk beslissen over activering en terugval. Behoud de historische zoeker en eerder opgeslagen voorspellingen.

**Klaar wanneer** het besluit per markt controleerbaar is vastgelegd met bewijs, beperkingen, verantwoordelijke en datum.
