/**
 * Unibet names per competition, mapped to the exact Football-Data.co.uk names.
 * Reviewed names only. An unknown name is skipped and listed in the registration.
 * The names of D2, SP2, F2, T1 and part of G1/P1 were not in the feed when this was
 * written (winter break); check `unmapped` in the first registrations.
 */
export const feeds: Record<string, { path: string; group: number }> = {
  E0: { path: 'england/premier_league', group: 1000094985 },
  E1: { path: 'england/the_championship', group: 1000094981 },
  E2: { path: 'england/league_one', group: 1000094982 },
  E3: { path: 'england/league_two', group: 1000094987 },
  SC0: { path: 'scotland/scottish_premiership', group: 1000095047 },
  D1: { path: 'germany/bundesliga', group: 1000094994 },
  D2: { path: 'germany/2__bundesliga', group: 1000094993 },
  SP1: { path: 'spain/la_liga', group: 1000095049 },
  SP2: { path: 'spain/la_liga_2', group: 1000094708 },
  I1: { path: 'italy/serie_a', group: 1000095001 },
  I2: { path: 'italy/serie_b', group: 1000095002 },
  F1: { path: 'france/ligue_1', group: 1000094991 },
  F2: { path: 'france/ligue_2', group: 1000094568 },
  N1: { path: 'netherlands/eredivisie', group: 1000094980 },
  B1: { path: 'belgium/jupiler_pro_league', group: 1000094965 },
  P1: { path: 'portugal/primeira_liga', group: 1000095042 },
  T1: { path: 'turkey/super_lig', group: 1000095062 },
  G1: { path: 'greece/super_league', group: 1000094996 },
};

