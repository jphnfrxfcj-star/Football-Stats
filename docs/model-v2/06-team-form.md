# F1 · Vorm ten opzichte van verwachting

Maak `src/analysis/v2/form.ts` met tests in `tests/model-v2/form.test.ts`. Gebruik de eigen historische E van E1 voor elk duel, ook voor de uitploeg (1−E). Vorm = som(w × (S−E)) / som(w). Start met w = 2^(−ouderdomInDagen/60) over de laatste twintig beschikbare competitieduels. Test zonder tijdsverval als controle.

Bereken aanval en verdediging afzonderlijk. Neem voor elke ploeg gescoorde en geïncasseerde goals per duel, gesplitst naar thuis en uit. Stabiliseer elke schatting met (som goals + 5 × competitiegemiddelde voor die rol) / (n+5). Gebruik alleen eerdere speeldagen. Ontbreekt een competitieprior, onthoud de schatting. Rapporteer n. Behandel deze kenmerken als aanvullingen op Elo.

Test twee zeges met E=0,8 en E=0,3. De tweede geeft +0,7 tegenover +0,2. Controleer uitperspectief, seizoensgrens en een lege reeks. Vergelijk Elo alleen, Elo met vorm en vervolgens met aanval/verdediging. Houd H2H apart om dubbeltelling te meten.

## Historische BTTS-vergelijking · 13 december 2026

Draai `node scripts/model-v2/evaluate-elo.mjs "$TMPDIR/matchday-model-audit" --form > form.json` met dezelfde twintig bestanden als E1. Het rapport bevat bronhashes, parameters, Brier-score, log loss en gepaarde weekintervallen tegenover Elo.

Per competitie worden alle wedstrijden op een dag beoordeeld met de ratings en de competitiecijfers van eerdere dagen. Voor de uitploeg is het verschil tussen behaalde en verwachte punten het tegengestelde van dat van de thuisploeg. De twintig laatste duels kunnen over een seizoenwissel heen lopen. Voor aanval en tegengoals tellen uit die twintig alleen de duels in de relevante thuis- of uitrol mee. Het gemiddelde per rol omvat alle eerdere beschikbare competitieduels. Een onderling duel telt eenmaal per ploeg in de eigen reeks. Er is geen extra H2H-term.

De gekozen Elo-variant uit E1 levert de vaste log-odds. De extra termen zijn logistische correcties met afzonderlijke coëfficiënten voor thuis en uit, gestandaardiseerd op 1.236 duels uit 2023/24. De straf is de helft van de som van de gekwadrateerde coëfficiënten op het opgetelde logverlies. Vlak gebruikt gelijk gewicht, recent een halfwaardetijd van 60 dagen. Uitgebreid voegt aan recent de vier rolgebonden doelpuntgemiddelden toe. D1 valt buiten training en modelkeuze.

### Brier-score per variant

| Seizoen | Competitie | N    | Elo      | Vlak     | Recent   | Uitgebreid |
| ------- | ---------- | ---- | -------- | -------- | -------- | ---------- |
| 2024/25 | Vier samen | 1329 | 0.247567 | 0.248053 | 0.248124 | 0.248918   |
| 2024/25 | E0         | 360  | 0.244957 | 0.245912 | 0.245439 | 0.250152   |
| 2024/25 | SP1        | 360  | 0.249810 | 0.250102 | 0.250697 | 0.247411   |
| 2024/25 | I1         | 323  | 0.248909 | 0.248144 | 0.248294 | 0.248470   |
| 2024/25 | F1         | 286  | 0.246515 | 0.248064 | 0.248075 | 0.249769   |
| 2024/25 | D1         | 267  | 0.243920 | 0.245497 | 0.244875 | 0.247579   |
| 2025/26 | Vier samen | 1347 | 0.248694 | 0.248329 | 0.248472 | 0.250091   |
| 2025/26 | E0         | 360  | 0.245480 | 0.245010 | 0.245364 | 0.246177   |
| 2025/26 | SP1        | 341  | 0.247137 | 0.246596 | 0.246424 | 0.246737   |
| 2025/26 | I1         | 360  | 0.250180 | 0.249576 | 0.249683 | 0.249784   |
| 2025/26 | F1         | 286  | 0.252724 | 0.253005 | 0.253302 | 0.259403   |
| 2025/26 | D1         | 286  | 0.235726 | 0.235253 | 0.235529 | 0.236181   |

Elo alleen scoorde het best bij validatie op de vier competities in 2024/25. In het eerder bekeken seizoen 2025/26 verbeterde vlak de Brier-score met 0,000364 en daalde de log loss van 0,690533 naar 0,689801. Het 95%-weekinterval voor het Brier-verschil loopt van −0,000918 tot +0,000183. De extra doelpuntgemiddelden verslechterden de gezamenlijke score in beide seizoenen. Houd Elo aan als vergelijkingspunt bij de volgende proef. Het wisselende effect vraagt onafhankelijke bevestiging.
