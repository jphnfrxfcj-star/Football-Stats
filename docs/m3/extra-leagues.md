# Pro voor Over 1,5 in Nederland, België en Portugal

Onderzoek van 30 december 2026. **De bestaande Over 1,5-berekening van Pro (`over15-blend-v1`) werkt ook hier.** Ze geldt nu voor B1, N1 en P1. Over 2,5 en beide ploegen scoren zijn hier niet getest en blijven op Basis.

## Uitkomst

Vooraf vastgelegd: de voorspelfout moet duidelijk lager zijn dan bij Basis en niet hoger dan bij het competitiegemiddelde.

| Groep     | Duels | Competitie |   Basis |     Pro | Gemiddelde Pro-kans | Werkelijk |
| --------- | ----: | ---------: | ------: | ------: | ------------------: | --------: |
| Samen     |  2591 |    0,16729 | 0,16723 | 0,16450 |               78,1% |     78,7% |
| Nederland |   858 |    0,13113 | 0,13142 | 0,12864 |               81,8% |     84,7% |
| België    |   875 |    0,18121 | 0,18132 | 0,17897 |               78,6% |     76,5% |
| Portugal  |   858 |    0,18924 | 0,18866 | 0,18560 |               73,8% |     74,8% |
| 2023/24   |   864 |    0,16380 | 0,16353 | 0,16121 |               78,6% |     79,4% |
| 2024/25   |   864 |    0,17850 | 0,17727 | 0,17536 |               77,7% |     76,7% |
| 2025/26   |   863 |    0,15956 | 0,16088 | 0,15692 |               78,0% |     79,8% |

De kolommen Competitie, Basis en Pro geven de Brier-score (lager is beter). Het 95%-weekinterval voor alle duels is −0,00476 tot −0,00069 tegenover Basis en −0,00409 tot −0,00154 tegenover het competitiegemiddelde. Per competitie is het verschil met Basis in België en Portugal nog onzeker. De toets zegt niets over rendement.

## Werkwijze

1. Dezelfde kenmerken als [M3](README.md), 2016/17 als aanloop, alleen eerdere speeldagen, minstens twintig eerdere duels per ploeg. België met play-offs, zoals de app.
2. Drie kandidaten, getraind tot en met 2020/21: de bestaande opzet op de vijf grote competities, alleen de drie nieuwe, en alle acht samen. De keuze viel op 1.641 duels uit 2021/22 en 2022/23: 0,18034, 0,18070 en 0,18044. De bestaande opzet won, dus zijn er geen nieuwe coëfficiënten nodig.
3. Eén toets van die keuze op 2023/24 tot en met 2025/26. Ter controle geeft hetzelfde script op de vijf grote competities opnieuw 0,16948 op 4.938 duels.

De live berekening gebruikt historie vanaf 2022/23; de toets maximaal vijf seizoenen. De registratie op T−24 uur omvat deze drie competities niet.

## Trainerswissels en ontbrekende spelers

Getest als correctie boven op Pro, met trainer en opstelling per duel uit [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets), acht competities, 98,8% van de duels gekoppeld. Geleerd tot en met 2022/23, getoetst op ongeveer 7.300 duels daarna. **Geen van beide wordt gebruikt.**

| Correctie                                                 | Verschil in Brier met Pro | 95%-weekinterval      |
| --------------------------------------------------------- | ------------------------: | --------------------- |
| Nieuwe trainer, eerste vijf en tien duels                 |                  +0,00012 | −0,00007 tot +0,00031 |
| Basisspelers die niet starten (pas een uur vooraf bekend) |                  −0,00024 | −0,00049 tot +0,00001 |
| Spelers buiten de selectie                                |                  −0,00006 | −0,00022 tot +0,00010 |

- In de eerste vijf duels na een trainerswissel viel Over 1,5 in 76,3% van 4.725 duels, bij 77,4% volgens Pro. In de toetsseizoenen maakte de correctie de voorspelling niet beter.
- In het kwart van de duels waarin het grootste aandeel van recente goals en assists niet in de basis stond, was het 75,4% bij 76,8% volgens Pro. Dat is een aanwijzing, geen bewijs. De reden van afwezigheid (blessure, schorsing, rust) staat niet in deze bestanden.

## Herhalen

```sh
node scripts/m3/extra-leagues.mjs "$ARCHIVE" E0,SP1,I1,D1,F1,B1,N1,P1 > /tmp/rows.json
node scripts/m3/extra-leagues-report.mjs /tmp/rows.json > docs/m3/extra-leagues.json
python scripts/m3/temporary_effects.py /tmp/rows.json docs/m3/extra-leagues.json "$ARCHIVE" "$TRANSFERMARKT"
```
