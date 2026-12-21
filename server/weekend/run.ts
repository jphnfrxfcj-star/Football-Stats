import { getStore } from '@netlify/blobs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Fixture } from '../../src/domain/models';
import type { OddsSnapshot } from '../../src/domain/spotlight';
import { fixtureQuotes } from '../../src/analysis/combinations';
import { fixtureDivision } from '../../src/domain/competitions';
import { serverConfig } from '../config';
import { Repository } from '../repositories/supabase';
import { FootballService } from '../service';
import { FreeFootballProvider, downloadSource } from '../providers/free-football';
import { unibetOdds } from '../providers/unibet';
import { divisions, historyBefore, markets, predict, version, type Market } from './model';

const local = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Brussels',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export function windowAt(now: number) {
  const stamp = local.format(now);
  const date = stamp.slice(0, 10);
  const weekday = new Date(date).getUTCDay();
  if (stamp.slice(11, 13) !== '12' || Number(stamp.slice(14, 16)) >= 15) return null;
  if (weekday === 5) return { friday: date, mode: 'register' } as const;
  if (weekday === 2) return { friday: shift(date, -4), mode: 'settle' } as const;
  return null;
}
export function token(secret: string, day: string, mode: string) {
  return createHmac('sha256', secret)
    .update(version + day + mode)
    .digest('hex');
}
export function valid(header: string | null, expected: string) {
  const supplied = Buffer.from(header ?? ''),
    wanted = Buffer.from('Bearer ' + expected);
  return supplied.length === wanted.length && timingSafeEqual(supplied, wanted);
}
type Leg = {
  id: string;
  division: string;
  home: string;
  away: string;
  kickoff: string;
  market: Market;
  p: number;
  odd: number;
  observedAt: string;
  eventId?: string;
  outcomeId?: string;
};
export function choose(legs: Leg[], w17: boolean) {
  const pairs = [];
  for (const [i, a] of legs.entries())
    for (const b of legs.slice(i + 1)) {
      if (a.id === b.id || [a.home, a.away].some((id) => id === b.home || id === b.away)) continue;
      if (w17 && (a.division === b.division || a.market !== 'over15' || b.market !== 'over15'))
        continue;
      const odd = (Math.round(a.odd * 1000) * Math.round(b.odd * 1000)) / 1e6;
      if (odd >= 2 && odd <= 4) pairs.push({ legs: [a, b], odd, p: a.p * b.p });
    }
  pairs.sort((a, b) => b.p - a.p || b.odd - a.odd);
  const first = pairs[0];
  if (!first) return [];
  const second = pairs.find((t) => t.legs.every((l) => first.legs.every((f) => f.id !== l.id)));
  return second ? [first, second] : [first];
}

export function snapshot(
  friday: string,
  fixtures: Fixture[],
  histories: Map<string, ReturnType<typeof historyBefore>>,
  odds: OddsSnapshot,
  now: number,
) {
  const legs: Leg[] = [];
  const audit = fixtures.map((f) => {
    const division = fixtureDivision(f);
    const p = predict(division, histories.get(division)!, f);
    const quotes = fixtureQuotes(f, odds);
    const status = markets.map((market) => {
      const prices = quotes.filter(
        (q) =>
          q.market === market &&
          q.bookmaker === 'Unibet België' &&
          q.kickoff &&
          Date.parse(q.kickoff) === Date.parse(f.kickoff),
      );
      if (prices.length !== 1) return prices.length ? 'ambiguous' : 'missing';
      const q = prices[0];
      const age = now - Date.parse(q.observedAt ?? '');
      if (!q.observedAt || !Number.isFinite(age) || age < 0 || age > 300000) return 'stale';
      if (q.decimal < 1.1 || q.decimal > 4) return 'price-range';
      if (!p) return 'short-history';
      legs.push({
        id: f.id,
        division,
        home: f.home.id,
        away: f.away.id,
        kickoff: f.kickoff,
        market,
        p: p[market],
        odd: q.decimal,
        observedAt: q.observedAt,
        eventId: q.eventId,
        outcomeId: q.outcomeId,
      });
      return 'eligible';
    });
    return {
      id: f.id,
      home: f.home.name,
      away: f.away.name,
      division,
      kickoff: f.kickoff,
      p,
      status,
    };
  });
  return {
    friday,
    version,
    recordedAt: new Date(now).toISOString(),
    markets,
    audit,
    legs,
    W17: choose(legs, true),
    W10: choose(legs, false),
  };
}

