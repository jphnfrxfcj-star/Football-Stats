# S1 · Kwaliteit van kansen benaderen

Maak `src/analysis/v2/shots.ts` en `tests/model-v2/shots.test.ts`. Lees genormaliseerde statistieken uit de volledige historie vóór `packMarketHistory`. Voeg geen volledige wedstrijdrecords aan de browserpayload toe.

Start met het gemiddelde van schoten op doel voor en tegen in de laatste tien duels. Gebruik per metriek alleen gerapporteerde waarden. Lever aantal en dekkingsfractie mee. Test als eerste grens minstens 7/10, anders null. Onderzoek daarna totaal aantal schoten en een vlag voor duels met rode kaart. Test uitsluiten van zulke duels als afzonderlijke gevoeligheidsanalyse. Geen xG reconstrueren uit schoten.

Test 7 bekende waarden inclusief nul, 6 bekende waarden, verwisseld thuis/uit en een bron zonder statistieken. Rapporteer dekkingsverlies per seizoen en competitie. Meet het effect afzonderlijk op de subset met voldoende data en controleer de totale dekking.
