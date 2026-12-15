import { test, expect } from '@playwright/test';

test('only the visible overview follows date changes until another screen opens', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  let apiPath = '';
  page.on('request', (request) => {
    if (/\/src\/api\.ts(?:\?|$)/.test(request.url())) apiPath = request.url();
  });
  const go = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const day = page.locator('input[type=date]').first();
  await page.goto('/');
  await go('Matchanalyse');
  await expect(page.locator('.match-picker-row:not(.skeleton-row)')).toHaveCount(4);
  await go('Odds & kansen');
  const odds = page.locator('.petrol-odds-row:not(.skeleton-row)');
  await expect(odds).toHaveCount(4);
  await page.getByLabel('Oddsenmarkt').selectOption('home');
  await page.evaluate(async (path) => {
    const { api } = await import(path);
    const calls: string[] = [];
    Object.assign(window, { dayReads: calls });
    for (const key of ['fixtures', 'program', 'oddsBoard', 'spotlight']) {
      const original = api[key];
      api[key] = (...args: unknown[]) => {
        calls.push(key + ':' + args[0]);
        return original(...args);
      };
    }
  }, apiPath);
  const reads = () => page.evaluate(() => (window as unknown as { dayReads: string[] }).dayReads);
  await day.fill('2026-09-13');
  await expect(odds).toHaveCount(4);
  await expect.poll(reads).toEqual(['oddsBoard:2026-09-13']);
  await go('Matchanalyse');
  await expect(day).toHaveValue('2026-09-13');
  await day.fill('2026-09-14');
  await expect(page.locator('.match-picker-row:not(.skeleton-row)')).toHaveCount(4);
  const calls = await reads();
  expect(calls.filter((key) => key.startsWith('program:') || key.startsWith('spotlight:'))).toEqual(
    [],
  );
  expect(calls.filter((key) => key === 'oddsBoard:2026-09-14')).toHaveLength(1);
  await go('Wedstrijden');
  await expect(day).toHaveValue('2026-09-14');
  await expect.poll(reads).toContain('program:2026-09-14');
  await day.fill('2026-09-15');
  await expect.poll(reads).toContain('spotlight:2026-09-15');
  expect(await reads()).not.toContain('oddsBoard:2026-09-15');
  await go('Odds & kansen');
  await expect(day).toHaveValue('2026-09-15');
  await expect(page.getByLabel('Oddsenmarkt')).toHaveValue('home');
  await expect.poll(reads).toContain('oddsBoard:2026-09-15');
});
