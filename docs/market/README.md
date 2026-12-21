# Marktprijs als vertrekpunt · Over 1,5 en losse weddenschappen 2–3

Proef van 21 december 2026. **Geen onderzochte aanpak was aantoonbaar winstgevend.** Een hoge prijs tegenover het marktgemiddelde versloeg gemiddeld de slotprijs. Bij bet365, bwin en Ladbrokes samen kwam dat zelden voor.

## Opzet

- Over 1,5: FootyStats-archief (zelfde SHA-256 als in [combo-study](../m3/combo-study.md)), 50 competities, januari 2023 tot maart 2026. Bookmaker en peilmoment onbekend. Het model start van de marktkans zonder marge en leert een L2-correctie (100) uit andere marktprijzen en eerdere vorm. Training op alle eerdere duels, toets vanaf juli 2024 in halve seizoenen.
- Losse weddenschappen: Football-Data.co.uk, 18 competities, 2019/20 tot 16 december 2026 ([hashes](football-data.sha256)). 1X2 en Over/Under 2,5, vrijdag tot en met maandag, odds 2–3. Weekendprijzen zijn volgens de bron op vrijdagmiddag verzameld. Toets vanaf 2021/22, training alleen op eerdere seizoenen, L2-straf 200.
- Slotprijs: `AvgC` zonder marge (proportioneel). Pinnacle ontbreekt vanaf 2025/26 grotendeels.
- Intervallen: 4.000 trekkingen van weken. Geen correctie voor het aantal getoonde regels. De seizoenen zijn deels in eerder onderzoek bekeken.
- `Max` is de hoogste prijs in de bron. Beschikbaarheid in België, inzetlimieten en foutprijzen zijn niet gecontroleerd. `Avg` bevat de vergeleken bookmakers zelf ook. Unibet België zit niet afzonderlijk in de bron.

## Hoge prijs per bron

| Bron (1X2, odds 2–3, vr–ma) | Voordeel t.o.v. gemiddelde | Aantal | Rendement | 95% (weken) | T.o.v. eerlijke slotprijs |
|---|---|---:|---:|---|---:|
| Hoogste prijs in de markt | >0% | 2382 | -0.6% | -5.7 tot +4.4 | +1.0% |
| Bookmakers met een Belgisch merk (bet365, bwin, Ladbrokes) | >0% | 143 | -4.4% | -23.5 tot +14.9 | +1.4% |
| Alle genoemde gewone bookmakers | >0% | 433 | -1.1% | -13.3 tot +10.5 | +3.0% |
| Betfair Exchange, vóór commissie | >0% | 1364 | -1.6% | -7.8 tot +4.7 | -0.9% |
| Hoogste prijs in de markt | >2% | 350 | +6.8% | -7.1 tot +20.8 | +4.4% |
| Bookmakers met een Belgisch merk (bet365, bwin, Ladbrokes) | >2% | 29 | – | – | – |
| Alle genoemde gewone bookmakers | >2% | 163 | +3.3% | -18.1 tot +25.2 | +6.2% |
| Betfair Exchange, vóór commissie | >2% | 195 | +10.9% | -7.4 tot +31.5 | -0.8% |
| Hoogste prijs in de markt | >3% | 170 | +18.2% | -2.1 tot +38.6 | +5.2% |
| Bookmakers met een Belgisch merk (bet365, bwin, Ladbrokes) | >3% | 20 | – | – | – |
| Alle genoemde gewone bookmakers | >3% | 118 | +13.9% | -12.8 tot +38.4 | +7.2% |
| Betfair Exchange, vóór commissie | >3% | 54 | +28.6% | -3.1 tot +62.6 | +0.9% |

## Gevolg

1. Geen verdere varianten op vorm, schoten en goals voor dit doel.
2. Unibet België kan gratis tegen `Avg` uit `fixtures.csv` worden gelegd. Dat bestand leest de app al. Het bevat 1X2 en Over/Under 2,5, geen Over 1,5 of BTTS. Prijsmomenten kunnen uren verschillen.
3. Beoordeel daarna tegen `AvgC` uit de seizoensbestanden. Geen echte inzet op basis van deze proef.

## Uitvoer Over 1,5, zonder selectie

