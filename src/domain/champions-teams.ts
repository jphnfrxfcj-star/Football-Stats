import { championsLogos } from './champions-logos';
import type { Team } from './models';
import { clubLogo } from './club-assets';

// Football-Data.org CL 2026/27. Asset keys refer only to existing local crests.
// Never infer a national competition ID from a European team's display name.
const clubs = new Map<string, [string, string?]>([
  ['1887', ['Shakhtar Donetsk']],
  ['86', ['Real Madrid']],
  ['65', ['Manchester City']],
  ['498', ['Sporting CP']],
  ['7509', ['Slovan Bratislava']],
  ['108', ['Inter']],
  ['81', ['Barcelona']],
  ['7397', ['Como']],
  ['78', ['Atlético Madrid', 'Atletico Madrid']],
  ['613', ['Fenerbahçe']],
  ['524', ['PSG']],
  ['610', ['Galatasaray']],
  ['64', ['Liverpool']],
  ['546', ['Lens']],
  ['57', ['Arsenal']],
  ['10233', ['Sabah']],
  ['5', ['Bayern München', 'Bayern Munich']],
  ['90', ['Real Betis', 'Betis']],
  ['851', ['Club Brugge']],
  ['5721', ['Bodø/Glimt']],
  ['4', ['Borussia Dortmund']],
  ['1899', ['AEK Athens']],
  ['930', ['Slavia Praha']],
  ['58', ['Aston Villa']],
  ['100', ['Roma']],
  ['521', ['Lille']],
  ['2016', ['LASK']],
  ['503', ['Porto']],
  ['94', ['Villarreal']],
  ['66', ['Manchester United']],
  ['674', ['PSV']],
  ['10', ['Stuttgart']],
  ['675', ['Feyenoord']],
  ['721', ['RB Leipzig']],
  ['113', ['Napoli']],
  ['5720', ['Viking']],
]);

export function championTeam(id: string | null, fullName: string): Team {
  const [name, asset] = clubs.get(id ?? '') ?? [fullName];
  const parts = name.split(/[\s/]+/);
  const initials = parts.length > 1 ? parts.map((p) => p[0]).join('') : name.slice(0, 2);
  return {
    id: 'cl:' + (id ?? fullName),
    name,
    shortName: initials.slice(0, 3).toUpperCase(),
    logo: id && clubs.has(id) ? (championsLogos[id] ?? clubLogo(asset ?? name)) : null,
    color: '#225d54',
    refs: id ? [{ provider: 'football-data-org', externalId: id }] : [],
  };
}
