import { test, expect } from '@playwright/test';

test('sources and source notes sit behind one info button on the match page', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.locator('.fixture-row').first().click();
  await expect(page).toHaveURL(/\/match\//);
  const hero = page.locator('.match-hero');
  await expect(hero).toBeVisible();
  // No loose source boxes between the tabs and the analysis.
  await expect(page.locator('.demo-note', { hasText: 'Bronnen:' })).toHaveCount(0);
  // Crests carry no short code next to the logo.
  await expect(hero.locator('.team-badge img')).toHaveCount(2);
  await expect(hero.locator('.team-badge > span')).toHaveCount(0);
  await page.screenshot({ path: `/tmp/match-${info.project.name}.png` });
  await hero.getByRole('button', { name: 'Bronnen en opmerkingen' }).click();
  const sheet = page.getByRole('dialog', { name: 'Bronnen en opmerkingen' });
  await expect(sheet.locator('.match-sources p').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/match-sheet-${info.project.name}.png` });
});
