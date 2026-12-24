import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  // Keep the deterministic national demo providers, exposing only the live UI.
  await page.route('**/src/components/Dashboard.tsx*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(/\bisDemo\b(?![^\n]*from )/g, 'false'),
    });
  });
});
test('European calendar does not delay domestic fixtures and stays outside demo analysis', async ({
  page,
}) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reads = 0;
  await page.route('**/api/champions-league?*', async (route) => {
    reads++;
    await wait;
    await route.fulfill({
      json: {
        status: 'stale',
        observedAt: '2026-09-11T08:00:00Z',
        matches: [
          {
            id: 'cl1',
            homeId: 'test1',
            awayId: 'test2',
            home: 'Brussel',
            away: 'London',
            phase: 'semifinals',
            leg: 2,
            status: 'finished',
            score: [1, 1],
            extraTime: [2, 2],
            penalties: [4, 3],
          },
        ],
      },
    });
  });
  await page.goto('/');
  const rows = page.locator('.fixture-row:not(.skeleton-row, .champions-row)');
  await expect(rows).toHaveCount(4);
  release();
  const section = page.getByRole('region', { name: 'Champions League' });
  await expect(section).toContainText('Strafschoppen 4–3');
  await expect(section).toContainText('mogelijk verouderd');
  await expect(section.locator('.team-score')).toHaveText(['2', '2']);
  await page.getByLabel('Filter op competitie').selectOption({ label: 'Champions League' });
  await expect(rows).toHaveCount(0);
  await page.locator('.language-control select').selectOption('en');
  await expect(section).toContainText('Semi-final · Second leg');
  await expect(section).toContainText('Penalties 4–3');
  expect(await section.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByLabel('Filter by competition').selectOption('all');
  await expect(rows).toHaveCount(4);
  await page.getByRole('button', { name: 'Match analysis', exact: true }).click();
  const picker = page.getByLabel('Competition to analyse');
  await expect(picker).toBeVisible();
  await expect(picker).not.toContainText('Champions League');
  await expect(section).toHaveCount(0);
  expect(reads).toBe(1);
});
test('CL team filters, short names and independent price snapshots', async ({ page }) => {
  const base = {
    phase: 'league-phase',
    status: 'scheduled',
    kickoff: '2026-09-12T20:00:00Z',
    date: '2026-09-12',
  };
  const rows = [
    {
      ...base,
      id: 'a',
      home: 'Real Madrid CF',
      homeId: '86',
      away: 'FK Shakhtar Donetsk',
      awayId: '1887',
    },
    { ...base, id: 'b', home: 'Arsenal FC', homeId: '57', away: 'Club Brugge KV', awayId: '851' },
    {
      ...base,
      id: 'c',
      home: 'PSV',
      homeId: '674',
      away: 'AS Roma',
      awayId: '100',
      kickoff: '2026-09-12T07:00:00Z',
    },
  ];
  await page.route('**/api/champions-league?*', (route) =>
    route.fulfill({ json: { status: 'ready', matches: rows, observedAt: '2026-09-12T07:50:00Z' } }),
  );
  let reads = 0;
  await page.route('**/api/champions-odds?*', (route) => {
    reads++;
    const prices = { home: 1.55, draw: 3.85, away: 4.15, observedAt: '2026-09-12T07:30:00Z' };
    return route.fulfill({
      json: { a: prices, b: { ...prices, observedAt: '2026-09-12T01:00:00Z' }, c: prices },
    });
  });
  await page.goto('/');
  const section = page.getByRole('region', { name: 'Champions League' });
  const matches = section.locator('.champions-row');
  await expect(matches).toHaveCount(3);
  await expect(matches.nth(0)).toContainText('momentopname');
  await expect(matches.nth(0).locator('.fixture-odd strong')).toHaveText(['1,55', '3,85', '4,15']);
  await expect(matches.nth(0).locator('.home img')).toHaveAttribute('src', '/clubs/es-86.v1.png');
  await expect(matches.nth(0).locator('.away img')).toHaveAttribute('src', '/clubs/cl-493.v1.png');
  await expect(matches.nth(1)).toContainText('Geen odds beschikbaar');
  await expect(matches.nth(2).locator('.fixture-odds')).toHaveCount(0);
  await page.getByLabel('Filter op competitie').selectOption({ label: 'Champions League' });
  await page.getByRole('button', { name: 'Filter op ploeg' }).click();
  await page.getByRole('button', { name: 'Real Madrid', exact: true }).click();
  await expect(matches).toHaveCount(1);
  await expect(matches).not.toContainText('Real Madrid CF');
  await expect(matches).toContainText('Shakhtar Donetsk');
  await page.route('**/api/champions-analysis/a', (route) =>
    route.fulfill({
      json: {
        home: [{ ...rows[0], date: '2025-11-07', score: [2, 1] }],
        away: [],
        meetings: [],
        since: '2022-07-01',
        season: 2026,
      },
    }),
  );
  await matches.scrollIntoViewIfNeeded();
  const top = await matches.evaluate((el) => el.getBoundingClientRect().top);
  await matches.click();
  const dialog = page.getByRole('dialog', { name: /Champions League/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('tab', { name: 'Overzicht' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await dialog.locator('summary').first().click();
  await expect(dialog.locator('li').first()).toContainText('2 – 1');
  for (const name of ['Statistieken', 'Onderling', 'Odds']) {
    const tab = dialog.getByRole('tab', { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await expect(dialog).toContainText('Unibet');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(matches).toBeFocused();
  expect(
    Math.abs(top - (await matches.evaluate((el) => el.getBoundingClientRect().top))),
  ).toBeLessThan(3);
  await matches.click();
  await dialog.getByRole('button', { name: 'Sluiten' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await section.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(reads).toBe(1);
});
