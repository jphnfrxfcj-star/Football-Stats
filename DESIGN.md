# Matchday · ontwerpsysteem „Petrol B1.2”

Gekozen richting: **zand & zacht petrol** (variant B1.2 van de eigenaar, december 2026).
Rustig, licht en warm, met één diepe petroltint voor structuur en zand als accent.
Voorbeeldschermen staan op het canvas „Matchday UI-voorstel”, pagina _Petrol B1.2_.

## Kleur

| Token                | Waarde    | Rol                                                                           |
| -------------------- | --------- | ----------------------------------------------------------------------------- |
| `--color-ink`        | `#123732` | Donker petrol: tabbalk mobiel, wedstrijdkop, uitgelicht, primaire knop        |
| `--color-primary`    | `#136960` | Petrol: kanspercentages, kansbalken, links, actieve markering, voordeel       |
| `--color-sand`       | `#F1D6A5` | Accent als **vlak**: actieve tab mobiel, combi-knop, eyebrow op donker petrol |
| `--color-canvas`     | `#F5F2EB` | Paginagrond; ook oddvakjes en neutrale pills                                  |
| `--color-surface`    | `#FFFFFF` | Kaarten, zijbalk, tabellen                                                    |
| `--color-tint`       | `#E3EEE9` | Actief menu-item, modelkansvak                                                |
| `--color-tint-row`   | `#EEF4F1` | Geselecteerde rij / rij met voordeel                                          |
| `--color-line`       | `#EBE5D9` | Randen van kaarten, scheiding zijbalk                                         |
| `--color-line-soft`  | `#F0EBE1` | Scheiding tussen rijen                                                        |
| `--color-text`       | `#1F2A27` | Hoofdtekst                                                                    |
| `--color-text-muted` | `#5D655F` | Labels, tabelkoppen, competitienaam (≥ 12 px)                                 |
| `--color-text-soft`  | `#6B726D` | Secundaire metadata, sectielabels in hoofdletters                             |
| `--color-on-ink`     | `#C9D6D1` | Secundaire tekst op donker petrol                                             |
| `--color-negative`   | `#F1D6A5` | Verlies in vormreeks (op zand, tekst `#123732`)                               |

Regels:

- Zand is nooit tekstkleur op wit of crème (te weinig contrast); alleen als vlak, of als tekst op `--color-ink`.
- Petrol `#136960` is de enige kleur voor data-nadruk. Voordeel = petrol-pill met witte tekst; geen voordeel = neutrale pill.
- Donkere vlakken (wedstrijdkop, detailkop, uitgelicht, tabbalk) krijgen altijd het verloop `--gradient-ink`: `linear-gradient(135deg, #2A6A5F 0%, #1A4A43 45%, #123732 100%)`. Nooit effen `#123732` als groot vlak.
- Kansbalk thuis/gelijk/uit op donker: zand / `#6F8A84` / `#3D5F58`; op licht: `#136960` / `#B9C9C3` / zand.
- Mobiel blijft licht: kopteksten en wedstrijdkop op wit; alleen de zwevende tabbalk is donker.
- Clubkleuren alleen in clublogo’s; vlaggen alleen in de competitielijst.
- Tekstcontrast minstens 4,5:1. Grijs voor tekst niet lichter dan `#6B726D` op wit.

## Typografie

Eén familie: **Manrope**, lokaal via `@fontsource-variable/manrope` (de CSP staat alleen `font-src 'self'` toe), gewichten 500, 600, 700, 800.

| Rol          | Grootte  | Gewicht | Opmerking                            |
| ------------ | -------- | ------- | ------------------------------------ |
| Paginatitel  | 32 px    | 800     | letter-spacing −0,03em               |
| Clubnaam kop | 28 px    | 800     | wedstrijdkop                         |
| Sectietitel  | 16–18 px | 800     |                                      |
| Kans (groot) | 24 px    | 800     | in detailvakken                      |
| Kans (rij)   | 17 px    | 800     | petrol                               |
| Body / rij   | 14 px    | 700     | ploegnamen                           |
| Label        | 12 px    | 600–700 | competitie, tabelkop — nooit kleiner |
| Eyebrow      | 11 px    | 700–800 | hoofdletters, letter-spacing 0,12em  |

Getallen gebruiken `font-variant-numeric: tabular-nums`.

## Ruimte, vorm en diepte

- Basis 4 px; gebruikte stappen 4, 8, 12, 14, 16, 20, 24, 28, 36.
- Zijbalk 232 px; inhoud met 36 px marge; detailpaneel minimaal 290 px.
- Radius: 6 px clublogo klein · 10 px knoppen, oddvakjes, selects · 12 px segmentknop · 16 px kaarten · 18 px wedstrijdkop · 22 px zwevende tabbalk · 999 px pills.
- Diepte via vlakken, niet via schaduw. Enige schaduwen: actieve segmentknop `0 1px 3px rgba(18,55,50,.12)` en zwevende tabbalk `0 10px 30px rgba(18,55,50,.3)`.

## Componenten

