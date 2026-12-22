import { test, expect } from '@playwright/test';

test('Analyse selects CL clubs, opens the shared dialog and clears filters on a different day', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  // Enable the CL view while retaining deterministic demo data for national fixtures.
  await page.route('**/src/components/MatchPicker.tsx*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(/\bisDemo\b(?![^\n]*from )/g, 'false'),
    });
  });
  const base = {
    phase: 'league-phase',
    status: 'scheduled',
    date: '2026-09-12',
    kickoff: '2026-09-12T19:00:00Z',
  };
  const matches = [
    {
      ...base,
      id: '210',
      home: 'Real Madrid CF',
      homeId: '86',
      away: 'Club Brugge KV',
      awayId: '851',
    },
    { ...base, id: '211', home: 'Arsenal FC', homeId: '57', away: 'PSV', awayId: '674' },
  ];
  await page.route('**/api/champions-league?*', (route) =>
    route.fulfill({
      json: {
        status: 'ready',
        observedAt: '2026-09-12T07:59:00Z',
        matches:
          new URL(route.request().url()).searchParams.get('date') === base.date ? matches : [],
      },
    }),
  );
  let priceReads = 0;
  await page.route('**/api/champions-odds?*', (route) => {
    priceReads++;
    return route.fulfill({
      json: { 210: { home: 1.55, draw: 3.85, away: 4.15, observedAt: '2026-09-12T07:59:00Z' } },
    });
  });
  await page.route('**/api/champions-analysis/210', (route) =>
    route.fulfill({
      json: { home: [], away: [], meetings: [], since: '2022-07-01', season: 2026 },
    }),
  );
  await page.goto('/analyse');
  const league = page.getByLabel('Competitie voor analyse');
  const team = page.getByRole('button', { name: 'Ploeg voor analyse' });
  const cl = page.getByRole('region', { name: 'Champions League' });
  const national = page.locator('.match-picker-row:not(.skeleton-row)');
  await expect(national).toHaveCount(4);
  await expect(cl.locator('.champions-row')).toHaveCount(2);
  const border = (el: Element) => getComputedStyle(el).borderBottom;
  const domesticBorder = await national.first().evaluate(border);
  expect(domesticBorder).toMatch(/^1px solid /);
  expect(await cl.locator('.champions-row').first().evaluate(border)).toBe(domesticBorder);

  await league.selectOption({ label: 'Champions League' });
  await expect(national).toHaveCount(0);
  await expect(page.locator('.match-insights')).toHaveCount(0);
  await expect(page.locator('.program-empty')).toHaveCount(0);
  await team.click();
  await page.getByRole('button', { name: 'Club Brugge', exact: true }).click();
  const row = cl.locator('.champions-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Real Madrid');
  await expect(row).toContainText('1,55');
  await row.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('tab', { name: 'Overzicht' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(league).toHaveValue('uefa.champions');
  await expect(team).toContainText('Club Brugge');
  await expect(page).toHaveURL(/\/analyse$/);
  await page.getByLabel('Analysedatum').fill('2026-09-13');
  await expect(team).toContainText('Alle ploegen');
  await expect(league).toHaveValue('');
  await expect(cl).toHaveCount(0);
  await expect(league).not.toContainText('Champions League');
  await expect(national).toHaveCount(4);
  expect(priceReads).toBe(1);
});
