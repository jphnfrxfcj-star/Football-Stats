import { test, expect, type Page } from '@playwright/test';

const go = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const active = (page: Page, scope: string) =>
  page.locator(`${scope} .day-strip button[aria-pressed="true"]`);

test('one chosen day is shared by Wedstrijden, Matchanalyse and Odds & kansen', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  await page.goto('/');
  // Wedstrijden → tomorrow; the other pages follow.
  await page.locator('.day-strip button', { hasText: 'zo 13' }).click();
  await expect(active(page, '.filters')).toContainText('13');
  await go(page, 'Matchanalyse');
  await expect(page).toHaveURL(/\/analyse$/);
  await expect(active(page, '.match-picker-controls')).toContainText('13');
  await go(page, 'Odds & kansen');
  await expect(active(page, '.odds-days')).toContainText('13');
  // Odds → a later day; Wedstrijden follows.
  await page.getByLabel('Kies een andere dag').fill('2026-09-16');
  await expect(active(page, '.odds-days')).toContainText('16');
  await go(page, 'Wedstrijden');
  await expect(active(page, '.filters:not(.odds-days):not(.match-picker-controls)')).toContainText(
    '16',
  );
  // A past day on Wedstrijden: Odds shows today, Matchanalyse keeps the past day.
  await page.getByLabel('Wedstrijddatum').fill('2026-09-10');
  await go(page, 'Odds & kansen');
  await expect(active(page, '.odds-days')).toContainText('12');
  await go(page, 'Matchanalyse');
  await expect(active(page, '.match-picker-controls')).toContainText('10');
  // A reload starts at today again.
  await page.reload();
  await expect(active(page, '.match-picker-controls')).toContainText('12');
});
