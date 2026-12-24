import { expect, test } from '@playwright/test';
import { analyze } from '../../src/analysis/engine';
import { probabilities } from '../../src/analysis/probability';
import { demoMatch } from '../../src/demo/data';
import { competitionLeague } from '../../src/domain/competitions';

test.skip(
  process.env.VITE_DEMO_MODE !== 'false',
  'Start Vite with VITE_DEMO_MODE=false. All API responses are mocked.',
);
const kickoff = new Date(Date.now() + 86400000).toISOString();
const id = 'free-fixture-2026-hull-vs-leeds';
const demo = demoMatch('demo-2026-09-18-0')!;
const data = {
  ...demo,
  source: 'live',
  fixture: {
    ...demo.fixture,
    id,
    kickoff,
    status: 'scheduled',
    league: competitionLeague('E0'),
    home: { ...demo.fixture.home, name: 'Hull' },
    away: { ...demo.fixture.away, name: 'Leeds' },
  },
};
const analysis = analyze(demo);
const match = {
  id: 'E0|x|Hull',
  league: 'E0',
  home: 'Hull City',
  away: 'Leeds United',
  kickoff,
  outcomes: [
    { side: 'H', odd: null, now: 0.378, close: 0.392 },
    { side: 'D', odd: null, now: 0.27, close: 0.262 },
    { side: '<2.5', odd: null, now: 0.5, close: 0.49 },
  ],
};

for (const width of [360, 1280])
  test(`match page shows the closing price at ${width}px only when known`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let matches = [match];
    await page.route('**/api/**', (route) => route.fulfill({ json: [] }));
    await page.route('**/api/match/*/analysis', (route) =>
      route.fulfill({ json: { data, analysis, probabilities: probabilities(demo, analysis) } }),
    );
    await page.route('**/api/match/*/odds', (route) =>
      route.fulfill({
        json: {
          source: '',
          kind: 'feed',
          fetchedAt: kickoff,
          message: '',
          quotes: [
            ['home', 2.6],
            ['draw', 3.4],
          ].map(([market, decimal]) => ({
            home: 'Hull',
            away: 'Leeds',
            date: kickoff.slice(0, 10),
            kickoff,
            market,
            decimal,
            bookmaker: 'Unibet België',
            updatedAt: null,
          })),
        },
      }),
    );
    await page.route('**/proef/slotprijs?voor=analyse', (route) =>
      route.fulfill({ json: { busy: false, data: { checkedAt: kickoff, matches } } }),
    );
    await page.goto('/match/' + id);
    const block = page.locator('.closing-prices');
    await expect(block.getByRole('row')).toHaveCount(4);
    await expect(block.getByRole('row', { name: /Thuis wint/ })).toHaveText(
      'Thuis wint37,8%39,2%2,552,60',
    );
    await expect(block.locator('.positive')).toHaveCount(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    if (process.env.SHOTS) {
      await block.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `/tmp/lg/closing-${width}.png` });
    }
    matches = [];
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Odds versus statistiek' })).toBeVisible();
    await expect(block).toHaveCount(0);
  });
