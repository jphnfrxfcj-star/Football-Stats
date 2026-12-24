import { test, expect } from '@playwright/test';
import { swipeDown } from './helpers/swipe';
import { demoFixtures } from '../../src/demo/data';
test('separate combinations page loads only on request and shows compact expandable proposals', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  let apiPath = '';
  let workers = 0;
  page.on('worker', () => workers++);
  page.on('request', (request) => {
    if (/\/src\/api\.ts(?:\?|$)/.test(request.url())) apiPath = request.url();
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Combivoorstellen', exact: true }).click();
  await expect(page).toHaveURL(/\/combis$/);
  await expect(page.getByRole('heading', { name: 'Combivoorstellen', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Doe een voorstel' })).toBeVisible();
  await expect(page.locator('.combo-card')).toHaveCount(0);
  const fixtures = demoFixtures('2026-09-12');
  await page.evaluate(
    async ({ fixtures, path }) => {
      const { api } = await import(path);
      api.markets = async () => ({
        window: 5,
        fixtures: fixtures.map((f) => ({ fixture: f, quotes: [] })),
        selections: fixtures.flatMap((f) =>
          ['over15', 'btts'].map((market) => ({
            id: `${f.id}:${market}`,
            fixture: f,
            market,
            label: market === 'btts' ? 'Beide teams scoren' : 'Over 1.5 goals',
            homeEvidence: [],
            awayEvidence: [],
            quotes: [
              {
                home: f.home.name,
                away: f.away.name,
                date: '2026-09-12',
                kickoff: f.kickoff,
                market,
                bookmaker: 'Unibet België',
                decimal: 1.5,
                updatedAt: null,
              },
            ],
          })),
        ),
        odds: {
          source: 'Test',
          kind: 'snapshot',
          fetchedAt: '2026-09-12T08:00:00Z',
          message: 'Sommige wedstrijden konden niet worden opgehaald.',
        },
      });
    },
    { fixtures, path: apiPath },
  );
  await expect(page.getByLabel('Beoordeling combi')).toHaveValue('review');
  await page.getByRole('button', { name: 'Doe een voorstel' }).click();
  await expect(page.locator('.combo-finder-compact .combo-card')).toHaveCount(9);
  expect(workers).toBeGreaterThan(0);
  await expect(page.locator('.combo-finder').getByRole('status')).toHaveText(
    'Sommige wedstrijden konden niet worden opgehaald.',
  );
  const first = page.locator('.combo-card').first();
  await expect(first.locator('.compact-combo-legs')).toBeVisible();
  await expect(first.locator('.combo-evidence-list')).toHaveCount(0);
  await first.getByRole('button', { name: 'Historie en onderbouwing' }).click();
  const sheet = page.getByRole('dialog', { name: /Combi 1 · historie en onderbouwing/ });
  await expect(sheet.locator('.combo-evidence-list')).toBeVisible();
  await expect(sheet.locator('.finder-leg-history').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/combo-evidence-${test.info().project.name}.png` });
  // The page behind the open sheet does not scroll.
  const behind = await page.evaluate(() => scrollY);
  await page.mouse.move(20, 20);
  await page.mouse.wheel(0, 800);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => scrollY)).toBe(behind);
  if (test.info().project.name === 'mobile') {
    // A short pull snaps back; a long pull closes the sheet.
    await swipeDown(sheet.locator('h2'), 25);
    await page.waitForTimeout(300);
    await expect(sheet).toBeVisible();
    await swipeDown(sheet.locator('h2'), 200);
    await expect(sheet).toHaveCount(0);
  } else await sheet.getByRole('button', { name: 'Sluiten' }).click();
  await page.screenshot({
    path: `/tmp/combinations-page-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page.getByLabel('Minimale doelodd').fill('5');
  await expect(page.getByRole('alert')).toContainText('maximum');
  await page.getByLabel('Maximale doelodd').fill('7');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.combo-finder-compact .combo-card')).toHaveCount(9);
  await expect(page.locator('.combo-total').first()).toHaveText('×5,06');
  // Every proposal has a combination-chance line; these test legs carry no model estimate.
  await expect(page.locator('.combo-chance')).toHaveCount(9);
  await expect(page.locator('.combo-chance').first()).toHaveText(
    'Kans op de hele combi: onbekend.',
  );
  await page
    .locator('.combo-card')
    .first()
    .screenshot({ path: `/tmp/combo-chance-${test.info().project.name}.png` });
  await page.getByLabel('Combi minimumfrequentie').selectOption('60');
  await expect(page.getByLabel('Combi minimumfrequentie')).toHaveValue('60');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Doe een voorstel' })).toBeVisible();
  await expect(page.locator('.combo-card')).toHaveCount(0);
});

test('match analysis navigation opens a fixture picker instead of model documentation', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Matchanalyse', exact: true }).click();
  await expect(page).toHaveURL(/\/analyse$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ploeg voor analyse' }).click();
  await page.getByRole('button', { name: 'Arsenal', exact: true }).click();
  await expect(page.locator('.match-picker-row')).toHaveCount(1);
  await page.locator('.match-picker-row').click();
  await expect(page).toHaveURL(/\/match\//);
  await page.getByRole('button', { name: 'Opvolging', exact: true }).click();
  await page.locator('.follow-row', { hasText: 'Ons model' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('worker startup failure is visible and a new search can recover', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  await page.goto('/combis');
  await page.evaluate(() => {
    const NativeWorker = window.Worker;
    window.Worker = new Proxy(NativeWorker, {
      construct() {
        window.Worker = NativeWorker;
        throw new Error('Simulated worker startup failure');
      },
    });
  });
  await page.getByRole('button', { name: 'Doe een voorstel' }).click();
  await expect(page.getByRole('alert')).toContainText('Combivoorstellen berekenen is mislukt.');
  await page.getByRole('button', { name: 'Combi zoeken / verversen' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.combo-finder')).toContainText('Geen passende combi');
});
