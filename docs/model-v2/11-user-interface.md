# U1 en U2 · Proefweergave

U1 maakt een afzonderlijke proefcomponent in `src/components/` met vertalingen in `src/i18n/en.json`. Gebruik eerst synthetische data achter een standaard uitgeschakelde schakelaar. Toon in de matchanalyse v1 en de proef naast elkaar, met markt, modelversie, kennistijdstip, dekking en uitleg bij ontbrekende gegevens. Historische frequentie als breuk, modelkans als percentage, odd met bookmaker en prijsdatum.

Voorbeeld: “Beide teams scoorden in 4 van de laatste 5 duels. Modelschatting 61%. De Europese kalender is onvolledig.” Schrijf een effect alleen toe aan rust als het model dat aantoonbaar ondersteunt. Laat de bestaande navigatie, filters, historie en standaardselectie intact.

U2 controleert met Playwright op 360, 390 en 1280 px in NL en EN. Test lange namen, ontbrekende kalender, verouderde prijs, toetsenbord, terugnavigatie en mislukte refresh. Controleer dat ondernavigatie geen actie bedekt, de pagina niet horizontaal scrolt en de uitgeschakelde proef geen extra aanvraag doet. Lever schermafbeeldingen en reproduceerbare bevindingen zonder persoonsgegevens.
