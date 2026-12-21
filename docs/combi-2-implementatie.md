# Combi 2.0 — Uitwerking van P6

**Status** · De historische proef voor Over 1,5 is uitgevoerd. De onafhankelijke meting met gelijktijdige prijzen staat open. [Resultaten](combi2/onderzoek.md)

De hoofdvraag is of de nieuwe wedstrijdkansen bij dezelfde spelregels betere tickets opleveren. Daarna onderzoeken we hoeveel de rangschikking en het overslaan van dagen bijdragen. Zo blijft zichtbaar welke wijziging een verschil maakt.

[Pro 3.0 en P6](pro-3-implementatie.md) · [Onderzoeksindex](onderzoek.md) · [Pro 3.0 voor Over 1,5](pro3/over15.md)

## 1. Wat de eerdere tests ons leren

| Waarneming | Gevolg voor de proef |
| --- | --- |
| [Vier builders](m3/combo-study.md) leverden 18.992 keuzes en 9.459 unieke tickets op. Over het hele bereik 2–4 eindigden alle vier negatief. | Tel gedeelde tickets één keer bij het bepalen van de unieke steekproef. Vergelijk elke strategie wel op haar eigen volledige reeks. |
| De hoogste geschatte kans haalde bij Over 1,5 in [2,00, 2,50) 286 uit 575 en +3,54% rendement. Het indicatieve 95%-interval liep van −4,47% tot +12,05%. | Gebruik deze band als vooraf gekozen hoofdgroep voor nieuwe gegevens. De historische uitkomst blijft verkennend. De vroegere builder A is geen reproductie van de huidige Pro-versie. |
| [De 10%-grens](m3/combo-skip.md) hield 89 tickets over. Het rendement steeg naar +19,54%, de nettowinst daalde van 20,37 naar 17,39 eenheden. Bij 1% lagere losse prijzen zakte het ongefilterde rendement tot +0,55%. | Rapporteer ook de opbrengst per beschikbare dag en de prijsgevoeligheid. Voer geen vaste voordeelgrens in op basis van deze selectie. |
| [Vorm en kalender](m3/combo-matrix.md) geven geen stabiele grond voor een automatische Europese aftrek of favoriete competitieparen. | Behandel rust, Europese belasting en competitiegroepen eerst als controles. |
| Op 3.287 wedstrijden daalde de Brier-score van 0,172676 naar 0,172268 met schoten en tegenstandersterkte. | Test de bestaande kandidaat zonder extra kalibratie. De kleine winst per wedstrijd zegt nog niets over de opbrengst van een ticket. |

## 2. Drie afzonderlijke vergelijkingen

### A. Alleen de wedstrijdkansen wijzigen

Reproduceer de huidige Pro-zoeker op versie `6dbf344` met dezelfde instellingen, zoeklimiet, prijscontrole, terugval en volgorde. Sla per dag de volledige invoer en het eerste voorstel per oddband op. Herhaal met uitsluitend de kansbron gewijzigd naar `over15-shots-opponents-v1` uit onderzoekstak `e2c258a`. Houd de regels gelijk, ook als door de nieuwe kansen andere wedstrijden door de prijscontrole komen.

Leg daarnaast voor exact dezelfde tickets beide kansberekeningen vast. Vergelijk de voorspelfout op die vaste tickets. Vergelijk de werkelijke uitbetaling alleen voor de tickets die elke versie zelf koos. Rapporteer hoeveel selecties door de prijscontrole, de zoeklimiet of de rangschikking wijzigden.

### B. Zes builders vergelijken

Gebruik per dag dezelfde beschikbare wedstrijden en prijzen. Bewaar voor V2–V6 één gemeenschappelijke lijst geldige tickets na de bestaande filters met de huidige Pro-prijscontrole. Gebruik voor alle varianten dezelfde zoekruimte en leg eventuele afkapping vast. Vergelijk V1 ook binnen die lijst om het effect van de zoeklimiet zichtbaar te maken. De originele V1 blijft de hoofdreferentie.

Noem de totale odd O en de geschatte ticketkans P. Vermenigvuldig de losse kansen alleen als werkhypothese van onafhankelijkheid. Toets achteraf per kansgroep hoe vaak het hele ticket uitkomt.

| Versie | Beslisregel voor het eerste voorstel | Wat we leren |
| --- | --- | --- |
| V1 · Huidig | Gebruik het eerste resultaat van de productiecode met Pro, inclusief voordeel P × O − 1 en bestaande variatieregels. | Wat krijgt de gebruiker vandaag? |
| V2 · Hoogste kans | Kies de grootste P volgens huidig Pro. | Helpt een andere volgorde bij gelijke kandidaten? |
| V3 · Kwaliteit | Kies de grootste P volgens de vaste kandidaat met schoten en tegenstanders. | Wat voegen de nieuwe kansen toe ten opzichte van V2? |
| V4 · Betrouwbaarheid | Rangschik op het product van conservatieve kansen per duel. Trek per kansgroep de positieve bovengrens van de geschatte overschatting af, met nul als ondergrens voor de kans. | Helpt het om onzekerheid mee te wegen? |
| V5 · Overeenstemming | Kies het hoogste minimum van de twee ticketkansen van V2 en V3. | Helpt een voorstel dat beide modellen relatief hoog inschatten? |
| V6 · Adaptief | Kies per oddband voorafgaand aan het seizoen één van V2–V5 op basis van eerdere validatieseizoenen. Gebruik het hoogste nettoresultaat per beschikbare dag. Bij onvoldoende historie geldt V2. | Houdt een vooraf vastgelegde keuze stand in een later seizoen? |

