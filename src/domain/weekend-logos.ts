import { clubLogo } from './club-assets';
import { canonicalClubName } from './club-names';
import { clubName } from './weekend-clubs';

/**
 * Crests of clubs outside the competitions on the match pages: "Football-Data name=ESPN
 * team id". Reviewed one by one; source and rights notice: public/clubs/CREDITS.md.
 */
const ids: Record<string, string> = {
  N1: 'AZ Alkmaar=140,Ajax=139,Cambuur=3736,Den Haag=2726,Excelsior=2566,Feyenoord=cl-142,For Sittard=143,Go Ahead Eagles=3706,Groningen=145,Heerenveen=146,Nijmegen=147,PSV Eindhoven=cl-148,Sparta Rotterdam=151,Telstar=3735,Twente=152,Utrecht=153,Willem II=156,Zwolle=2565',
  P1: 'Academico Viseu=21607,Alverca=21613,Arouca=15784,Benfica=1929,Casa Pia=21581,Estoril=12216,Estrela=21610,Famalicao=12698,Gil Vicente=3699,Guimaraes=5309,Maritimo=552,Moreirense=3696,Nacional=3472,Porto=cl-437,Rio Ave=3822,Santa Clara=12215,Sp Braga=2994,Sp Lisbon=cl-2250',
  E1: 'Birmingham=392,Blackburn=365,Bolton=358,Bristol City=333,Cardiff=347,Charlton=372,Derby=374,Lincoln=314,Middlesbrough=369,Millwall=391,Portsmouth=385,Preston=394,QPR=334,Stoke=336,Swansea=318,Wrexham=352',
  E2: 'AFC Wimbledon=3802,Barnsley=397,Blackpool=346,Bradford=387,Bromley=3129,Burton=2567,Cambridge=351,Doncaster=279,Huddersfield=335,Leyton Orient=309,Mansfield=304,Milton Keynes Dons=390,Notts County=340,Oxford=311,Peterboro=342,Plymouth=307,Reading=338,Sheffield Weds=399,Stevenage=285,Stockport=400,Wigan=350,Wycombe=344',
  E3: 'Accrington=2731,Barnet=280,Bristol Rvs=308,Cheltenham=320,Chesterfield=343,Colchester=339,Crawley Town=2594,Crewe=396,Exeter=324,Fleetwood Town=3891,Gillingham=389,Grimsby=386,Newport County=635,Northampton=353,Oldham=332,Port Vale=348,Rochdale=303,Rotherham=402,Salford=4703,Shrewsbury=302,Swindon=341,Tranmere=345,Walsall=401,York=315',
  SC0: 'Aberdeen=263,Celtic=256,Dundee=261,Dundee United=264,Falkirk=254,Hearts=262,Hibernian=258,Kilmarnock=260,Motherwell=266,Rangers=257,St Johnstone=267,St Mirren=250',
  D2: 'Bielefeld=2506,Bochum=121,Braunschweig=3067,Cottbus=123,Darmstadt=3812,Dresden=7017,Greuther Furth=3070,Hannover=2428,Heidenheim=6418,Hertha=129,Holstein Kiel=7884,Kaiserslautern=130,Karlsruhe=4471,Magdeburg=10382,Nurnberg=269,Osnabruck=7013,St Pauli=270,Wolfsburg=138',
  SP2: 'Albacete=2737,Almeria=6832,Andorra=20179,Burgos=12597,Cadiz=3842,Castellon=4438,Celta B=131858,Ceuta=5404,Cordoba=8447,Eibar=3752,Eldense=7320,Girona=9812,Granada=3747,Las Palmas=98,Leganes=17534,Mallorca=84,Oviedo=92,Sabadell=11487,Sociedad B=20983,Sp Gijon=3788,Tenerife=245,Valladolid=95',
  I2: 'Arezzo=3345,Ascoli=3346,Avellino=4055,Benevento=4059,Carrarese=3988,Catanzaro=3257,Cesena=3337,Cremonese=4050,Empoli=2574,Juve Stabia=3975,Mantova=3991,Modena=2573,Padova=3952,Palermo=2923,Pisa=3956,Sampdoria=2734,Sudtirol=11139,Verona=119,Vicenza=120,Virtus Entella=11137',
  F2: 'Annecy=18066,Boulogne=7869,Clermont=3171,Dijon=3170,Dunkerque=7732,Grenoble=6994,Guingamp=171,Laval=3266,Metz=177,Montpellier=274,Nancy=3267,Nantes=165,Pau FC=10678,Red Star=11884,Reims=3243,Rodez=7719,Sochaux=272,St Etienne=178',
  T1: 'Alanyaspor=9078,Amedspor=132335,Besiktas=1895,Buyuksehyr=7914,Corum=132334,Erzurumspor=19267,Eyupspor=20729,Fenerbahce=cl-436,Galatasaray=cl-432,Gaziantep=20070,Genclerbirligi=996,Goztep=789,Kasimpasa=6870,Kocaelispor=995,Konyaspor=7648,Rizespor=7656,Samsunspor=11429,Trabzonspor=997',
  G1: 'AEK=cl-887,Aris=11553,Asteras Tripolis=8354,Atromitos=6790,Iraklis=2575,Kalamata=132429,Kifisia=21969,Levadeiakos=5276,OFI Crete=1010,Olympiakos=435,PAOK=605,Panathinaikos=443,Panetolikos=11431,Volos NFC=20043',
};
const files = new Map(
  Object.entries(ids).flatMap(([league, list]) =>
    list.split(',').map((item) => {
      const [name, id] = item.split('=');
      return [`${league}:${name}`, `/clubs/${id.startsWith('cl-') ? id : `espn-${id}`}.v1.png`];
    }),
  ),
);
/** Takes a Unibet or Football-Data name; null when the club is unknown. */
export function weekendLogo(league: string, name: string): string | null {
  const club = clubName(league, name);
  if (!club) return null;
  const file = files.get(`${league}:${club}`);
  if (file) return file;
  const known = canonicalClubName(club);
  return known && clubLogo(known);
}
