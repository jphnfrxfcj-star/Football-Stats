import { test, expect } from '@playwright/test';

// The program response carries stored 1/X/2 prices. Demo fixtures stand in for live data.
async function programWithStoredPrices(page: import('@playwright/test').Page, complete: boolean) {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  await page.route('**/src/api.ts*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: `${await response.text()}
import { canonicalClubName as __club } from './domain/club-names';
window.priceCalls = { odds: 0 };
api.programOdds = async () => { window.priceCalls.odds++; return { source: 'Unibet België', kind: 'feed', fetchedAt: new Date().toISOString(), quotes: [], message: '' }; };
api.program = async (date) => {
  const fixtures = await api.fixtures(date);
  const priced = ${complete} ? fixtures : fixtures.slice(1);
  const quotes = priced.flatMap((f, i) => ['home', 'draw', 'away'].map((market, m) => ({
    home: __club(f.home.name), away: __club(f.away.name), date: f.kickoff.slice(0, 10), kickoff: f.kickoff,
    market, bookmaker: 'Unibet België', decimal: [2.1, 3.3, 3.5][m] + i / 100,
    updatedAt: '2026-09-12T07:00:00Z', observedAt: '2026-09-12T07:58:00Z',
  })));
  return { fixtures, prices: { complete: ${complete}, report: { source: 'Unibet België', kind: 'feed', fetchedAt: '', quotes, message: '' } } };
};
`,
    });
  });
}

test('complete stored prices appear with the rows without a separate odds request', async ({
  page,
}) => {
  await programWithStoredPrices(page, true);
  await page.goto('/');
  const rows = page.locator('.fixture-row');
  await expect(rows.first()).toBeVisible();
  const count = await rows.count();
  await expect(page.locator('.fixture-odd strong')).toHaveCount(count * 3);
  await expect(rows.first().locator('.fixture-odd strong').first()).toHaveText('2,10');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).priceCalls.odds)).toBe(0);
});

test('missing stored prices lead to exactly one regular odds request', async ({ page }) => {
  await programWithStoredPrices(page, false);
  await page.goto('/');
  await expect(page.locator('.fixture-row').first()).toBeVisible();
  // Rows that do have stored prices show them straight away.
  await expect(
    page.locator('.fixture-row').nth(1).locator('.fixture-odd strong').first(),
  ).toHaveText('2,10');
  await expect.poll(() => page.evaluate(() => (window as any).priceCalls.odds)).toBe(1);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).priceCalls.odds)).toBe(1);
});

for (const language of ['nl', 'en'] as const)
  for (const width of [360, 390, 768, 1360])
    test(`rows keep their position while prices load, stay empty and recover at ${width}px (${language})`, async ({
      page,
    }, info) => {
      test.skip(
        width < 700 !== (info.project.name === 'mobile'),
        'Phone widths run on the mobile project, wider ones on desktop',
      );
      await page.setViewportSize({ width, height: 900 });
      await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
      if (language === 'en')
        await page.addInitScript(() => localStorage.setItem('matchday:language', 'en'));
      await page.route('**/src/api.ts*', async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          body: `${await response.text()}
import { canonicalClubName as __club } from './domain/club-names';
window.oddsGate = [];
window.oddsMode = 'empty';
api.programOdds = async (date) => {
  await new Promise((resolve) => window.oddsGate.push(resolve));
  const fixtures = await api.fixtures(date);
  const quotes = window.oddsMode === 'empty' ? [] : fixtures.flatMap((f) => ['home', 'draw', 'away'].map((market, m) => ({
    home: __club(f.home.name), away: __club(f.away.name), date: f.kickoff.slice(0, 10), kickoff: f.kickoff,
    market, bookmaker: 'Unibet België', decimal: [2.1, 3.3, 3.5][m], updatedAt: '2026-09-12T07:00:00Z', observedAt: '2026-09-12T07:58:00Z',
  })));
  return { source: 'Unibet België', kind: 'feed', fetchedAt: new Date().toISOString(), quotes, message: '' };
};
`,
        });
      });
      await page.goto('/');
      const rows = page.locator('.fixture-row');
      await expect(rows.first()).toBeVisible();
      const positions = () =>
        rows.evaluateAll((all) =>
          [all[0], all[all.length - 1]].map((row) => row.getBoundingClientRect().top + scrollY),
        );
      // React may have rendered the rows before the odds effect starts.
      await expect
        .poll(() => page.evaluate(() => (window as any).oddsGate.length))
        .toBeGreaterThan(0);
      const loading = await positions();
      await page.evaluate(() => (window as any).oddsGate.forEach((r: () => void) => r()));
      await expect(page.locator('.fixture-odds.no-odds').first()).toBeVisible();
      const empty = await positions();
      // Recovery: a visible, keyboard-reachable reload action brings the prices in.
      await page.evaluate(() => ((window as any).oddsMode = 'full'));
      const reload = page.getByRole('button', {
        name: language === 'en' ? 'Reload odds' : 'Odds opnieuw laden',
        exact: true,
      });
      await expect(reload).toBeVisible();
      await reload.focus();
      await page.keyboard.press('Enter');
      await expect
        .poll(() => page.evaluate(() => (window as any).oddsGate.length))
        .toBeGreaterThan(1);
      await page.evaluate(() => (window as any).oddsGate.forEach((r: () => void) => r()));
      await expect(rows.first().locator('.fixture-odd strong').first()).toHaveText(
        language === 'nl' ? '2,10' : '2.10',
      );
      const recovered = await positions();
      for (const state of [empty, recovered])
        state.forEach((top, i) => expect(Math.abs(top - loading[i])).toBeLessThanOrEqual(2));
    });
