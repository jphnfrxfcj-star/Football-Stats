# Besluitlogboek weekendselectie

**Stand na W1–W19** · W17 is de vaste onderzoekskandidaat voor nieuwe weekenden. De volgende beslisvraag is of de eerste aanbeveling op zichzelf werkt en wat een tweede toevoegt. Historische referentie voor reproductie is commit 1b5beee, met de functie pairs in scripts/combi2/pairs.py en de eerdere weekendmodellen.

## Wat de historische prijzen opleverden

Op 63 weekenden in 2024/25 en 2025/26 tot 2 maart 2026 selecteerde W17 120 tickets. Bij één fictieve eenheid per ticket leverden 64 winnaars 132,3602 eenheden op inclusief inzet. Netto was dat +12,3602 (+10,30%). Op 48 tickets kwam één selectie uit en op acht geen enkele. Een indicatief 95%-interval voor rendement loopt van −8,82% tot +29,26% bij 10.000 trekkingen van 63 weekenden met teruglegging, NumPy default_rng(42), telkens totale netto gedeeld door totale inzet. Het interval houdt geen rekening met de keuze uit eerdere varianten.

Onderstaande alternatieve afrekening gebruikt per losse selectie één fictieve eenheid en de gearchiveerde individuele odd. Elke selectie telt één keer. De totale inzet verschilt van de ticketproef.

| Competitie | Raak | Netto | Rendement |
| --- | ---: | ---: | ---: |
| Ligue 1 | 21/24 | +3,84 | +16,00% |
| Premier League | 26/32 | +2,63 | +8,22% |
| Bundesliga | 28/38 | −2,35 | −6,18% |
| Serie A | 41/57 | +3,52 | +6,18% |
| La Liga | 60/89 | +2,85 | +3,20% |
| Totaal | 176/240 | +10,49 | +4,37% |

## Keuzes en redenen

| Keuze | Historische reden |
| --- | --- |
| Hoogstens twee aanbevelingen, elk met twee verschillende competities, uitsluitend Over 1,5, totale odd 2–4 | W17 had het hoogste gezamenlijke rendement in de laatste vergelijking. Er was verlies in 2024/25. [W15–W19](duos.md) |
| Een wedstrijd hoogstens eenmaal in de aanbevelingen | Bij drie voorstellen op 137 gemeenschappelijke dagen ging het aantal dagen met drie verliezen van 57 naar 41. [Spreiding](spreiding.md) |
| Rang 1 en 2 apart volgen | Rang 1 behaalde −3,89% en rang 2 +25,98%. De eerste aanbeveling is onvoldoende onderbouwd voor een gebruiker die één ticket kiest. [Cijfers per positie](duos.json) |
| Vijf grote competities behouden | De uitsplitsingen gebruiken dezelfde geselecteerde wedstrijden. Een uitsluiting op basis van deze cijfers zou achteraf optimaliseren. België vraagt afzonderlijke validatie. |
| Geen extra prijsfilter of nieuwe modelreeks op dezelfde weekenden | W19 verloor 23,81%. De eerdere strengere W4 hield in het tweede seizoen één ticket over. [Filterproef](selectie.md) |

## Eerstvolgende beslissing

Voorstel voor een onafhankelijke meting, vooraf vast te leggen vóór de eerste registratie. Gebruik per vrijdag om 12 uur in Brussel één gezamenlijke Unibet België-momentopname voor nog te spelen wedstrijden tot en met maandag. Bewaar alle kandidaten met odds, peiltijd en modelversie, de definitieve volgorde, gemiste registraties en latere afrekening. Een ontbrekende momentopname is gegevensuitval. Simuleer met dezelfde keuzes zowel alleen rang 1 als het volledige aanbod. Registreer W10 op dezelfde invoer als vaste vergelijking. Houd aanvullende suggesties buiten deze resultaten.

Leg vooraf de steekproef en evaluatiedatum vast op basis van de gewenste precisie. Beoordeel netto per weekend, rendement, terugval, dekking en onzekerheid. Voor een winstclaim per gebruiksvorm moet de ondergrens van het vooraf gekozen 95%-interval voor netto per weekend boven nul liggen op nieuwe gegevens. Bij onvoldoende bewijs blijft de beslissing open. Nieuwe varianten krijgen een eigen versie en een nieuwe toetsperiode. Leg elke volgende beslissing hier vast met reden en bron.

De huidige FootyStats-prijzen hebben geen verifieerbaar meetmoment of bevestigde bookmaker. De onafhankelijke registratie is een voorstel en is nog niet gestart.
