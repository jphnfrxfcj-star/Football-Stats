import { test, expect } from '@playwright/test';

// Demo fixtures with three matches already under way or over.
test('started and finished matches sit below the matches still to play', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-09-12T18:00:00Z'));
  await page.route('**/src/api.ts*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: `${await response.text()}
api.program = async (date) => {
  const base = await api.fixtures(date);
  const now = Date.now();
  const at = (minutes) => new Date(now + minutes * 60000).toISOString();
  const fixtures = base.map((f, i) =>
    i === 0 ? { ...f, kickoff: at(-150), status: 'finished', homeGoals: 2, awayGoals: 1, halfHomeGoals: 1, halfAwayGoals: 0 }
    : i === 1 ? { ...f, kickoff: at(-30), status: 'scheduled', homeGoals: null, awayGoals: null }
    : i === 2 ? { ...f, kickoff: at(-50), status: 'live', homeGoals: 1, awayGoals: 0 }
    : { ...f, kickoff: at(60 + i), status: 'scheduled', homeGoals: null, awayGoals: null });
  return { fixtures, prices: null };
};
`,
    });
  });
  await page.goto('/');
  const heading = page.locator('.started-heading');
  await expect(heading).toContainText('Gestart en afgelopen');
  await expect(heading.locator('small')).toHaveText('3');
  // Everything after the heading has started; nothing before it has.
  const order = await page
    .locator('.fixture-group')
    .evaluate((group) =>
      [...group.querySelectorAll('.started-heading, .fixture-row')].map((el) =>
        el.classList.contains('started-heading')
          ? 'heading'
          : el.matches('.status-finished, .status-live, .is-playing, .is-awaiting')
            ? 'started'
            : 'upcoming',
      ),
    );
  const split = order.indexOf('heading');
  expect(order.slice(0, split).every((x) => x === 'upcoming')).toBe(true);
  expect(order.slice(split + 1)).toEqual(['started', 'started', 'started']);
  const started = heading.locator('~ .fixture-row');
  await expect(started.locator('.fixture-odds')).toHaveCount(0);
  await expect(started.locator('.fixture-short')).toHaveText(['Einde', 'Bezig', 'Live']);
  await expect(started.nth(0).locator('.team-score')).toHaveText(['2', '1']);
  await expect(started.nth(2).locator('.team-score')).toHaveText(['1', '0']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await heading.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: `/tmp/started-${info.project.name}.png` });
});
