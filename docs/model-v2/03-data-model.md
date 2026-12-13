# B1 · Contract voor historische reconstructie

Maak `src/analysis/v2/types.ts` en validators in `scripts/model-v2/`. Schrijf tests in `tests/model-v2/`. Gebruik UTC-tijden, eenheden in veldnamen en kansen in [0,1]. Converteer percentages alleen bij de grens met v1.

| Record       | Verplichte gegevens                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Event        | provider, eventId, competitionId, season, homeId, awayId, kickoffUtc, status, knownAt, revision                 |
| Resultaat    | eventKey, availableAt, goalsHome, goalsAway, halfHome, halfAway, shotsOnTargetHome, shotsOnTargetAway, bronhash |
| Kenmerken    | eventKey, asOf, schemaVersion, teamId, waarden, aantallen, dekking per bron, ontbreekredenen                    |
| Voorspelling | eventKey, kickoffUtc, asOf, market, modelHash, featureHash, probability of null, reden                          |
| Prijs        | eventKey, bookmaker, market, decimal, observedAt, soort, bron                                                   |
| Evaluatie    | predictionId, afgehandeldOp, uitslagversie, y of null, uitsluitreden                                            |

Sleutel event = provider + eventId. Koppel providers via gecontroleerde club-ID’s en wedstrijdmapping. Bij twijfel apart houden. Kies de laatste revisie die bekend was op asOf. Gebruik voor resultaten uitsluitend beschikbare eindstanden vóór asOf. Een toekomstig reeds gepubliceerd programma mag alleen als planningskenmerk worden gebruikt.

Sleutel voorspelling = eventKey + kickoffUtc + asOf + market + modelHash + featureHash. Gelijke invoer is idempotent. Verplaatsing bewaart de eerdere versie en markeert die apart bij evaluatie. Geen retrospectief ingevulde observatietijden. Voor alleen datums geldt het conservatieve protocol van B2.

Acceptatie: dubbele import, twee bekerontmoetingen, late correctie, onbekende aftrap, echte nul, null en een verplaatste wedstrijd leveren elk het verwachte resultaat. Laat een gewijzigde toekomstige score alle eerdere kenmerken en voorspellingen ongewijzigd.

De implementatie staat in `src/analysis/v2/types.ts` en `scripts/model-v2/`. De
validators verwachten canonieke UTC-tijden met milliseconden en SHA-256-hashes.
Event- en voorspelsleutels zijn JSON-tuples zodat scheidingstekens in bron-IDs
geen botsing geven. Revisienummers zijn oplopend per event of resultaat.
Een identieke herimport levert één record op. Tegenstrijdige versies met
hetzelfde revisienummer geven een fout. Een resultaat telt pas mee als de
wedstrijd als voltooid bekend is en de eindstand vóór het kennistijdstip
beschikbaar was. Zonder bekende aftrap kan het resultaat wel in de historie
voorkomen, maar zijn afgeleide uren en een kans voor die wedstrijd onbekend.
