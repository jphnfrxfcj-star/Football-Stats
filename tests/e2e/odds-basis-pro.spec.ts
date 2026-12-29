import { demoMatch } from '../../src/demo/data';
import { analyze } from '../../src/analysis/engine';
import { probabilities } from '../../src/analysis/probability';
import { competitionLeague } from '../../src/domain/competitions';
import { test, expect } from '@playwright/test';

test.skip(process.env.VITE_DEMO_MODE !== 'false', 'Requires live mode with mocked data.');

test('Odds shows one probability and uses the selected model for edge and sorting', async ({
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
        btts: { probability: null },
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
  const chance = rows.locator('.petrol-prob strong');
  const heading = page.locator('.petrol-odds-head > span').nth(2);
  const checkBasis = async () => {
    await expect(chance).toHaveText(['80%', '40%']);
    await expect(rows.locator('.petrol-edge')).toHaveText(['+20%', '−40%']);
    await expect(rows.first()).toHaveClass(/positive/);
    await expect(rows.last()).not.toHaveClass(/positive/);
  };
  await expect(heading).toHaveText('Basis');
  await checkBasis();
  await market.selectOption('over15');
  await checkBasis();
  expect(reads).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('radio', { name: 'Pro', exact: true }).click();
  await expect(heading).toHaveText('Pro');
  await expect(chance).toHaveText(['91%', '52%']);
  await expect(rows.locator('.petrol-edge')).toHaveText(['+37%', '−22%']);
  await market.selectOption('btts');
  await expect(chance).toHaveText(['80%', '72%']);
  await expect(rows.first().locator('.petrol-prob small')).toHaveText('Basis');
  await expect(rows.last().locator('.petrol-prob small')).toHaveCount(0);
  await market.selectOption('home');
  await expect(heading).toHaveText('Basis');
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

for (const width of [360, 1280])
  test(`Match analysis follows the chosen model at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const generatedAt = '2026-12-20T08:00:00Z';
    await page.clock.setFixedTime(new Date(generatedAt));
    const data = demoMatch('demo-2026-12-20-0')!;
    data.fixture.league = competitionLeague('E0');
    const id = data.fixture.id;
    const basis = probabilities(data);
    const share = (key: string) => `${basis.find((p) => p.key === key)!.value!.toFixed(0)}%`;
    const { home, away, kickoff } = data.fixture;
    let answer = () => {};
    let fixtures: object = {
      [id]: {
        over15: { probability: 0.68, variant: 'over15-blend-v1' },
        over25: { probability: 0.41, variant: 'shots' },
        btts: { probability: null },
      },
    };
    await page.route('**/proef/**', (route) => route.fulfill({ status: 404, json: {} }));
    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/analysis'))
        return route.fulfill({
          json: { data, analysis: analyze(data), probabilities: basis },
        });
      if (path.endsWith('/odds'))
        return route.fulfill({
          json: {
            source: '',
            kind: 'feed',
            fetchedAt: generatedAt,
            message: '',
            quotes: ['home', 'over15', 'over25', 'btts'].map((market) => ({
              home: home.name,
              away: away.name,
              date: kickoff.slice(0, 10),
              kickoff,
              market,
              decimal: 2,
              bookmaker: 'Unibet België',
              updatedAt: null,
              observedAt: generatedAt,
            })),
          },
        });
      if (path.endsWith('/estimates')) {
        await new Promise<void>((resolve) => (answer = resolve));
        return route.fulfill({ json: { generatedAt, fixtures } });
      }
      return route.fulfill({ status: 404, json: {} });
    });
    const cards = page.locator('.probability-card');
    const heading = page.locator('.market-list-head > span').nth(1);
    const row = (name: string) => page.locator('.market-item', { hasText: name }).first();
    const model = (name: string) => row(name).locator('.market-item-model');
    await page.goto('/match/' + id);

    // Basis: nothing waits for Pro and no market needs a label.
    await expect(cards.nth(3).locator('strong')).toHaveText(share('over25'));
    await expect(cards.nth(3)).toContainText('vertrouwen');
    await expect(heading).toHaveText('Basis');
    await expect(model('Over 2.5')).toHaveText(share('over25'));
    await expect(page.locator('.market-item-model small')).toHaveCount(0);

    // Pro: only the markets that Pro covers wait; a wrong number never appears first.
    await page.getByRole('radio', { name: 'Pro', exact: true }).click();
    answer();
    await page.reload();
    await expect(cards.nth(0).locator('strong')).toHaveText(share('home'));
    await expect(cards.nth(3).locator('strong .shimmer')).toBeVisible();
    await expect(model('Over 2.5').locator('.shimmer')).toBeVisible();
    answer();
    await expect(cards.nth(3).locator('strong')).toHaveText('41%');
    await expect(cards.nth(3).locator('.confidence')).toHaveText('Pro');
    await expect(cards.nth(4).locator('strong')).toHaveText(share('btts'));
    await expect(cards.nth(4).locator('.confidence')).toHaveText(/^Basis · \w+ vertrouwen$/);
    await expect(heading).toHaveText('Pro');
    await expect(model('Over 1.5')).toHaveText('68%');
    await expect(model('Over 2.5')).toHaveText('41%');
    await expect(model('Beide teams scoren')).toHaveText(share('btts') + 'Basis');
    await expect(model('Thuis wint')).toHaveText(share('home') + 'Basis');
    const heights = await page
      .locator('.market-item > summary')
      .evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().height)));
    // Names stay on one line at the wide size, so every row has the same height there.
    if (width === 1280) expect(new Set(heights).size).toBe(1);
    // The difference with the price belongs to the same chance.
    await row('Over 2.5').locator('summary').first().click();
    await expect(row('Over 2.5').locator('dl')).toContainText('-9,0 pp');
    await expect(row('Over 2.5').locator('dt').nth(1)).toHaveText('Pro');
    await cards.nth(3).click();
    const explanation = page.locator('.explanation');
    await expect(explanation.locator('strong')).toHaveText('Over 2.5 · 41% (Pro)');
    await expect(explanation).toContainText('schoten op doel');
    await expect(explanation).toContainText(`Basis geeft ${share('over25')}.`);
    await expect(explanation).not.toContainText('Beta');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (process.env.SHOTS) {
      await page.locator('#probabilities').screenshot({ path: `/tmp/lg/kansen-${width}.png` });
      await page.locator('.market-list').screenshot({ path: `/tmp/lg/oddstabel-${width}.png` });
    }

    // A match without any Pro estimate is all Basis, with one line instead of five labels.
    fixtures = {};
    await page.reload();
    await expect(cards.nth(0).locator('strong')).toHaveText(share('home'));
    await expect(cards.nth(3).locator('strong .shimmer')).toBeVisible();
    answer();
    await expect(cards.nth(3).locator('strong')).toHaveText(share('over25'));
    await expect(page.getByText('Pro heeft hier geen schatting; je ziet Basis.')).toBeVisible();
    await expect(cards.nth(3).locator('.confidence')).not.toContainText('Basis');
    await expect(heading).toHaveText('Basis');
    await expect(page.locator('.market-item-model small')).toHaveCount(0);
  });

test('Belgium only waits for the Over 1.5 estimate', async ({ page }) => {
  const generatedAt = '2026-12-20T08:00:00Z';
  await page.clock.setFixedTime(new Date(generatedAt));
  await page.addInitScript(() => localStorage.setItem('matchday:model', 'v2'));
  const data = demoMatch('demo-2026-12-20-0')!;
  data.fixture.league = competitionLeague('B1');
  let answer!: () => void;
  const gate = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/analysis'))
      return route.fulfill({
        json: { data, analysis: analyze(data), probabilities: probabilities(data) },
      });
    if (path.endsWith('/estimates')) {
      await gate;
      return route.fulfill({
        json: {
          modelHash: 'x',
          generatedAt,
          markets: ['btts', 'over25', 'over15'],
          fixtures: {
            [data.fixture.id]: {
              over15: {
                probability: 0.61,
                current: 0.7,
                league: 0.76,
                variant: 'over15-blend-v1',
                missing: [],
                abstainReason: null,
              },
            },
          },
        },
      });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto('/match/' + data.fixture.id);
  await expect(page.locator('.probability-card strong').nth(3)).toHaveText(/^\d+%$/);
  // Over 2.5 has no Pro in this league, so it shows Basis at once.
  answer();
  await expect(page.getByText('61%').first()).toBeVisible();
  await expect(page.getByText('Pro heeft hier geen schatting; je ziet Basis.')).toHaveCount(0);
});
