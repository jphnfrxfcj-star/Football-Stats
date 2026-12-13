# F1 · Vorm ten opzichte van verwachting

Maak `src/analysis/v2/form.ts` met tests in `tests/model-v2/form.test.ts`. Gebruik de eigen historische E van E1 voor elk duel, ook voor de uitploeg (1−E). Vorm = som(w × (S−E)) / som(w). Start met w = 2^(−ouderdomInDagen/60) over de laatste twintig beschikbare competitieduels. Test zonder tijdsverval als controle.

Bereken aanval en verdediging afzonderlijk. Neem voor elke ploeg gescoorde en geïncasseerde goals per duel, gesplitst naar thuis en uit. Stabiliseer elke schatting met (som goals + 5 × competitiegemiddelde voor die rol) / (n+5). Gebruik alleen eerdere speeldagen. Ontbreekt een competitieprior, onthoud de schatting. Rapporteer n. Behandel deze kenmerken als aanvullingen op Elo.

Test twee zeges met E=0,8 en E=0,3. De tweede geeft +0,7 tegenover +0,2. Controleer uitperspectief, seizoensgrens en een lege reeks. Vergelijk Elo alleen, Elo met vorm en vervolgens met aanval/verdediging. Houd H2H apart om dubbeltelling te meten.
