import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
});

test('odds page lists one market per match with a detail panel and opens the analysis', async ({
  page,
}, info) => {
  const mobile = info.project.name === 'mobile';
  if (mobile) await page.setViewportSize({ width: 360, height: 800 });
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/');
  expect(requests.some((url) => url.includes('/src/components/OddsPage.tsx'))).toBe(false);
  await page.getByRole('button', { name: 'Odds & kansen', exact: true }).click();
  await expect(page).toHaveURL(/\/odds$/);
  await expect(page.getByRole('heading', { name: 'Odds & kansen', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Oddsenmarkt')).toHaveValue('over25');
  await expect(page.locator('.petrol-odds-row')).toHaveCount(4);
  const first = page.locator('.petrol-odds-row').first();
  await expect(first.locator('.petrol-prob strong')).toContainText('%');
  await expect(first.locator('.petrol-odd')).toHaveText('—');
  const timeBox = await first.locator('.petrol-time').boundingBox();
  const teamsBox = await first.locator('.petrol-teams').boundingBox();
  expect(timeBox && teamsBox && timeBox.x < teamsBox.x).toBe(true);
  if (mobile) {
    await expect(page.locator('.petrol-detail')).toBeHidden();
  } else {
    const detail = page.getByRole('complementary', { name: 'Wedstrijdanalyse' });
    await expect(detail).toBeVisible();
    await page.locator('.petrol-odds-row').nth(1).click();
    await expect(page.locator('.petrol-odds-row').nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(detail.getByText('Laatste 10 wedstrijden')).toBeVisible();
  }
  await page.getByLabel('Oddsenmarkt').selectOption('home');
  await expect(page.locator('.petrol-odds-row')).toHaveCount(4);
  await page.locator('.odds-days .day-strip button').nth(1).click();
  await expect(page.locator('.odds-days .day-strip button').nth(1)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.locator('.odds-days .day-strip button').first().click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (mobile) await page.locator('.petrol-odds-row').first().click();
  else await page.getByRole('button', { name: 'Volledige analyse' }).click();
  await expect(page).toHaveURL(/\/match\//);
  await expect(page.getByRole('heading', { name: 'Kansen in één oogopslag' })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Oddsenmarkt')).toHaveValue('home');
  expect(errors).toEqual([]);
});

test('model choice is a display switch and stays on the current model in the demo', async ({
  page,
}) => {
  await page.goto('/odds');
  const group = page.getByRole('radiogroup', { name: 'Model' });
  await expect(group.getByRole('radio', { name: 'Huidig' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(group.getByRole('radio', { name: /Model 2\.0/ })).toBeDisabled();
});

for (const kind of ['feed', 'snapshot'] as const) {
  test(`available ${kind} prices show advantage and price status`, async ({ page }) => {
    await page.route('**/src/api.ts*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: `${await response.text()}
const originalBoard = api.oddsBoard;
api.oddsBoard = async (...args) => {
  const report = await originalBoard(...args);
  const match = report.matches[0];
  match.markets.find(m => m.key === 'over25').quotes = [{
    home: match.fixture.home.name, away: match.fixture.away.name,
    date: match.fixture.sourceDate, kickoff: match.fixture.kickoff,
    market: 'over25', bookmaker: 'Unibet België', decimal: 1.85,
    observedAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  }];
  report.odds.kind = '${kind}'; report.odds.message = '';
  return report;
};`,
      });
    });
    await page.goto('/odds');
    await expect(page.locator('.petrol-odds-row')).toHaveCount(1);
    const row = page.locator('.petrol-odds-row');
    await expect(row.locator('.petrol-odd')).toContainText('1,85');
    await expect(row.locator('.petrol-edge')).toContainText('%');
    if (kind === 'snapshot') await expect(row.locator('.petrol-snapshot')).toBeVisible();
    else await expect(row.locator('.petrol-snapshot')).toHaveCount(0);
    await page.getByLabel('Toon ook zonder odd').check();
    await expect(page.locator('.petrol-odds-row')).toHaveCount(4);
    await expect(page.locator('.petrol-odds-row').first()).toContainText('1,85');
    await page.locator('.language-control select').selectOption('en');
    await expect(
      page.getByRole('heading', { name: 'Odds & probabilities', level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('option', { name: 'Advantage' })).toBeAttached();
  });
}

test('odds use the same day strip as the programme, without past days', async ({ page }) => {
  await page.goto('/odds');
  const days = page.locator('.odds-days .day-strip button');
  // Today first (no past days: they have no prices), then three days ahead.
  await expect(days).toHaveCount(4);
  await expect(days.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(days.nth(0)).toContainText('12');
  const calendar = page.getByLabel('Kies een andere dag');
  await expect(calendar).toHaveAttribute('min', '2026-09-12');
  await expect(calendar).toHaveAttribute('max', '2026-09-25');
  await calendar.fill('2026-09-17');
  // A later day shows the day before it and two after, like Wedstrijden.
  await expect(days.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(days.nth(1)).toContainText('17');
  await expect(days.nth(0)).toContainText('16');
  await expect(page.locator('.petrol-odds-row').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // The refresh button stays in the heading row.
  const heading = await page.locator('.petrol-heading h1').boundingBox();
  const refresh = await page
    .getByRole('button', { name: 'Odds en kansen bijwerken' })
    .boundingBox();
  expect(Math.abs(refresh!.y - heading!.y)).toBeLessThan(24);
});

test('odds detail keeps both logos on one line with a long team name', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'the detail panel is shown from tablet width');
  await page.goto('/odds');
  const detail = page.locator('.petrol-detail');
  await expect(detail).toBeVisible();
  await detail
    .locator('.petrol-detail-name')
    .last()
    .evaluate((el) => (el.textContent = 'Borussia Mönchengladbach Testnaam'));
  const tops = await detail
    .locator('.petrol-detail-teams .team-badge')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(tops[0]).toBe(tops[1]);
});
