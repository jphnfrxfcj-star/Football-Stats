import { test, expect } from '@playwright/test';

test('European calendar does not delay domestic fixtures and stays outside analysis', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  // Keep the deterministic national demo providers, exposing only the live UI.
  await page.route('**/src/components/Dashboard.tsx*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(/\bisDemo\b(?![^\n]*from )/g, 'false'),
    });
  });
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
  const rows = page.locator('.fixture-row:not(.skeleton-row)');
  await expect(rows).toHaveCount(4);
  release();
  const section = page.getByRole('region', { name: 'Champions League' });
  await expect(section).toContainText('Strafschoppen 4–3');
  await expect(section).toContainText('mogelijk verouderd');
  await expect(section).toContainText('2 – 2');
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
