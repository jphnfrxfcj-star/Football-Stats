# Over 1,5 per competitie

Het [archief van de combistudie](combo-study.md) levert 18.538 toetswedstrijden uit 18 competities op in 2023/24 tot en met 2025/26. Voor beide teams gelden minimaal twintig eerdere duels in de competitie. Prijzen spelen geen rol. De eerder onderzochte seizoenen maken dit een verkennende controle.

De [resultaten](league-effects.json) onderscheiden twee routes, beide met alle duels in de groep als noemer. In 53,82% scoorden beide ploegen en in 21,93% maakte één ploeg minstens twee goals terwijl de andere niet scoorde. Samen geeft dit 75,75% Over 1,5. Verschillen kunnen onder meer samenhangen met speelstijl, krachtsverschil of deelnemersveld. Tactiek is hier niet direct gemeten.

## Modellen

De jaarlijkse training hergebruikt de invoer van onderzoeksbuilder A en uitsluitend eerdere seizoenen vanaf 2015/16. Het gaat om goals voor en tegen in vijf en twintig duels, schoten op doel voor en tegen in tien duels met indicator voor onvolledige data en rust tussen competitieduels. Logistische regressie met vaste L2-straf 1.000. Bij de lokale variant krijgen de gestandaardiseerde kenmerken een extra coëfficiënt per competitie die naar nul wordt getrokken. De gemiddelde kwadratische fout per wedstrijd is lager bij betere voorspellingen.

| Variant | Brier | Verschil met vorige rij, indicatief 95%-interval |
| --- | ---: | ---: |
| Gedeelde effecten zonder competitie-indicator | 0,180821 | — |
| Eigen basisniveau per competitie | 0,180655 | −0,000425 tot +0,000095 |
| Ook eigen effecten per competitie | 0,180743 | −0,000060 tot +0,000243 |

De intervallen gebruiken 2.000 gepaarde trekkingen van kalenderweken. Er is geen correctie voor meerdere toetsen of afhankelijkheid tussen weken. Het eigen basisniveau is een redelijke referentie. De extra effecten verbeterden de fout alleen in 2024/25. Het betreft onderzoeksmodellen. Geen wijzigingen aan live kansen.

## België

De kansband vanaf 77,5% tot onder 82,5% van de middelste variant bevat 462 Belgische duels. Gemiddeld 79,85% verwacht en 368/462 gerealiseerd. Bij maximaal twaalf goals voor en minstens vijftien tegen per ploeg in de laatste tien duels over alle kansniveaus waren er 34 overs in 56 duels bij 76,69% verwacht. Per seizoen 13/27, 16/23 en 5/6. De terugval komt vooral uit het eerste jaar.

In de reguliere fase waren het 23/41 bij 77,07% verwacht, in de play-offs 11/15 bij 75,64%. De laatste reguliere speeldagen waren 17 maart 2024, 16 maart 2025 en 22 maart 2026. De uitsplitsing filtert de toetsduels en laat de eerdere historie intact. De kleine aantallen en veranderde competitieopzet laten geen vaste aftrek toe.

## Reproductie

Gebruik dezelfde invoer als de combistudie. De controle van de bestanden vereist ook de oorspronkelijke prijstabel. De schattingen gebruiken geen odds.

```sh
OPENBLAS_NUM_THREADS=1 python scripts/m3/league_effects.py "$ARCHIVE" /tmp/fstats.csv > /tmp/league-results.json
python -B -m unittest discover -s scripts/m3
```
