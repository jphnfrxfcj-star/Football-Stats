import { expect, test } from '@playwright/test';

test.skip(
  process.env.VITE_DEMO_MODE !== 'false',
  'Start Vite with VITE_DEMO_MODE=false. All API responses are mocked.',
);
const soon = new Date(Date.now() + 86400000).toISOString();
const past = new Date(Date.now() - 86400000).toISOString();
const match = (id: string, league: string, home: string, away: string, extra = {}) => ({
  id,
  league,
  home,
  away,
  kickoff: soon,
  odd: 1.25,
  market: 0.76,
  pick: false,
  judge: true,
  hit: null,
  ...extra,
});
const weeks = [
  {
    friday: '2027-01-01',
    goals: [
      match('1', 'E0', 'Hull City', 'Leeds United', { kickoff: past, hit: true, pick: true }),
    ],
    prices: [],
    prices2: null,
    bet365: null,
  },
  {
    friday: '2027-01-08',
    goals: [
      match('2', 'D1', 'Borussia Mönchengladbach', 'SC Paderborn 07', { pick: true }),
      match('3', 'B1', 'RAAL La Louvière', 'Sporting de Charleroi', { kickoff: past }),
    ],
    prices: [
      {
        id: '4',
        league: 'E2',
        home: 'Wycombe Wanderers',
        away: 'Peterborough United',
        kickoff: soon,
        side: '>2.5',
        odd: 2.1,
        p: 0.49,
        hit: null,
        value: null,
      },
    ],
    prices2: [],
    bet365: [],
  },
];
for (const [width, language] of [
  [360, 'nl'],
  [820, 'en'],
  [1280, 'nl'],
] as const)
  test(`weekend judgements at ${width}px in ${language}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript((l) => localStorage.setItem('matchday:language', l), language);
    let stored: Record<string, unknown> = { '2027-01-01': { 1: { v: 'ja', at: '' } } };
    const codes = new Set<string>();
    await page.route('**/api/**', (route) => route.fulfill({ json: [] }));
    await page.route('**/friday-report', (route) => route.fulfill({ json: weeks }));
    await page.route('**/proef/oordeel', (route) => {
      codes.add(route.request().headers()['x-proef-code']);
      if (route.request().method() === 'POST') {
        const { friday, id, verdict } = route.request().postDataJSON();
        stored = { ...stored, [friday]: verdict ? { [id]: { v: verdict, at: '' } } : {} };
      }
      return route.fulfill({ json: stored });
    });
    await page.goto('/weekend');
    const row = page.getByRole('group', { name: /Mönchengladbach/ });
    const yes = row.getByRole('button', { name: language === 'nl' ? 'Ja' : 'Yes' });
    await expect(yes).toBeEnabled();
    await expect(yes).toHaveAttribute('aria-pressed', 'false');
    await yes.click();
    await expect(yes).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page
        .getByRole('group', { name: /Charleroi/ })
        .getByRole('button')
        .first(),
    ).toBeDisabled();
    await expect(
      page.getByText(language === 'nl' ? '1 van 2 beoordeeld' : '1 of 2 judged'),
    ).toBeVisible();
    await expect(
      page.getByRole('row', { name: language === 'nl' ? /Jij: ja/ : /You: yes/ }),
    ).toContainText('1/1');
    expect(codes.size).toBe(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    if (process.env.SHOTS) await page.screenshot({ path: `/tmp/fr/w${width}.png`, fullPage: true });
    await page.goto('/weekend#proef=3f2c1b7e-9a4d-4c55-8f0a-1d2e3f4a5b6c');
    await page.reload();
    await expect(yes).toBeEnabled();
    expect(codes.has('3f2c1b7e-9a4d-4c55-8f0a-1d2e3f4a5b6c')).toBe(true);
    expect(new URL(page.url()).hash).toBe('');
  });

test('follow-up page collects every trial and keeps the menu item active', async ({ page }) => {
  await page.route('**/api/**', (route) =>
    route.fulfill({ json: { stalled: true, lastSuccessfulRun: null, coverage: [] } }),
  );
  await page.route('**/friday-report', (route) => route.fulfill({ json: weeks }));
  await page.route('**/weekend-report', (route) => route.fulfill({ status: 500 }));
  await page.route('**/proef/bets', (route) => route.fulfill({ json: [] }));
  await page.route('**/daily-odds-report', (route) =>
    route.fulfill({ json: { days: 3, last: { recordedAt: past, matches: 181 } } }),
  );
  await page.route('**/proef/oordeel', (route) => route.fulfill({ json: {} }));
  await page.goto('/opvolging');
  await expect(page.getByText('Nog geen bets genoteerd.')).toBeVisible();
  await expect(page.getByText(/3 dagen bewaard · laatst .*181 wedstrijden/)).toBeVisible();
  await expect(page.getByText('Nog 1 wedstrijd te beoordelen')).toBeVisible();
  await expect(page.getByText('De registratie is stilgevallen')).toBeVisible();
  await expect(page.getByText('Status kon niet worden geladen.')).toBeVisible();
  await page.getByRole('button', { name: /^Weekendtest/ }).click();
  await expect(page).toHaveURL(/\/weekend$/);
  await expect(
    page.getByRole('button', { name: 'Opvolging', exact: true }).first(),
  ).toHaveAttribute('aria-current', 'page');
  await page.locator('.page-header-back').click();
  await page
    .getByRole('button', { name: /^Ons model/ })
    .last()
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

for (const [width, language] of [
  [360, 'nl'],
  [820, 'en'],
  [1280, 'nl'],
] as const)
  test(`price beta at ${width}px in ${language} waits, filters and explains`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript((l) => localStorage.setItem('matchday:language', l), language);
    await page.route('**/api/**', (route) => route.fulfill({ json: [] }));
    const outcomes = [
      { side: 'H', odd: 2.12, now: 0.478, close: 0.483 },
      { side: 'D', odd: 3.4, now: 0.27, close: 0.262 },
      { side: 'A', odd: 3.7, now: 0.252, close: 0.255 },
    ];
    const matches = [
      ['1', 'E0', 'Manchester United', 'Nottingham Forest', soon, outcomes],
      ['2', 'D1', 'Borussia Mönchengladbach', 'SC Paderborn 07', soon, outcomes.slice(1)],
      ['3', 'E0', 'Hull City', 'Leeds United', past, outcomes],
      ['4', 'E3', 'Crawley Town', 'Gillingham', soon, outcomes],
      ['5', 'P1', 'Sporting Lisbon', 'Vitória Guimarães', soon, outcomes.slice(1)],
    ].map(([id, league, home, away, kickoff, rows]) => ({
      id,
      league,
      home,
      away,
      kickoff,
      outcomes: rows,
    }));
    const unpriced = matches.map((m) => ({
      ...m,
      outcomes: (m.outcomes as object[]).map((o) => ({ ...o, odd: null })),
    }));
    let calls = 0;
    await page.route('**/proef/slotprijs', (route) =>
      route.fulfill({
        json:
          calls++ === 0
            ? { busy: true, data: null }
            : calls < 4
              ? { busy: false, data: { checkedAt: past, matches } }
              : { busy: false, refused: true, data: { checkedAt: past, matches: unpriced } },
      }),
    );
    await page.goto('/slotprijs');
    await expect(page.getByRole('status').last()).toBeVisible();
    const best = page.locator('.friday-picks li');
    await expect(best).toHaveCount(1, { timeout: 15000 });
    await expect(best).toContainText(language === 'nl' ? 'Thuis wint · 2,12' : 'Home win · 2.12');
    await expect(best).toContainText('+2');
    const rows = page.locator('.beta-matches > li');
    await expect(rows).toHaveCount(3);
    const crests = page.locator('.weekend-teams img');
    await expect(crests).toHaveCount(8);
    await expect
      .poll(() =>
        crests.evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0)),
      )
      .toBe(true);
    await page.locator('.beta-filter select').selectOption('all');
    await expect(rows).toHaveCount(4);
    await expect(best).toHaveCount(2);
    await page.locator('.beta-filter select').selectOption('own');
    await rows.first().locator('summary').click();
    await expect(rows.first().getByRole('row')).toHaveCount(4);
    if (process.env.SHOTS)
      await page.screenshot({ path: `/tmp/fr2/beta-${width}.png`, fullPage: true });
    await page.locator('.beta-filter select').selectOption('D1');
    await expect(rows).toHaveCount(1);
    // Without Unibet the chances and the lowest price with value remain.
    calls = 9;
    await page.locator('.page-header .refresh-button').click();
    await page.locator('.beta-filter select').selectOption('own');
    await expect(best).toHaveCount(0);
    await expect(
      page.getByText(language === 'nl' ? 'Vergelijk zelf hieronder' : 'Compare below'),
    ).toBeVisible();
    await expect(rows).toHaveCount(3);
    if (process.env.SHOTS)
      await page.screenshot({ path: `/tmp/fr2/geen-${width}.png`, fullPage: true });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });

test('turns the weekly notification on and off and explains the iPhone step', async ({
  page,
  browser,
}) => {
  await page.route('**/api/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/friday-report', (route) => route.fulfill({ json: weeks }));
  await page.route('**/proef/oordeel', (route) => route.fulfill({ json: {} }));
  const calls: string[] = [];
  await page.route('**/proef/melding', (route) => {
    calls.push(route.request().method());
    return route.request().method() === 'GET'
      ? route.fulfill({ json: { key: 'BA' } })
      : route.fulfill({ status: 204 });
  });
  // The real push service is outside this test; the browser side is replaced.
  await page.addInitScript(() => {
    let current: object | null = null;
    const pushManager = {
      getSubscription: async () => current,
      subscribe: async () =>
        (current = {
          toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: {} }),
          unsubscribe: async () => {
            current = null;
          },
        }),
    };
    const registration = { pushManager };
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        register: async () => registration,
        getRegistration: async () => registration,
        ready: Promise.resolve(registration),
      },
    });
    let permission = 'default';
    Object.defineProperty(window, 'PushManager', { value: class {} });
    Object.defineProperty(window, 'Notification', {
      value: class {
        static get permission() {
          return permission;
        }
        static requestPermission = async () => (permission = 'granted');
      },
    });
  });
  await page.goto('/weekend');
  await page.getByRole('button', { name: 'Zet melding aan' }).click();
  await expect(page.getByText('Je krijgt vrijdag een seintje')).toBeVisible();
  await page.getByRole('button', { name: 'Zet melding uit' }).click();
  await expect(page.getByRole('button', { name: 'Zet melding aan' })).toBeVisible();
  expect(calls).toEqual(['GET', 'POST', 'DELETE']);

  // A code from another device can be pasted, because a home screen app opens no links.
  await page.getByRole('button', { name: 'Link van een ander toestel plakken' }).click();
  const field = page.getByLabel('Link van een ander toestel', { exact: true });
  await field.fill('onzin');
  await page.getByRole('button', { name: 'Gebruik' }).click();
  await expect(page.getByText('Dit is geen geldige link')).toBeVisible();
  await field.fill('https://x/weekend#proef=3f2c1b7e-9a4d-4c55-8f0a-1d2e3f4a5b6c');
  await page.getByRole('button', { name: 'Gebruik' }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('matchday:proef-code')))
    .toBe('3f2c1b7e-9a4d-4c55-8f0a-1d2e3f4a5b6c');

  const phone = await browser.newPage({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Safari/604.1',
    viewport: { width: 390, height: 844 },
  });
  await phone.addInitScript(() => {
    delete (window as { PushManager?: unknown }).PushManager;
  });
  await phone.route('**/friday-report', (route) => route.fulfill({ json: weeks }));
  await phone.route('**/proef/oordeel', (route) => route.fulfill({ json: {} }));
  await phone.goto('http://localhost:5173/weekend');
  await expect(phone.getByText(/Zet Matchday eerst op je beginscherm/)).toBeVisible();
  if (process.env.SHOTS) await phone.screenshot({ path: '/tmp/lg/push.png', fullPage: true });
  await phone.close();
});