// "Football-Data name=Unibet name|other name"; a bare entry has the same name in both.
const clubs: Record<string, string> = {
  E0: "Arsenal,Aston Villa,Bournemouth,Brentford,Brighton,Chelsea,Coventry=Coventry City,Crystal Palace,Everton,Fulham,Hull=Hull City,Ipswich=Ipswich Town,Leeds=Leeds United,Liverpool,Man City=Manchester City,Man United=Manchester United,Newcastle=Newcastle United,Nott'm Forest=Nottingham Forest,Sunderland,Tottenham",
  E1: 'Birmingham,Blackburn=Blackburn Rovers,Bolton,Bristol City,Burnley,Cardiff=Cardiff City,Charlton=Charlton Athletic,Derby=Derby County,Lincoln=Lincoln City,Middlesbrough,Millwall,Norwich=Norwich City,Portsmouth,Preston=Preston North End,QPR=Queens Park Rangers,Sheffield United,Southampton,Stoke=Stoke City,Swansea=Swansea City,Watford,West Brom=West Bromwich,West Ham,Wolves,Wrexham',
  E2: 'AFC Wimbledon,Barnsley,Blackpool,Bradford=Bradford City,Bromley=Bromley FC,Burton=Burton Albion,Cambridge=Cambridge United,Doncaster=Doncaster Rovers,Huddersfield=Huddersfield Town,Leicester=Leicester City,Leyton Orient,Luton=Luton Town,Mansfield=Mansfield Town,Milton Keynes Dons,Notts County,Oxford=Oxford United,Peterboro=Peterborough United,Plymouth=Plymouth Argyle,Reading,Sheffield Weds=Sheffield Wednesday,Stevenage=Stevenage FC,Stockport=Stockport County,Wigan=Wigan Athletic,Wycombe=Wycombe Wanderers',
  E3: 'Accrington=Accrington Stanley,Barnet,Bristol Rvs=Bristol Rovers,Cheltenham,Chesterfield,Colchester=Colchester United,Crawley Town,Crewe=Crewe Alexandra,Exeter,Fleetwood Town,Gillingham,Grimsby=Grimsby Town,Newport County,Northampton=Northampton Town,Oldham=Oldham Athletic,Port Vale,Rochdale,Rotherham=Rotherham United,Salford=Salford City FC,Shrewsbury=Shrewsbury Town,Swindon=Swindon Town,Tranmere=Tranmere Rovers,Walsall,York=York City',
  SC0: 'Aberdeen,Celtic,Dundee=Dundee FC,Dundee United,Falkirk,Hearts,Hibernian,Kilmarnock,Motherwell,Rangers=Rangers FC,St Johnstone,St Mirren',
  D1: "Augsburg=FC Augsburg,Bayern Munich,Dortmund=Borussia Dortmund,Ein Frankfurt=Eintracht Frankfurt,Elversberg,FC Koln=1. FC Köln,Freiburg=SC Freiburg,Hamburg=Hamburger SV,Hoffenheim=TSG Hoffenheim,Leverkusen=Bayer Leverkusen,M'gladbach=Borussia Mönchengladbach,Mainz=Mainz 05,Paderborn=SC Paderborn 07,RB Leipzig,Schalke 04=FC Schalke 04,Stuttgart=VfB Stuttgart,Union Berlin=1. FC Union Berlin,Werder Bremen",
  D2: 'Bielefeld=Arminia Bielefeld,Bochum=VfL Bochum,Braunschweig=Eintracht Braunschweig,Cottbus=Energie Cottbus|FC Energie Cottbus,Darmstadt=SV Darmstadt 98|Darmstadt 98,Dresden=Dynamo Dresden|SG Dynamo Dresden,Greuther Furth=SpVgg Greuther Fürth|Greuther Fürth,Hannover=Hannover 96,Heidenheim=1. FC Heidenheim|1. FC Heidenheim 1846|FC Heidenheim,Hertha=Hertha BSC|Hertha Berlin,Holstein Kiel,Kaiserslautern=1. FC Kaiserslautern,Karlsruhe=Karlsruher SC,Magdeburg=1. FC Magdeburg,Nurnberg=1. FC Nürnberg,Osnabruck=VfL Osnabrück,St Pauli=FC St. Pauli|St. Pauli,Wolfsburg=VfL Wolfsburg',
  SP1: 'Alaves,Ath Bilbao=Athletic Bilbao,Ath Madrid=Atlético Madrid,Barcelona=FC Barcelona,Betis=Real Betis,Celta=Celta Vigo,Elche,Espanol=Espanyol,Getafe,La Coruna=Deportivo A Coruña,Levante,Malaga=Málaga,Osasuna,Real Madrid,Santander=Racing Santander,Sevilla,Sociedad=Real Sociedad,Valencia,Vallecano=Rayo Vallecano,Villarreal',
  SP2: 'Albacete,Almeria=Almería|UD Almería,Andorra=FC Andorra,Burgos=Burgos CF,Cadiz=Cádiz|Cádiz CF,Castellon=Castellón|CD Castellón,Celta B=Celta Fortuna|Celta Vigo B|Celta de Vigo B,Ceuta=AD Ceuta|AD Ceuta FC,Cordoba=Córdoba|Córdoba CF,Eibar=SD Eibar,Eldense=CD Eldense,Girona=Girona FC,Granada=Granada CF,Las Palmas=UD Las Palmas,Leganes=Leganés|CD Leganés,Mallorca=RCD Mallorca,Oviedo=Real Oviedo,Sabadell=CE Sabadell,Sociedad B=Real Sociedad B,Sp Gijon=Sporting Gijón|Sporting de Gijón,Tenerife=CD Tenerife,Valladolid=Real Valladolid',
  I1: 'Atalanta,Bologna,Cagliari,Como,Fiorentina,Frosinone,Genoa,Inter,Juventus,Lazio,Lecce,Milan=AC Milan,Monza,Napoli,Parma,Roma,Sassuolo,Torino,Udinese,Venezia',
  I2: 'Arezzo,Ascoli,Avellino,Benevento,Carrarese,Catanzaro,Cesena,Cremonese,Empoli,Juve Stabia,Mantova,Modena,Padova,Palermo,Pisa,Sampdoria,Sudtirol=Südtirol,Verona=Hellas Verona,Vicenza,Virtus Entella',
  F1: 'Angers,Auxerre,Brest,Le Havre,Le Mans,Lens,Lille,Lorient,Lyon,Marseille,Monaco=AS Monaco,Nice,Paris FC,Paris SG=PSG,Rennes,Strasbourg,Toulouse,Troyes',
  F2: 'Annecy=FC Annecy,Boulogne=US Boulogne|Boulogne-sur-Mer,Clermont=Clermont Foot|Clermont Foot 63,Dijon=Dijon FCO,Dunkerque=USL Dunkerque,Grenoble=Grenoble Foot 38|Grenoble Foot,Guingamp=EA Guingamp,Laval=Stade Lavallois|Stade Laval,Metz=FC Metz,Montpellier=Montpellier HSC,Nancy=AS Nancy|Nancy-Lorraine|AS Nancy-Lorraine,Nantes=FC Nantes,Pau FC=Pau,Red Star=Red Star FC|Red Star 93,Reims=Stade de Reims,Rodez=Rodez AF,Sochaux=FC Sochaux|FC Sochaux-Montbéliard,St Etienne=Saint-Étienne|Saint-Etienne|AS Saint-Étienne|St Étienne',
  N1: 'AZ Alkmaar,Ajax,Cambuur=Cambuur Leeuwarden,Den Haag=ADO Den Haag,Excelsior=Excelsior Rotterdam,Feyenoord,For Sittard=Fortuna Sittard,Go Ahead Eagles,Groningen=FC Groningen,Heerenveen=SC Heerenveen,Nijmegen=NEC Nijmegen,PSV Eindhoven,Sparta Rotterdam,Telstar=SC Telstar,Twente=FC Twente,Utrecht=FC Utrecht,Willem II,Zwolle=PEC Zwolle',
  B1: 'Anderlecht,Antwerp=Royal Antwerp FC,Beveren=SK Beveren,Cercle Brugge,Charleroi=Sporting de Charleroi,Club Brugge,Genk=KRC Genk,Gent=KAA Gent,Kortrijk,Lommel SK,Mechelen=KV Mechelen,Oud-Heverlee Leuven=OH Leuven,RAAL La Louviere=RAAL La Louvière,St Truiden=Sint-Truiden,St. Gilloise=Union Saint-Gilloise,Standard=Standard de Liège,Waregem=Zulte Waregem,Westerlo',
  P1: 'Academico Viseu=Académico Viseu,Alverca=FC Alverca,Arouca,Benfica=SL Benfica,Casa Pia,Estoril,Estrela=CF Estrela,Famalicao=Famalicão,Gil Vicente,Guimaraes=Vitória Guimarães|Vitória de Guimarães|Vitória SC,Maritimo=Marítimo Funchal,Moreirense=Moreirense FC,Nacional=Nacional Madeira,Porto=FC Porto,Rio Ave=Rio Ave FC,Santa Clara,Sp Braga=S.C. Braga,Sp Lisbon=Sporting Lisbon',
  T1: 'Alanyaspor,Amedspor=Amed SK|Amed SFK,Besiktas=Beşiktaş,Buyuksehyr=Başakşehir|İstanbul Başakşehir|Istanbul Basaksehir,Corum=Çorum FK|Corum FK,Erzurumspor=Erzurumspor FK|BB Erzurumspor,Eyupspor=Eyüpspor,Fenerbahce=Fenerbahçe,Galatasaray,Gaziantep=Gaziantep FK|Gazişehir Gaziantep,Genclerbirligi=Gençlerbirliği,Goztep=Göztepe,Kasimpasa=Kasımpaşa,Kocaelispor,Konyaspor,Rizespor=Çaykur Rizespor,Samsunspor,Trabzonspor',
  G1: 'AEK=AEK Athens,Aris=Aris Thessaloniki|Aris Saloniki,Asteras Tripolis=Asteras Tripoli|Asteras Aktor,Atromitos=Atromitos Athens|Atromitos FC,Iraklis=Iraklis Thessaloniki|Iraklis 1908,Kalamata=Kalamata FC,Kifisia=Kifisia FC|AE Kifisia,Levadeiakos=Levadiakos|APO Levadiakos,OFI Crete=OFI|OFI Kreta,Olympiakos=Olympiakos Piraeus,PAOK=PAOK Thessaloniki|PAOK Saloniki,Panathinaikos,Panetolikos,Volos NFC=Volos|Volos NPS',
};
const plain = (name: string) =>
  name
    .replaceAll('ı', 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
const lookup = new Map<string, string>();
for (const [league, list] of Object.entries(clubs))
  for (const item of list.split(',')) {
    const [name, others = ''] = item.split('=');
    for (const alias of [name, ...others.split('|')].filter(Boolean))
      lookup.set(league + ':' + plain(alias), name);
  }
export const clubName = (league: string, unibet: string) =>
  lookup.get(league + ':' + plain(unibet)) ?? null;
export const clubNames = (league: string) =>
  clubs[league].split(',').map((item) => item.split('=')[0]);
