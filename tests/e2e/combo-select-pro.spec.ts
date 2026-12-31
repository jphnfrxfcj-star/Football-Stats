import { expect, test } from '@playwright/test';
import { demoFixtures, demoMatch } from '../../src/demo/data';
import { buildMarkets } from '../../src/analysis/combinations';

test.skip(process.env.VITE_DEMO_MODE !== 'false', 'The demo has no Pro estimates');

test('The combi page can select on the Pro chance', async ({ page }) => {
  const now = Date.parse('2026-09-12T00:00:00Z');
  await page.clock.setFixedTime(new Date(now));
  const fixtures = demoFixtures('2026-09-12').slice(0, 4);
  const chances = [0.9, 0.82, 0.74, 0.55];
  let offline = false;
  const asked: string[] = [];
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/markets')) {
      const rate = Number(url.searchParams.get('minimumRate'));
      asked.push(String(rate));
      return route.fulfill({
        json: buildMarkets(
          fixtures.map((f) => ({ ...demoMatch(f.id)!, fixture: f })),
          {
            kind: 'feed',
            source: 'Test',
            message: '',
            fetchedAt: new Date(now).toISOString(),
            quotes: fixtures.map((f) => ({
              home: f.home.name,
              away: f.away.name,
              date: '2026-09-12',
              kickoff: f.kickoff,
              market: 'over15' as const,
              bookmaker: 'Unibet België',
              decimal: 1.5,
              updatedAt: new Date(now).toISOString(),
            })),
          },
          5,
          now,
          rate,
        ),
      });
    }
    if (url.pathname.endsWith('/estimates') && !offline)
      return route.fulfill({
        json: {
          modelHash: 'x',
          generatedAt: new Date(now).toISOString(),
          markets: ['over15'],
          fixtures: Object.fromEntries(
            fixtures.map((f, i) => [
              f.id,
              {
                over15: {
                  probability: chances[i],
                  current: 0.7,
                  league: 0.7,
                  variant: 'x',
                  missing: [],
                  abstainReason: null,
                },
              },
            ]),
          ),
        },
      });
    return route.fulfill({ status: 404, json: { error: 'Niet gevonden' } });
  });
  await page.goto('/combis');
  const finder = page.locator('.combo-finder');
  await finder
    .getByRole('group', { name: 'Selecteer op' })
    .getByRole('button', { name: 'Pro-kans' })
    .click();
  await expect(finder.getByLabel('Combi minimumfrequentie')).toHaveCount(0);
  await finder.getByRole('button', { name: 'Doe een voorstel' }).click();
  // 90%, 82% and 74% reach 70%; the best pair comes first.
  await expect(finder.locator('.combo-card')).toHaveCount(3);
  await expect(finder.locator('.combo-chance').first()).toContainText('74%');
  await expect(finder.locator('.combo-chance').first()).toContainText('(Pro)');
  await expect(finder).not.toContainText(fixtures[3].home.name);
  expect(asked.at(-1)).toBe('0');
  await finder
    .getByRole('group', { name: 'Minimale Pro-kans' })
    .getByRole('button', { name: '80%' })
    .click();
  await expect(finder.locator('.combo-card')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await finder
    .getByRole('group', { name: 'Selecteer op' })
    .getByRole('button', { name: 'Laatste duels' })
    .click();
  await expect(finder.getByLabel('Combi minimumfrequentie')).toHaveValue('100');
  // Without Pro there is a message, never a silent switch to another model.
  offline = true;
  await page.reload();
  await finder
    .getByRole('group', { name: 'Selecteer op' })
    .getByRole('button', { name: 'Pro-kans' })
    .click();
  await finder.getByRole('button', { name: 'Doe een voorstel' }).click();
  await expect(finder.getByRole('alert')).toContainText('Pro is tijdelijk niet beschikbaar.');
});