```text
(42834, 67) 2023-01-20 18:00:00 2026-03-07 23:00:00 leagues 50 dup 0
{2023: 9627, 2024: 15180, 2025: 15335, 2026: 2692}
O1.5 n 42091 marge mediaan 0.070 blind ROI -0.0495 ± 0.0054
O2.5 n 42747 marge mediaan 0.071 blind ROI -0.0569 ± 0.0090
BTTS n 42617 marge mediaan 0.075 blind ROI -0.0455 ± 0.0086

blind Over 1.5 per oddband
                n     odd    raak     roi      sd   marge      be      ci
ov                                                                       
[1.0, 1.1)    967  1.0703  0.9080 -0.0287  0.3100  0.0841  0.9343  0.0195
[1.1, 1.15)  2853  1.1235  0.8566 -0.0377  0.3940  0.0754  0.8901  0.0145
[1.15, 1.2)  5101  1.1714  0.8124 -0.0484  0.4575  0.0697  0.8537  0.0126
[1.2, 1.25)  7005  1.2161  0.7819 -0.0493  0.5023  0.0697  0.8223  0.0118
[1.25, 1.3)  7424  1.2663  0.7505 -0.0498  0.5480  0.0670  0.7897  0.0125
[1.3, 1.35)  6664  1.3163  0.7219 -0.0499  0.5898  0.0677  0.7597  0.0142
[1.35, 1.4)  4496  1.3658  0.6813 -0.0697  0.6365  0.0686  0.7322  0.0186
[1.4, 1.5)   4773  1.4318  0.6738 -0.0357  0.6714  0.0714  0.6984  0.0190
[1.5, 1.7)   2548  1.5362  0.6052 -0.0714  0.7510  0.0755  0.6510  0.0292
[1.7, 3.0)    233  1.9250  0.5536  0.0499  0.9669  0.0589  0.5195  0.1241
1.15-1.40 32006 raak 0.7494844716615635 ROI -0.05107448603386865 +- 0.0060460761322828705
       size    mean
Date               
2023   7675 -0.0424
2024  11537 -0.0534
2025  10782 -0.0560
2026   2012 -0.0446
['AUSTRALIA 1', 'AUSTRIA 1', 'BELGIUM 1', 'BRAZIL 1', 'BRAZIL 2', 'BRAZIL 3', 'CHILE 1', 'CHINA 1', 'COPA LIBERTADORES', 'CROATIA 1', 'CZECH 1', 'DENMARK 1', 'EGYPT 1', 'ENGLAND 1', 'ENGLAND 2', 'ENGLAND 3', 'ENGLAND 4', 'EUROPA CHAMPIONS LEAGUE', 'FRANCE 1', 'FRANCE 2', 'FRANCE 3', 'GERMANY 1', 'GERMANY 2', 'GERMANY 3', 'GREECE 1', 'ISRAEL 1', 'ITALY 1', 'ITALY 2', 'JAPAN 1', 'JAPAN 2', 'NETHERLANDS 1', 'NETHERLANDS 2', 'NORWAY 1', 'POLAND 1', 'PORTUGAL 1', 'PORTUGAL 2', 'ROMANIA 1', 'SAUDI ARABIA 1', 'SCOTLAND 1', 'SERBIA 1', 'SLOVAKIA 1', 'SLOVENIA 1', 'SOUTH AFRICA 1', 'SOUTH KOREA 1', 'SOUTH KOREA 2', 'SPAIN 1', 'SPAIN 2', 'SWEDEN 1', 'SWITZERLAND 1', 'USA 1']
           size    mean     std
League                         
BELGIUM 1   752 -0.0732  0.5317
ENGLAND 1   777 -0.0121  0.4983
FRANCE 1    705 -0.0461  0.5430
GERMANY 1   555 -0.0090  0.4788
ITALY 1     808 -0.0451  0.5727
SPAIN 1     613 -0.0279  0.5549
```

## Uitvoer Over 1,5, model

