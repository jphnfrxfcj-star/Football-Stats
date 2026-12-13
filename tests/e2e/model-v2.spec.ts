import { mkdir } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';

const enabled = process.env.VITE_MODEL_V2_PREVIEW === 'true';
const longHome = 'Koninklijke Internationale Voetbalvereniging Noorderlicht';
const longAway = 'Sportvereniging Verenigde Bergbewoners van het Zuiden';

async function prepare(page: Page, language: 'nl' | 'en') {
  await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
  await page.addInitScript((lang) => localStorage.setItem('matchday:language', lang), language);
  let apiPath = '';
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (/\/src\/api\.ts(?:\?|$)/.test(request.url())) apiPath = request.url();
    if (/model[-/]?v2|model[-/]2(?:\.0)?/i.test(new URL(request.url()).pathname))
      modelRequests.push(request.url());
  });
  await page.goto('/analyse');
  await expect(page.locator('.match-picker-row').first()).toBeVisible();
  expect(apiPath).toBeTruthy();
  await page.evaluate(
    async ({ path, longHome, longAway }) => {
      const { api } = await import(path);
      const analysis = api.analysis;
      const odds = api.odds;
      (window as any).modelV2Calls = { analysis: 0, odds: 0 };
      api.analysis = async (...args: any[]) => {
        (window as any).modelV2Calls.analysis++;
        const result = await analysis(...args);
        return {
          ...result,
          data: {
            ...result.data,
            fixture: {
              ...result.data.fixture,
              home: { ...result.data.fixture.home, name: longHome },
              away: { ...result.data.fixture.away, name: longAway },
            },
          },
        };
      };
      api.odds = (...args: any[]) => {
        (window as any).modelV2Calls.odds++;
        return odds(...args);
      };
    },
    { path: apiPath, longHome, longAway },
  );
  await page.locator('.match-picker-row').first().click();
  await expect(page.locator('.match-hero')).toContainText(longHome);
  await expect(page.locator('.match-hero')).toContainText(longAway);
  return { apiPath, modelRequests };
}

test('default-off preview makes no additional model request', async ({ page }) => {
  test.skip(enabled, 'Requires the default-off server');
  const { modelRequests } = await prepare(page, 'nl');
  await expect(page.getByTestId('model-v2-preview')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Analyse en odds bijwerken' })).toBeEnabled();
  expect(await page.evaluate(() => (window as any).modelV2Calls)).toEqual({ analysis: 2, odds: 2 }); // React StrictMode runs the initial effects twice in development.
  expect(modelRequests).toEqual([]);
});

for (const width of [360, 390, 1280]) {
  for (const language of ['nl', 'en'] as const) {
    test(`preview at ${width}px in ${language}: content, keyboard and navigation`, async ({
      page,
    }, info) => {
      test.skip(!enabled, 'Requires VITE_MODEL_V2_PREVIEW=true');
      test.skip(info.project.name !== 'desktop', 'The explicit viewport matrix runs once');
      await page.setViewportSize({ width, height: 800 });
      const { apiPath } = await prepare(page, language);
      const preview = page.getByTestId('model-v2-preview');
      await expect(preview).toBeVisible();
      await expect(
        preview.getByRole('heading', {
          name: language === 'nl' ? 'Model 2.0-proef' : 'Model 2.0 preview',
        }),
      ).toBeVisible();
      await expect(preview).toContainText(
        language === 'nl' ? 'Fictieve wedstrijd' : 'Fictional match',
      );
      await expect(preview).toContainText(
        language === 'nl' ? 'Europese kalender onvolledig' : 'Incomplete European calendar',
      );
      await expect(preview).toContainText(language === 'nl' ? 'Verouderde prijs' : 'Stale price');
      await expect(preview).toContainText('Poollicht Odds');
      await expect(preview.locator('time')).toHaveCount(2);
      await expect(preview.locator('time').first()).toHaveAttribute(
        'datetime',
        '2026-09-12T12:00:00Z',
      );
      await expect(preview.locator('time').last()).toHaveAttribute(
        'datetime',
        '2026-09-12T11:31:00Z',
      );
      await expect(preview).toContainText('4/5');
      await expect(preview).toContainText('3/5');
      const estimates = preview.locator('.model-v2-preview-estimate dd');
      await expect(estimates).toHaveText(['56%', '61%']);
      const positions = await estimates.evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().top),
      );
      expect(Math.abs(positions[0] - positions[1])).toBeLessThan(1);
      const details = preview.locator('details');
      const summary = details.locator('summary');
      await expect(summary).toHaveAccessibleName(
        language === 'nl' ? 'Bekijk de onderbouwing' : 'View the breakdown',
      );
      await summary.focus();
      await expect(summary).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(details).toHaveAttribute('open', '');
      await expect(details).toContainText(
        language === 'nl' ? 'Bij een drempel van 80%' : 'At an 80% threshold',
      );
      await expect(details).toContainText(language === 'nl' ? '15 minuten' : '15 minutes');
      await page.keyboard.press('Space');
      await expect(details).not.toHaveAttribute('open', '');
      await summary.scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if (width < 720) {
        const action = await summary.boundingBox();
        const nav = await page.locator('.sidebar nav').boundingBox();
        if (!action || !nav) throw new Error('Summary or navigation has no bounding box');
        expect(action.y + action.height).toBeLessThanOrEqual(nav.y);
      }
      if (process.env.M2_SCREENSHOTS) {
        await mkdir(process.env.M2_SCREENSHOTS, { recursive: true });
        await preview.evaluate((element) =>
          element.scrollIntoView({ block: 'center', behavior: 'instant' }),
        );
        await page.screenshot({
          path: `${process.env.M2_SCREENSHOTS}/model-v2-${width}-${language}.png`,
        });
      }
      await page.evaluate(async (path) => {
        const { api } = await import(path);
        api.analysis = async () => {
          throw new Error('Synthetic refresh failure');
        };
      }, apiPath);
      await page
        .getByRole('button', {
          name: language === 'nl' ? 'Analyse en odds bijwerken' : 'Refresh analysis and odds',
        })
        .click();
      await expect(page.getByRole('alert')).toContainText('Synthetic refresh failure');
      await expect(preview).toBeVisible();
      await page
        .getByRole('button', {
          name: language === 'nl' ? 'Terug naar overzicht' : 'Back to overview',
        })
        .click();
      await expect(page).toHaveURL(/\/analyse$/);
      await expect(page.locator('.match-picker-row').first()).toBeVisible();
      await page.goForward();
      await expect(preview).toBeVisible();
    });
  }
}
