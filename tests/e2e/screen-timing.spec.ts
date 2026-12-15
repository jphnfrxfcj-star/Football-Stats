import { expect, test } from '@playwright/test';

for (const [path, names] of [
  ['/', ['program']],
  ['/odds', ['odds-board']],
  ['/analyse', ['picker']],
] as const) {
  test('measures first results and date changes on ' + path, async ({ page }) => {
    await page.goto(path);
    const starts = () =>
      page.evaluate(
        (names) =>
          names.map((name) =>
            performance.getEntriesByName('matchday:' + name, 'measure').map((e) => e.startTime),
          ),
        names,
      );
    await expect.poll(starts).toEqual(names.map(() => [0]));
    await page
      .locator('input[type=date]')
      .first()
      .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    await expect
      .poll(async () => (await starts()).every((values) => values.length === 2 && values[1] > 0))
      .toBe(true);
  });
}
