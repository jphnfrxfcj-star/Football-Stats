# Architectuur en grenzen

Huidige route: `server/service.ts` → `server/market-history.ts` → `src/analysis/combinations.ts` → `combo-assessment.ts`. De compacte historie verwijdert statistieken. De historische selectie vindt vóór de prijsbeoordeling plaats. Het odds-overzicht in `src/analysis/odds-board.ts` heeft een eigen selectiepad.

## Voorgestelde route

1. `scripts/model-v2/` leest vastgelegde bronbestanden en maakt een manifest met seizoen, bron, dekking en SHA-256. Houd de bestaande audits reproduceerbaar.
2. `src/analysis/v2/` bevat zuivere functies voor kenmerken en voorspellingen. Geef tijd, parameters en gegevens expliciet mee. Geen netwerk, browseropslag of systeemklok in de berekening.
3. Bereken vorm en schotstatistieken vóór compactie uit de volledige historie. Houd kalenderbelasting apart van competitievorm. Bewaar uitsluitend samenvattingen in een toekomstig antwoord.
4. De offline evaluator schrijft resultaten buiten de productiecache. Alleen een latere proef via `server/model-v2/` leest vastgelegde parameters en registreert voorspellingen op de server. Gebruik eigen versiesleutels met wedstrijd, aftrap, kennistijdstip, kenmerkenversie en modelhash.
5. Stel pas na evaluatie een optioneel antwoordveld en serverconfiguratie voor. Bij uitval blijft v1 beschikbaar. Meet extra responstijd en omvang tegen dezelfde aanvragen zonder proef.

De oude fixture-ID op seizoen en ploegpaar kan meerdere bekerduels niet onderscheiden. Gebruik de aparte kalenderidentiteit in het [contract](03-data-model.md). Geen wijziging aan bestaande IDs, caches of geplande imports in de onderzoeksfase.
