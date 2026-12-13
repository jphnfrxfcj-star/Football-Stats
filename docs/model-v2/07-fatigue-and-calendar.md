# K1 en K2 · Wedstrijdbelasting

## K1 · Bronproef

Inventariseer per seizoen en competitie de beschikbare nationale beker, ligabeker, supercup, Champions League, Europa League en Conference League. Vergelijk met officiële schema’s voor een controleweek per toernooi. Noteer bron, toegestane toepassing, tijdzone, historische versies, bereik, kosten en ontbrekende duels in `docs/model-v2/calendar-coverage.md`. Geen betaalde afhankelijkheid aannemen.

Maak een offline adapter in `scripts/model-v2/calendar/` volgens B1. Test thuis/uit, twee ontmoetingen, aliases, uitstel, afgelasting, verlenging en zomertijd met kleine synthetische voorbeelden. Geen automatische koppeling bij onzekere clubnaam. Lever per ploeg en venster een expliciete volledigheidsstatus.

## K2 · Kenmerken

Maak `src/analysis/v2/load.ts` en bijbehorende tests. Houd gespeelde wedstrijden gescheiden van geplande tussenwedstrijden. Bereken voor beide ploegen:

- Uren tussen de vorige bekende gespeelde aftrap en de doelaftrap. Dit is een benadering van hersteltijd. Bij bekende eindtijd ook echte rusturen afzonderlijk berekenen.
- Aantal gespeelde duels in de 7, 14 en 28 dagen vóór asOf, interval [begin, asOf). Markeer Europese uitwedstrijd binnen 96 uur, bekende verlenging en opeenvolgende uitduels.
- Verschil thuis min uit per kenmerk. Registreer een geplande Europese wedstrijd binnen 96 uur ná de doelaftrap alleen als het programma toen al bekend was. Zonder historisch programmasnapshot vervalt die variant.
- Bij een nog te spelen tussenduel blijft de uiteindelijke rust onbekend. Onvolledige kalender of ontbrekend uur geeft null voor afhankelijke waarden. Geen vermoeidheidsaftrek op voorhand.

Test donderdag 20.00 UTC tot zondag 14.00 UTC (66 uur) tegenover 168 uur (verschil −102). Controleer exact 7 dagen, onbekende dekking en een verschoven aftrap. Vergelijk rust alleen, daarna Europese context op dezelfde populatie. Reisafstand en spelersminuten wachten op betrouwbare dekking.