```text
bruikbaar 35812 train t/m eerste cut 12909 test 22903 raak 0.7410819543291272
Brier marktprijs 0.18628
alles spelen test -0.0537

 vorm Brier 0.18878 verschil met markt 95% [0.00193 0.00315]
  voordeel >0.00 alle odds n=2225 voorspeld 0.731 raak 0.672 gem odd 1.481 ROI -0.0296 [-0.06   0.001]
  voordeel >0.00 1.15-1.40 n=1002 voorspeld 0.784 raak 0.737 gem odd 1.309 ROI -0.0370 [-0.072 -0.001]
  voordeel >0.03 alle odds n=947 voorspeld 0.725 raak 0.646 gem odd 1.606 ROI -0.0054 [-0.056  0.045]
  voordeel >0.03 1.15-1.40 n=272 voorspeld 0.799 raak 0.750 gem odd 1.318 ROI -0.0122 [-0.079  0.051]
  voordeel >0.05 alle odds n=583 voorspeld 0.719 raak 0.611 gem odd 1.716 ROI -0.0073 [-0.072  0.055]
  voordeel >0.05 1.15-1.40 n=113 voorspeld 0.805 raak 0.752 gem odd 1.330 ROI -0.0011 [-0.11  0.1 ]

 markt+andere markten Brier 0.1861 verschil met markt 95% [-3.9e-04  4.0e-05]
  voordeel >0.00 alle odds n=251 voorspeld 0.666 raak 0.645 gem odd 1.832 ROI 0.0413 [-0.054  0.147]
  voordeel >0.00 1.15-1.40 n=119 voorspeld 0.807 raak 0.773 gem odd 1.254 ROI -0.0324 [-0.115  0.061]
  voordeel >0.03 alle odds n=111 voorspeld 0.499 raak 0.468 gem odd 2.526 ROI 0.0853 [-0.089  0.312]
  voordeel >0.05 alle odds n=94 voorspeld 0.475 raak 0.426 gem odd 2.675 ROI 0.0614 [-0.097  0.277]

 markt+alles Brier 0.18617 verschil met markt 95% [-0.00029  0.0001 ]
  voordeel >0.00 alle odds n=259 voorspeld 0.680 raak 0.656 gem odd 1.797 ROI 0.0293 [-0.064  0.123]
  voordeel >0.00 1.15-1.40 n=119 voorspeld 0.817 raak 0.798 gem odd 1.238 ROI -0.0127 [-0.095  0.07 ]
  voordeel >0.03 alle odds n=107 voorspeld 0.495 raak 0.467 gem odd 2.561 ROI 0.0939 [-0.071  0.347]
  voordeel >0.05 alle odds n=91 voorspeld 0.479 raak 0.429 gem odd 2.669 ROI 0.0549 [-0.091  0.28 ]
grote 5 model dubbels 119 odd 2.11 voorspeld 0.517 raak 0.429 ROI -0.1202 ±0.183
grote 5 markt+alles dubbels 119 odd 2.06 voorspeld 0.439 raak 0.496 ROI 0.0131 ±0.185
alle 50 model dubbels 177 odd 2.12 voorspeld 0.560 raak 0.480 ROI 0.0100 ±0.158
alle 50 markt+alles dubbels 177 odd 2.03 voorspeld 0.469 raak 0.508 ROI 0.0307 ±0.150
```

## Uitvoer losse weddenschappen

