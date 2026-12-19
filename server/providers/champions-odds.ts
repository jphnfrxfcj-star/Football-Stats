import { z } from 'zod';
import type { ChampionsMatch, ChampionsPrices } from '../../src/domain/champions';
import { readUnibetFeed, unibetEventSchema } from './unibet';

// Football-Data.org ID -> [Kambi participant ID, en_GB event name].
// Checked against the 19–20 January 2027 pairings, both kickoffs and home/away roles.
// Keep new entrants unpriced until checked; no fuzzy matching or domestic aliases.
const participants: Record<string, [number, string]> = {
  4: [1000000110, 'Borussia Dortmund'],
  5: [1000000114, 'Bayern Munich'],
  10: [1000000107, 'VfB Stuttgart'],
  57: [1000000085, 'Arsenal'],
  58: [1000000045, 'Aston Villa'],
  64: [1000000087, 'Liverpool'],
  65: [1000000139, 'Manchester City'],
  66: [1000000086, 'Manchester United'],
  78: [1000000123, 'Atlético Madrid'],
  81: [1000000160, 'FC Barcelona'],
  86: [1000000125, 'Real Madrid'],
  90: [1000000169, 'Real Betis'],
  94: [1000000285, 'Villarreal'],
  100: [1000000100, 'Roma'],
  108: [1000000101, 'Inter'],
  113: [1000000233, 'Napoli'],
  498: [1000000206, 'Sporting Lisbon'],
  503: [1000000182, 'FC Porto'],
  521: [1000000283, 'Lille'],
  524: [1000000033, 'PSG'],
  546: [1000000157, 'Lens'],
  610: [1000000053, 'Galatasaray'],
  613: [1000000205, 'Fenerbahçe'],
  674: [1000000025, 'PSV Eindhoven'],
  675: [1000000181, 'Feyenoord'],
  721: [1000729828, 'RB Leipzig'],
  851: [1000000199, 'Club Brugge'],
  930: [1000044499, 'Slavia Prague'],
  1887: [1000000197, 'Shakhtar Donetsk'],
  1899: [1000000026, 'AEK Athens'],
  2016: [1000063085, 'LASK'],
  5720: [1000000136, 'Viking Stavanger'],
  5721: [1000040873, 'Bodø/Glimt'],
  7397: [1000057846, 'Como'],
  7509: [1000038791, 'Slovan Bratislava'],
  10233: [1004266177, 'Sabah FK'],
};

const entry = z.object({
  event: unibetEventSchema,
  betOffers: z.array(z.unknown()).optional(),
});
const offer = z.object({
  eventId: z.number().int(),
  criterion: z.object({ id: z.number() }),
  outcomes: z.array(
    z.object({
      id: z.number().int(),
      type: z.string(),
      status: z.string(),
      odds: z.number().int().optional(),
      participantId: z.number().int().optional(),
    }),
  ),
});
const group = 1000093381;
const path = 'listView/football/champions_league/all/all.json';

function eligible(match: ChampionsMatch, now: number) {
  return (
    match.status === 'scheduled' &&
    match.kickoff &&
    Date.parse(match.kickoff) > now &&
    Object.hasOwn(participants, match.homeId) &&
    Object.hasOwn(participants, match.awayId) &&
    match.homeId !== match.awayId
  );
}

export async function fetchChampionsOdds(
  matches: ChampionsMatch[],
): Promise<Record<string, ChampionsPrices>> {
  if (!matches.some((m) => eligible(m, Date.now()))) return {};
  const raw = z.object({ events: z.array(z.unknown()) }).parse(await readUnibetFeed(path));
  const now = Date.now();
  const events = raw.events.flatMap((item) => {
    const parsed = entry.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
  if (raw.events.length && !events.length) throw new Error('Invalid Champions League list');
  const upcoming = events.filter(
    ({ event: e }) =>
      e.groupId === group &&
      e.sport === 'FOOTBALL' &&
      e.state === 'NOT_STARTED' &&
      Date.parse(e.start) > now,
  );
  const prices: Record<string, ChampionsPrices> = {};
  for (const match of matches) {
    if (!eligible(match, now)) continue;
    const [home, homeName] = participants[match.homeId];
    const [away, awayName] = participants[match.awayId];
    const candidates = upcoming.filter(
      ({ event: e }) =>
        e.homeName === homeName &&
        e.awayName === awayName &&
        Math.abs(Date.parse(e.start) - Date.parse(match.kickoff!)) <= 60000,
    );
    if (candidates.length !== 1) continue;
    const { event, betOffers = [] } = candidates[0];
    const fullTime = betOffers.flatMap((item) => {
      const parsed = offer.safeParse(item);
      return parsed.success &&
        parsed.data.eventId === event.id &&
        parsed.data.criterion.id === 1001159858
        ? [parsed.data]
        : [];
    });
    if (fullTime.length !== 1) continue;
    const { outcomes } = fullTime[0];
    if (
      outcomes.length !== 3 ||
      new Set(outcomes.map((o) => o.id)).size !== 3 ||
      outcomes.some((o) => o.status !== 'OPEN' || !o.odds || o.odds <= 1000)
    )
      continue;
    const one = outcomes.find((o) => o.type === 'OT_ONE' && o.participantId === home);
    const cross = outcomes.find((o) => o.type === 'OT_CROSS');
    const two = outcomes.find((o) => o.type === 'OT_TWO' && o.participantId === away);
    if (one?.odds && cross?.odds && two?.odds)
      prices[match.id] = {
        home: one.odds / 1000,
        draw: cross.odds / 1000,
        away: two.odds / 1000,
        observedAt: new Date(now).toISOString(),
      };
  }
  return prices;
}
