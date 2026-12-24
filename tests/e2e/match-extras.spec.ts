import { expect, test, type Page } from '@playwright/test';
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

async function mockMatch(page: Page) {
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
}

for (const width of [360, 1280])
  test(`match page shows the closing price at ${width}px only when known`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let matches = [match];
    await mockMatch(page);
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

for (const width of [360, 820, 1280])
  test(`notes a bet from the match page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const settled = {
      id: 'oud',
      at: kickoff,
      stake: 10,
      legs: [
        {
          league: 'N1',
          home: 'AZ',
          away: 'Go Ahead Eagles',
          kickoff: '2026-12-20T13:30:00.000Z',
          side: '>1.5',
          odd: 1.25,
          hit: true,
          close: 0.82,
        },
        {
          league: 'D1',
          home: 'Borussia Monchengladbach',
          away: 'Paderborn',
          kickoff: '2026-12-20T14:30:00.000Z',
          side: 'H',
          odd: 2.1,
          hit: false,
          close: 0.45,
        },
      ],
    };
    let bets: object[] = [settled];
    await mockMatch(page);
    await page.route('**/proef/slotprijs?voor=analyse', (route) =>
      route.fulfill({ json: { busy: false, data: { checkedAt: kickoff, matches: [] } } }),
    );
    await page.route('**/proef/bets**', (route) => {
      const request = route.request();
      if (request.method() === 'POST')
        bets = [...bets, { id: 'nieuw', at: kickoff, ...request.postDataJSON() }];
      if (request.method() === 'DELETE') bets = bets.slice(0, 1);
      return route.fulfill({ json: bets });
    });
    await page.goto('/match/' + id);
    await page.locator('.market-item > summary').filter({ hasText: 'Thuis wint' }).click();
    await page.getByRole('button', { name: 'Noteer als bet' }).first().click();
    await expect(page).toHaveURL(/\/bets$/);
    const odd = page.getByLabel('Thuis wint');
    await expect(odd).toHaveValue('2,60');
    const save = page.getByRole('button', { name: 'Bewaar bet' });
    await odd.fill('2,');
    await expect(odd).toHaveValue('2,');
    await odd.fill('x');
    await expect(save).toBeDisabled();
    await odd.fill('2,65');
    await page.getByLabel('Inzet in euro (mag leeg)').fill('12,5');
    if (process.env.SHOTS)
      await page.screenshot({ path: `/tmp/lg/bets-${width}.png`, fullPage: true });
    await save.click();
    const rows = page.locator('.beta-matches > li');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('Thuis wint · 2,65');
    await expect(rows.first()).toContainText('12,50');
    await expect(save).toHaveCount(0);
    await rows.last().locator('summary').click();
    await expect(rows.last()).toContainText('Slot 1,22 · +2,5%');
    await expect(page.getByRole('row', { name: /Over 1.5/ })).toContainText('1/1');
    if (process.env.SHOTS)
      await page.screenshot({ path: `/tmp/lg/bets2-${width}.png`, fullPage: true });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await rows.first().locator('summary').click();
    await rows.first().getByRole('button', { name: 'Verwijder bet' }).click();
    await rows.first().getByRole('button', { name: 'Tik nog eens om te verwijderen' }).click();
    await expect(rows).toHaveCount(1);
  });