```text
48990 2019-07-26 2026-12-16
      B365H  AvgH  PSCH  AvgCH  B365>2.5  Avg>2.5  AvgC>2.5  PC>2.5
ssn                                                                
1920   6022  6029  6029   6038      6022     6029      6038    6028
2021   6780  6813  6805   6815      6773     6812      6815    6798
2122   6764  6775  6775   6776      6761     6775      6776    6771
2223   6698  6708  6708   6709      6699     6708      6709    6693
2324   6702  6706  6707   6707      6701     6706      6707    6687
2425   6587  6589  6589   6589      6587     6589      6589    6573
2526   6542  6554  2614   6554      6542     6554      6554    2607
2627   2768  2770     0   2770      2768     2770      2770       0

Brier test (vrijdagprijs / model / slotprijs)
A 34032 0.187 0.18675 0.18599
D 34032 0.19036 0.19029 0.19016
H 34032 0.21644 0.21613 0.21522
O25 34029 0.24163 0.24161 0.24048
U25 34029 0.24163 0.24161 0.24048

Bet365-prijs, losse 2-3, vr-ma
alles spelen                                   n=48216 wk=247 odd 2.36 raak 0.401 ROI -7.12% [-8.0,-6.2] | tov slot (eerlijk) -6.23% ± 0.06
model voordeel>0.00                            n= 2884 wk=238 odd 2.43 raak 0.412 ROI -2.62% [-6.6,+1.1] | tov slot (eerlijk) -3.78% ± 0.24
model voordeel>0.03                            n=  799 wk=202 odd 2.54 raak 0.401 ROI -1.18% [-8.9,+6.8] | tov slot (eerlijk) -3.31% ± 0.44
model voordeel>0.05                            n=  315 wk=153 odd 2.63 raak 0.356 ROI -8.46% [-20.4,+3.6] | tov slot (eerlijk) -3.19% ± 0.71
model top 3 per weekend, >0                    n=  686 wk=238 odd 2.54 raak 0.383 ROI -5.99% [-15.2,+3.1] | tov slot (eerlijk) -3.30% ± 0.48
model hoogste kans top 3                       n=  741 wk=247 odd 2.02 raak 0.467 ROI -5.71% [-13.0,+1.7] | tov slot (eerlijk) -3.94% ± 0.44
5 grote: model top 3, >0                       n=  540 wk=195 odd 2.46 raak 0.394 ROI -5.45% [-15.8,+5.2] | tov slot (eerlijk) -3.50% ± 0.54
markt-consensus voordeel>0.00                  n=   96 wk= 75 odd 2.63 raak 0.385 ROI -3.53% [-27.9,+22.1] | tov slot (eerlijk) +0.13% ± 1.50
markt-consensus voordeel>0.03 n 7
consensus top 3, >0                            n=   95 wk= 75 odd 2.63 raak 0.389 ROI -2.52% [-27.9,+22.4] | tov slot (eerlijk) +0.20% ± 1.51
{'2122': (32, np.float64(-2.5)), '2223': (26, np.float64(1.0)), '2324': (11, np.float64(2.1)), '2425': (7, np.float64(-27.1)), '2526': (15, np.float64(-9.6)), '2627': (4, np.float64(31.2))}

Beste prijs in de markt (bovengrens, vergt veel accounts)
alles spelen                                   n=48102 wk=247 odd 2.37 raak 0.416 ROI -3.05% [-4.0,-2.1] | tov slot (eerlijk) -2.51% ± 0.06
consensus voordeel>0.00                        n= 3742 wk=230 odd 2.45 raak 0.397 ROI -4.42% [-8.1,-0.6] | tov slot (eerlijk) +0.77% ± 0.24
consensus voordeel>0.03                        n=  247 wk=119 odd 2.50 raak 0.453 ROI +9.54% [-6.6,+27.0] | tov slot (eerlijk) +7.94% ± 1.33
consensus voordeel>0.05                        n=  103 wk= 59 odd 2.47 raak 0.417 ROI +0.39% [-22.1,+25.4] | tov slot (eerlijk) +13.21% ± 2.42
consensus top 3                                n=  650 wk=230 odd 2.52 raak 0.403 ROI -0.29% [-9.0,+8.5] | tov slot (eerlijk) +3.61% ± 0.72
{'2122': (131, np.float64(20.1)), '2223': (135, np.float64(-2.3)), '2324': (129, np.float64(3.6)), '2425': (121, np.float64(-22.4)), '2526': (101, np.float64(2.1)), '2627': (33, np.float64(-14.2))}
model top 3                                    n=  727 wk=245 odd 2.44 raak 0.410 ROI -2.94% [-11.1,+5.8] | tov slot (eerlijk) +0.04% ± 0.66
```

## Herhaling

Zet de seizoensbestanden als `E0-2526.csv` in één map en het FootyStats-bestand als `f.csv` in een andere.

```sh
REPO=$PWD
(cd "$FOOTYSTATS" && python "$REPO/scripts/market/over15_blind.py" && python "$REPO/scripts/market/over15_model.py")
(cd "$ARCHIVE" && python "$REPO/scripts/market/singles.py" && python "$REPO/scripts/market/books.py" .)
```
