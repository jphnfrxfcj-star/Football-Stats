import type { Config, Context } from '@netlify/functions';
import past from '../../server/data/past-seasons.json';
import { serverConfig } from '../../server/config';
import { MultiLeagueProvider, multiNamespace } from '../../server/providers/multi-league';
import { downloadSource, type SourceDocument } from '../../server/providers/free-football';
import { Repository } from '../../server/repositories/supabase';
import { FootballService } from '../../server/service';
import { unpackMarketHistory, type MarketHistory } from '../../server/market-history';
import { getOdds } from '../../server/providers/odds';
import { buildMarkets } from '../../src/analysis/combinations';
import { isUpcoming } from '../../src/analysis/recap';
import { analyze } from '../../src/analysis/engine';
import { probabilities } from '../../src/analysis/probability';
import { analysisWeights } from '../../src/analysis/config';
import type { Fixture } from '../../src/domain/models';

// Tijdelijk meetpunt, niet samenvoegen.
export const config: Config = { region: 'dub', path: ['/meet/snel/:id', '/meet/combi/:date'] };
const history = past as Record<string, string>;
let repo: Repository | undefined;
const docs = new Map<string, { at: number; value: Promise<SourceDocument> }>();
export default async (request: Request, context: Context) => {
  const start = performance.now();
  const marks: string[] = [];
  const mark = (name: string) => marks.push(`${name};dur=${(performance.now() - start).toFixed(0)}`);
  const conf = serverConfig();
  repo ??= new Repository(conf.supabaseUrl, conf.supabaseKey);
  const db = repo;
  const { id, date } = context.params;
  const limit = Promise.all([db.rateLimit('read:meting', 600, 60), db.rateLimit('global:api', 300, 60)]);
  let body: unknown;
  if (date) {
    const scope = multiNamespace(conf.season);
    const days = Array.from({ length: 8 }, (_, i) =>
      new Date(Date.parse(date) + i * 86400000).toISOString().slice(0, 10),
    );
    const keys = days.map((d) => `${scope}:markets-data:v5:${d}:1`);
    await Promise.all([limit, db.preloadProviderCache(keys)]);
    mark('dagen_gelezen');
    const packs = await Promise.all(keys.map((k) => db.cached<MarketHistory>(k)));
    const matches = packs.flatMap((p) => (p ? unpackMarketHistory(p) : []));
    marks.push(`dagen;desc="${packs.filter(Boolean).length}"`);
    const service = new FootballService({ name: 'free-football' } as never, db);
    const odds = await getOdds(service, undefined, matches.map((m) => m.fixture).filter((f) => isUpcoming(f)));
    mark('odds');
    body = buildMarkets(matches, odds, 10, Date.now(), 80);
    mark('berekend');
  } else {
    const read = (url: string) => {
      const known = history[url];
      if (known) return Promise.resolve({ text: known, fetchedAt: '2026-07-01T00:00:00.000Z' });
      const old = docs.get(url);
      if (old && Date.now() - old.at < 300000) return old.value;
      const value = db
        .cached<SourceDocument>(`free-football:source:v1:${url}`)
        .then((doc) => doc ?? downloadSource(url));
      docs.set(url, { at: Date.now(), value });
      return value;
    };
    const provider = new MultiLeagueProvider(conf.season, read);
    const saved = await db.fixture(id);
    mark('wedstrijd');
    const day = (saved as Fixture | null)?.sourceDate ?? '';
    const [home] = id.replace(/^free-fixture-\d{4}-/, '').split('-vs-');
    const league = (provider as unknown as { forTeam: (s: string) => { previewRange: (d: string, n: number) => Promise<import('../../src/domain/models').MatchData[]> } }).forTeam(home);
    const rows = await league.previewRange(day, 1);
    mark('historie');
    await limit;
    const data = rows.find((r) => r.fixture.id === id);
    if (!data) return new Response('geen', { status: 404 });
    const analysis = analyze(data);
    body = { data, analysis, probabilities: probabilities(data, analysis) };
    marks.push(`versie;desc="${analysisWeights.version}"`);
    mark('berekend');
  }
  const text = JSON.stringify(body);
  mark('total');
  return new Response(text, {
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'server-timing': marks.join(', '),
      'x-regio': process.env.AWS_REGION ?? '?',
    },
  });
};
