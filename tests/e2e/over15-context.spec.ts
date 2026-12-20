import { test, expect } from '@playwright/test';

test('Over 1.5 context uses its own ten-match sample in both languages', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  await page.goto('/match/demo-2026-09-12-0');
  const table = page.getByRole('table', { name: 'Over 1.5 · Wie maakte de goals?' });
  await expect(table).toBeVisible();
  const overs = await table.locator('tbody tr').nth(0).locator('td').allTextContents();
  const byOpponent = await table.locator('tbody tr').nth(1).locator('td').allTextContents();
  for (const [index, over] of overs.entries()) {
    expect(over).toMatch(/^\d+\/10$/);
    const hits = Number(over.split('/')[0]);
    if (hits) expect(byOpponent[index].split('/')[1]).toBe(String(hits));
    else expect(byOpponent[index]).toBe('—');
  }
  await page.locator('#form').getByRole('button', { name: 'Laatste 20', exact: true }).click();
  await expect(table.locator('tbody tr').first().locator('td')).toHaveText(overs);
  await page.locator('.language-control select').selectOption('en');
  const english = page.getByRole('table', { name: 'Over 1.5 · Who scored?' });
  await expect(english).toBeVisible();
  expect(await english.evaluate((el) => el.scrollWidth <= el.parentElement!.clientWidth)).toBe(
    true,
  );
});
