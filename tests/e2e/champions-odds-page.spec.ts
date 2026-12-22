import { test, expect } from '@playwright/test';

test('Odds separates CL prices from model markets and keeps distant CL dates', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-19T08:00:00Z'));
  // Keep the domestic demo board, and activate CL reads only on the Odds page.
  await page.route('**/src/components/OddsPage.tsx*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(/\bisDemo\b(?![^\n]*from )/g, 'false'),
    });
  });
  await page.route('**/api/champions-league?*', (route) => {
    const date = new URL(route.request().url()).searchParams.get('date');
    const match = {
      date,
      id: '575292',
      kickoff: date + 'T20:00:00Z',
      status: 'scheduled',
      phase: 'league-phase',
      homeId: '86',
      home: 'Real Madrid CF',
      awayId: '57',
      away: 'Arsenal FC',
    };
    return route.fulfill({
      json: {
        status: 'ready',
        observedAt: '2026-12-19T07:50:00Z',
        matches:
          date === '2027-01-21' ? [] : [match, { ...match, id: '575293', status: 'finished' }],
      },
    });
  });
  await page.route('**/api/champions-odds?*', (route) =>
    route.fulfill({
      json: {
        '575292': { home: 1.55, draw: 3.85, away: 4.15, observedAt: '2026-12-19T07:55:00Z' },
      },
    }),
  );
  await page.route('**/api/champions-analysis/575292', (route) =>
    route.fulfill({
      json: { home: [], away: [], meetings: [], since: '2022-07-01', season: 2026 },
    }),
  );
  await page.goto('/odds');
  const matches = page.locator('.champions-row');
  const domestic = page.locator('.petrol-odds-row');
  await expect(domestic).toHaveCount(4);
  await expect(matches).toHaveCount(1);
  await page.locator('.petrol-chips button', { hasText: 'Champions League' }).click();
  await expect(domestic).toHaveCount(0);
  await expect(page.getByLabel('Oddsenmarkt')).toHaveCount(0);
  await expect(matches.locator('.fixture-odd strong')).toHaveText(['1,55', '3,85', '4,15']);
  await matches.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('tab', { name: 'Odds', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.locator('.petrol-chips button', { hasText: 'Alle' }).click();
  await expect(domestic).toHaveCount(4);
  const calendar = page.getByLabel('Kies een andere dag');
  await calendar.fill('2027-01-19');
  await expect(calendar).toHaveValue('2027-01-19');
  await expect(matches).toHaveCount(1);
  await expect(domestic).toHaveCount(0);
  await expect(page.locator('.petrol-odds-layout')).toHaveCount(0);
  await calendar.fill('2027-01-21');
  await expect(matches).toHaveCount(0);
  await expect(
    page.getByText('Geen komende Champions League-wedstrijden op deze dag.'),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