Voor V2–V6 beslist bij gelijke score eerst de afstand tot het midden van de oddband en vervolgens de gesorteerde wedstrijd-ID’s. Bewaar de ruwe kans apart van de rangschikkingsscore.

Voor V4 gebruiken we eerdere voorspellingen buiten de trainingsperiode van V3. Groepeer per competitie en per vijf procentpunt voorspelde kans. Schat de bovengrens van gemiddeld voorspeld min werkelijk via het 95e percentiel van 2.000 trekkingen van kalenderweken. Bij minder dan 200 duels gebruik je dezelfde kansgroep over alle ondersteunde competities. Bij opnieuw te weinig data blijft de kans ongewijzigd en krijgt de rij een markering. Voor V6 zijn minimaal twee eerdere volledige validatieseizoenen vereist. Dit zijn voorgestelde onderzoekskeuzes die vóór de eerste vergelijking worden vastgelegd. Rapporteer ontbrekende dekking expliciet.

### C. Filters en overslaan apart testen

- Laat eerst iedere builder een ticket kiezen zodra dat kan. Test daarna op dezelfde voorstellen alleen de eis P × O > 1 en afzonderlijk de eerder onderzochte grenzen van 5% en 10%. Gebruik de echte modelkans voor deze berekening. Houd V4 en V5 bij deze filtertest op de ruwe V3-kans. V6 erft de kansbron van de gekozen builder.
- Vervang een afgewezen ticket die dag niet. Registreer afzonderlijk een ontbrekende prijs, onvoldoende historie, geen geldige combinatie, een bewuste afwijzing en een technische fout.
- Vergelijk twee en drie wedstrijden ook op dezelfde dagen met maximaal 0,05 verschil in totale odd. Leg de keuze vooraf vast door de som van beide Pro-ticketkansen te maximaliseren.
- Onderzoek pas daarna of het loslaten van de historische frequentiedrempel helpt. Behoud eisen voor historie, prijs en unieke ploegen. Vergelijk met dezelfde builder en dezelfde dagen.

## 3. Gegevens en grenzen

- **Prijsbanden** · Gebruik 2,00 tot onder 2,50, 2,50 tot onder 3,00, 3,00 tot onder 3,50 en 3,50 tot en met 4,00. Deel in vóór afronding. Voeg de laatste twee voor vergelijking met P6 ook samen en rapporteer het aantal dagen met twee voorstellen. Kies voor een directe vergelijking met het oude bereik opnieuw één ticket per dag uit 3–4.
- **Tickets** · Eén fictieve eenheid per gekozen ticket, maximaal één ticket per dag per builder en band. Voor de onderzoeksvergelijking twee tot zes verschillende wedstrijden, elke ploeg hoogstens eenmaal, individuele odd minimaal 1,10. Leg afwijkingen tegenover de app apart vast.
- **Tijd** · Gebruik de speeldag in Europe/Brussels. Train alleen met eerder beschikbare uitslagen. Bevries modelversies, parameters en databestanden per seizoen. Reproduceer eerst de bestaande referentiecijfers. Gebruik al bekeken jaren uitsluitend voor ontwikkeling. Markeer onvolledige seizoenen.
- **Prijzen** · De historische Over 1,5-prijzen lopen tot 7 maart 2026 en missen een verifieerbare bookmaker en peiltijd. Houd deze simulatie apart. Voor onafhankelijke toetsing moeten alle prijzen van één ticket gelijktijdig bij Unibet België zichtbaar zijn vóór de eerste aftrap. Losse T−24-registraties op verschillende momenten volstaan daarvoor niet. Leg één gemeenschappelijk meetmoment per dag vast vóór de proef. Vul ontbrekende prijzen nooit achteraf aan.
- **Dekking** · Vergelijk V2 en V3 eerst waar beide echte kansen hebben. Rapporteer daarnaast de volledige gebruikerssituatie met dezelfde terugval op Basis of Pro per versie. Bewaar de feitelijke bron per wedstrijd. Een ontbrekende kandidaat telt nooit als een nieuwe voorspelling.
- **België** · Gebruik Basis. Splits historische reguliere wedstrijden, play-offs en onbekende fasen. Gebruik alleen reguliere wedstrijden voor de reguliere analyse. Toon gemengde tickets met België afzonderlijk. Houd Champions League buiten de tickets.
- **Controleprofiel** · Hergebruik de vooraf vastgelegde definitie uit het [profielonderzoek](m3/dynamic-leagues.md). Meet bij twee zwakke aanvallen en veel tegengoals de bijdrage van eigen goals, schoten op doel en tegenstandersterkte. Bekijk Genoa–Udinese en Getafe–Levante als voorbeelden. Geef deze duels geen uitzonderingsregel.
- **Vervolgmarkten** · Herhaal het protocol voor beide teams scoren en Over 2,5 zodra hun eigen voorspellingen zijn vastgelegd. Gemengde markten vereisen daarna een aparte proef.