type Snapshot = ReturnType<typeof snapshot>;
export function settle(tickets: Snapshot['W17'], results: Fixture[]) {
  return tickets.map((t) => {
    const outcomes = t.legs.map((l) => {
      const matches = results.filter(
        (f) =>
          f.id === l.id &&
          f.home.id === l.home &&
          f.away.id === l.away &&
          Date.parse(f.kickoff) === Date.parse(l.kickoff),
      );
      const f = matches[0];
      if (
        matches.length !== 1 ||
        f.status !== 'finished' ||
        f.homeGoals === null ||
        f.awayGoals === null
      )
        return null;
      return {
        home: f.homeGoals,
        away: f.awayGoals,
        hit:
          l.market === 'btts'
            ? f.homeGoals > 0 && f.awayGoals > 0
            : f.homeGoals + f.awayGoals >= (l.market === 'over15' ? 2 : 3),
      };
    });
    return {
      outcomes,
      net: outcomes.includes(null) ? null : outcomes.every((o) => o?.hit) ? t.odd - 1 : -1,
    };
  });
}

export async function runWeekend(
  slot: NonNullable<ReturnType<typeof windowAt>>,
  deployContext: string,
) {
  const { friday, mode } = slot;
  const name = deployContext === 'production' ? 'matchday-weekend-v1' : 'matchday-weekend-test';
  const store = getStore({ name, consistency: 'strong' });
  const key = friday + '/snapshot';
  const existing = (await store.get(key, { type: 'json' })) as Snapshot | null;
  if (mode === 'register' && existing) return;
  const config = serverConfig();
  const repo = new Repository(config.supabaseUrl, config.supabaseKey);
  const service = new FootballService(new FreeFootballProvider(config.season), repo);
  const providers = divisions.map(
    (d) =>
      new FreeFootballProvider(
        config.season,
        (url, ttl) =>
          service.cached('free-football:source:v1:' + url, ttl, () => downloadSource(url)),
        d,
      ),
  );
  if (mode === 'settle') {
    if (!existing) {
      await store.setJSON(friday + '/missed', { friday, version }, { onlyIfNew: true });
      return;
    }
    const results = (await Promise.all(providers.map((p) => p.seasonFixtures()))).flat();
    const report = {
      checkedAt: new Date().toISOString(),
      W17: settle(existing.W17, results),
      W10: settle(existing.W10, results),
    };
    await store.setJSON(friday + '/results', report, { onlyIfNew: true });
    return;
  }
  const histories = new Map<string, ReturnType<typeof historyBefore>>();
  const fixtures: Fixture[] = [];
  for (const [i, provider] of providers.entries()) {
    const rows = await provider.modelHistory(2022);
    histories.set(divisions[i], historyBefore(rows, friday));
    fixtures.push(
      ...rows.filter(
        (f) =>
          f.status === 'scheduled' &&
          f.kickoffKnown &&
          Date.parse(f.kickoff) > Date.now() &&
          local.format(Date.parse(f.kickoff)).slice(0, 10) >= friday &&
          local.format(Date.parse(f.kickoff)).slice(0, 10) <= shift(friday, 3),
      ),
    );
  }
  fixtures.sort((a, b) => a.kickoff.localeCompare(b.kickoff) || a.id.localeCompare(b.id));
  const odds = await unibetOdds(service, fixtures);
  const now = Date.now();
  if (windowAt(now)?.friday !== friday || fixtures.some((f) => Date.parse(f.kickoff) <= now))
    throw Error('Weekend observation expired');
  const record = snapshot(friday, fixtures, histories, odds, now);
  await store.setJSON(key, record, { onlyIfNew: true });
  console.log(
    'Weekend snapshot',
    friday,
    fixtures.length,
    record.legs.length,
    record.W17.length,
    record.W10.length,
  );
}