- **Zijbalk**: wit, logo „M matchday.”, sectielabel OVERZICHT, items Programma · Analyse · Odds · Combi’s · Model; actief = `--color-tint` met `--color-ink` 700. Daaronder COMPETITIES met vlag en aantal; onderaan profiel + taal.
- **Segmentknop (dagen)**: grond `--color-line`, actief wit met schaduw.
- **Competitiefilter (mobiel)**: pills; actief `--color-ink` met witte tekst en aantal.
- **Wedstrijdrij**: tijd 15/700 · competitie 12/600 · twee ploegen met logo 22 px · kans + balk 5 px · odd in vak `--color-canvas` · voordeel · chevron. Rij met voordeel krijgt links een 3 px petrolrand.
- **Detailpaneel**: kop `--gradient-ink` met eyebrow in zand, logo’s 44 px, aftrap 22/800; daaronder modelkans (tint), modelodd en Unibet (canvas), uitleg, „Laatste 10” met balken 6 px, knop „Volledige analyse”.
- **Wedstrijdkop**: `--gradient-ink` (desktop) of wit (mobiel), radius 18, logo’s 60 px, kansbalk thuis/gelijk/uit, tabs met zand onderlijn.
- **Markttabel**: gesorteerd op voordeel; kolommen Markt · Modelkans · Modelodd · Unibet · Voordeel · Historie. Markten zonder prijs achter één link.
- **Knoppen**: primair `--color-ink`/wit; accent `--color-sand`/`--color-ink` (combi toevoegen); secundair wit met `--color-line`-rand.
- **Tabbalk mobiel**: zwevend, `--gradient-ink`, radius 22, actief item zand vlak met `--color-ink` tekst; doelen ≥ 44 px.

## Eén paginataal

- **Paginakop** (`PageHeader`): titel 32/800 (26 op telefoon en tablet), ondertitel 13 px, actie rechts op de titelregel. Onderliggende pagina's krijgen een terugknop boven de titel.
- **Kaart**: radius 16, rand `--color-line`, sectietitel 18/800 in `--color-text`.
- **Dagkeuze**: overal dezelfde dagstrook, ook bij Combi's.
- **Getallen**: komma in het Nederlands, punt in het Engels, altijd twee decimalen voor odds.
- Nieuwe regels voor alle pagina's horen in `src/uniform.css`.

## Breedtes en interactie

- **Telefoon en tablet (tot 1050 px)**: licht, compacte kopregel (logo, modelkeuze, taal), zwevende tabbalk onderaan; op tablet smal (max. 560 px) en gecentreerd. Vanaf 721 px volgt de inhoud de desktopindeling (filters op één regel, odds rechts in de rij, combiformulier in vier kolommen). Onder 400 px toont de kop alleen het M-logo.
- **Keuzelijsten met veel opties** (ploegen) openen op telefoon en tablet als onderblad over de volle breedte; desktop houdt een uitklaplijst. Tabbalklabels 11 px (uitzondering op de 12 px-regel, zoals platform-tabbalken).
- **Desktop (vanaf 1051 px)**: zijbalk; filters op één regel (dagstrip links, chips rechts).
- **Grote donkere vlakken** gebruiken altijd `--gradient-ink`, nooit een vlakke donkere kleur. Mobiel blijft licht; alleen de tabbalk is donker.
- **Wedstrijdrij**: status · ploegen onder elkaar met score per ploeg · (desktop) feiten of odds · chevron. Per competitie gegroepeerd onder een kleine tussenkop.
- **Uitklappen**: chevron rechts die draait, nooit het browserdriehoekje. Uitleg via een ⓘ-knop die een onderblad (telefoon) of venster (desktop) opent.
- **Laden** gebeurt met shimmer-placeholders in de vorm van de echte inhoud (`Shimmer`, `SkeletonFixtureRow` in `src/components/ui.tsx`): programmarijen met odds-strook, analyse- en odds-rijen, de wedstrijdkop met kanskaarten, spotlight- en combikaarten. Eén animatie, stil bij ‘minder beweging’. Knoppen houden hun tekst.
- **Onderbladen** sluiten met ✕, Escape, een tik op de achtergrond of door ze naar beneden te vegen; een gescrolde inhoud scrolt eerst terug naar boven. Zolang een onderblad of venster open is, staat de pagina erachter vast.
- **Hover** alleen binnen `@media (hover: hover)`; touchschermen krijgen geen hover-staat.
- **Formulieren**: labels boven de velden, velden even hoog (44 px), in een witte kaart; op telefoons 16 px tekst in velden tegen inzoomen op iOS.
- Geen zijwaarts schuiven op telefoons; tabellen worden gespiegelde lijsten (thuis | label | uit) in plaats van brede tabellen.

## Iconen en beeld

- Lijniconen 2 px stroke (lucide-stijl), kleur `currentColor`.
- Echte clublogo’s uit `public/clubs` (zie `CREDITS.md`); vlaggen voor competities. Geen foto’s of illustraties.

## Niet doen

- Geen andere verlopen dan `--gradient-ink`, geen glaseffecten, geen extra accentkleuren.
- Geen tekst kleiner dan 12 px behalve eyebrows (11 px, hoofdletters).
- Geen herhaalde disclaimers: één regel per pagina.