## 4. Rapportage en besluit

De primaire vergelijking voor de volgende onafhankelijke periode is **V3 tegenover V1 bij Over 1,5 in de band 2,00 tot onder 2,50**. V2 helpt verklaren welk deel door de volgorde komt. Alle overige uitsplitsingen zijn verkennend.

| Maatstaf | Berekening |
| --- | --- |
| Netto per beschikbare dag | Winst bij een raak ticket is O − 1, verlies is −1 en overslaan is 0. Deel door alle dagen waarop de gedeelde invoer vóór de beleidsfilters minstens één geldig ticket toelaat. Meld dagen met gegevensuitval apart. |
| Rendement en trefpercentage | Deel netto door de inzet en gewonnen tickets door afgehandelde tickets. Toon ook gemiddelde odd en benodigde trefkans per ticket (1/O). |
| Risico | Toon langste verliesreeks, grootste daling vanaf een eerdere piek in cumulatieve nettowinst en uitsplitsingen per seizoen. |
| Voorspelkwaliteit | Meet Brier-score en kalibratie per duel en op identieke tickets. Toon per kansgroep voorspeld, werkelijk en aantal observaties. |
| Bereik en overlap | Tel beschikbare, gespeelde en overgeslagen dagen, unieke tickets, gedeelde wedstrijden, identieke keuzes en terugval per model. |
| Gevoeligheid | Herbereken dezelfde tickets met elke losse odd vermenigvuldigd met 0,99. Test in een aparte run of de selectie daardoor verandert. |

Bereken voor verschillen tussen builders een gepaard 95%-interval met 2.000 trekkingen van kalenderweken. Trek voor alle builders dezelfde weken en behoud de dagen zonder inzet. Publiceer ook de vergelijking op dagen waarop beide een voorstel deden. Leg de behandeling van afgelastingen, verplaatsingen en uitslagcorrecties vooraf vast. Verwerk open tickets nooit als verlies.

**Beslisregel voor een vervolgproef** · Controleer eerst of V1 reproduceerbaar is en of alle verschillen verklaard zijn. Selecteer vóór nieuwe metingen één kandidaat. Leg op basis van de historische weekvariatie het minimaal relevante verschil, de benodigde steekproef, de einddatum en de aanvaardbare grenzen voor dekking en risico vast. Houd bij onvoldoende bewijs V1 actief. Een voordeel tegenover V1 kan nog steeds een negatief absoluut rendement betekenen.

**Productiebesluit** · Overweeg een wijziging pas na onafhankelijke bevestiging met gelijktijdige prijzen, een positieve ondergrens van het 95%-interval voor het verschil in netto per dag en naleving van de vastgelegde risicogrenzen. Rapporteer absolute winstgevendheid afzonderlijk. Elke activering vereist een expliciet besluit.

## 5. Werkverdeling voor een latere implementatie

| Taak | Eigenaar | Afhankelijk van | Controleerbaar resultaat |
| --- | --- | --- | --- |
| C1 | Ontwikkelaar productiecode | — | Reproduceer V1 met [de zoekfunctie](../src/analysis/combinations.ts) en [prijscontrole](../src/analysis/combo-assessment.ts). Test grensodds, gelijke scores, ontbrekende kansen, dubbele ploegen en zoeklimiet. |
| C2 | Data-analist | — | Koppel [Pro-replay](../scripts/pro3/replay.mjs) aan [historische prijzen](../scripts/m3/combo_study.py). Lever bronversies, peiltijden, uitsluitingen en dekking per seizoen. |
| C3 | Modelanalist | C1, C2 | Voer vergelijking A uit. Lever identieke tickets met beide kansen en een overzicht van gewijzigde selecties. |
| C4 | Ontwikkelaar onderzoek | C3 | Bouw V2–V6 met vaste invoer, deterministische volgorde en controle dat latere uitslagen eerdere keuzes niet veranderen. |
| C5 | Onafhankelijke reviewer | C4 | Herhaal vergelijking B en C met [samenvatting](../scripts/m3/combo_summary.py) en [overslaan](../scripts/m3/combo_skip.py). Controleer netto, overlap, prijsgevoeligheid en intervallen. |
| C6 | Onderzoeksleider | C5 | Publiceer rapport, machineleesbare resultaten en een besluit per variant in de onderzoeksindex. Leg bij voldoende aanleiding een afzonderlijk meetplan voor Unibet voor. |

De historische uitwerking is beschikbaar in de onderzoekstak. De referentiecode, archiefexport en rekenstappen staan bij de resultaten. [Reproductie](combi2/onderzoek.md#reconstructie)
