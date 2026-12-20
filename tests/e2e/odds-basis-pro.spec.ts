import { demoMatch } from '../../src/demo/data';
import { analyze } from '../../src/analysis/engine';
import { probabilities } from '../../src/analysis/probability';
import { test, expect } from '@playwright/test';

test.skip(process.env.VITE_DEMO_MODE !== 'false', 'Requires live mode with mocked data.');

test('Odds compares both models and uses the selected one for edge and sorting', async ({
  page,
}) => {
  const generatedAt = '2026-12-20T08:00:00Z';
  await page.clock.setFixedTime(new Date(generatedAt));
  const recent = { successes: 6, total: 10 };
  const match = (id: string, home: string, away: string, probability: number) => ({
    fixture: {
      id,
      home: { name: home },
      away: { name: away },
      league: { name: 'La Liga' },
      kickoff: '2026-12-20T18:00:00Z',
      status: 'scheduled',
    },
    markets: ['over15', 'over25', 'btts', 'home'].map((key) => ({
      key,
      probability,
      confidence: 'Hoog',
      homeRecent: recent,
      awayRecent: recent,
      quotes: [{ bookmaker: 'Unibet België', decimal: 1.5, observedAt: generatedAt }],
    })),
  });
  const board = {
    matches: [
      match('a', 'Getafe', 'Levante', 40),
      match('b', 'Athletic Bilbao', 'Real Madrid', 80),
    ],
    odds: { kind: 'feed', fetchedAt: generatedAt },
    availability: [],
    blockedFixtures: 0,
  };
  // Pro deliberately reverses the order and positive edge.
  const estimates = {
    generatedAt,
    fixtures: {
      a: {
        over15: { probability: 0.91 },
        over25: { probability: 0.77 },
        btts: { probability: 0.72 },
      },
      b: {
        over15: { probability: 0.52 },
        over25: { probability: 0.56 },
        btts: { probability: 0.44 },
      },
    },
  };
  let reads = 0;
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/model-v2/estimates') {
      reads++;
      return route.fulfill({ json: estimates });
    }
    if (path === '/api/odds-board') return route.fulfill({ json: board });
    if (path === '/api/champions-league')
      return route.fulfill({ json: { status: 'ready', matches: [] } });
    return route.fulfill({ json: [] });
  });
  await page.goto('/odds');
  const market = page.getByLabel('Oddsenmarkt');
  const rows = page.locator('button.petrol-odds-row');
  const pro = rows.locator('.model-pair > span:last-child');
  const checkBasis = async () => {
    await expect(rows.locator('.leading')).toHaveText(['80%', '40%']);
    await expect(rows.locator('.petrol-edge')).toHaveText(['+20%', '−40%']);
    await expect(rows.first()).toHaveClass(/positive/);
    await expect(rows.last()).not.toHaveClass(/positive/);
  };
  await expect(pro).toContainText(['56%', '77%']);
  await checkBasis();
  await market.selectOption('over15');
  await expect(pro).toContainText(['52%', '91%']);
  await expect(pro.first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await checkBasis();
  await page.getByRole('radio', { name: 'Basis', exact: true }).click();
  await expect(pro).toContainText(['52%', '91%']);
  await checkBasis();
  await page.getByRole('radio', { name: 'Pro', exact: true }).click();
  await expect(pro).toContainText(['91%', '52%']);
  await expect(rows.locator('.leading')).toHaveText(['91%', '52%']);
  await expect(rows.locator('.petrol-edge')).toHaveText(['+37%', '−22%']);
  await market.selectOption('btts');
  await expect(pro).toContainText(['72%', '44%']);
  await market.selectOption('home');
  await expect(pro).toHaveCount(0);
  await expect(rows.locator('.petrol-prob strong')).toHaveText(['80%', '40%']);
  expect(reads).toBe(1);
});

test('Match analysis compares the three markets and falls back on missing Pro', async ({
  page,
}) => {
  const generatedAt = '2026-12-20T08:00:00Z';
  await page.clock.setFixedTime(new Date(generatedAt));
  const data = demoMatch('demo-2026-12-20-0')!;
  const id = data.fixture.id;
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/analysis'))
      return route.fulfill({
        json: { data, analysis: analyze(data), probabilities: probabilities(data) },
      });
    if (path.endsWith('/estimates'))
      return route.fulfill({
        json: {
          generatedAt,
          fixtures: {
            [id]: {
              over15: { probability: 0.68 },
              over25: { probability: null },
              btts: { probability: 0.47 },
            },
          },
        },
      });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto('/match/' + id);
  const table = page.locator('.match-comparison');
  await expect(table.locator('tbody td:last-child')).toHaveText(['68%', '—', '47%']);
  await page.getByRole('radio', { name: 'Pro', exact: true }).click();
  await expect(table.locator('tbody td:last-child.leading')).toHaveText(['68%', '47%']);
  await expect(table.locator('tbody tr').nth(1).locator('td').first()).toHaveClass('leading');
  expect(await table.evaluate((el) => el.getBoundingClientRect().right <= innerWidth)).toBe(true);
});
