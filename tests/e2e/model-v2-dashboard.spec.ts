import { test, expect } from '@playwright/test';

test.skip(
  process.env.VITE_DEMO_MODE !== 'false',
  'Start Vite with VITE_DEMO_MODE=false. All API responses are mocked.',
);

for (const [width, language] of [
  [360, 'nl'],
  [390, 'en'],
  [1280, 'nl'],
  [1280, 'en'],
] as const) {
  test(`dashboard phases and data quality at ${width}px in ${language}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript((lang) => localStorage.setItem('matchday:language', lang), language);
    let phase = 'trial';
    const m3 = {
      registered: 5,
      abstained: 0,
      excluded: 1,
      pending: 1,
      settled: 4,
      observed: 0.75,
      weighted: 0.8,
      blend: 0.79,
      weightedBrier: 0.198,
      blendBrier: 0.185,
    };
    await page.route('**/api/**', (route) =>
      route.fulfill({
        json: route.request().url().endsWith('/model-v2/report')
          ? {
              phase,
              m3: { ...m3, byDivision: [{ division: 'SP1', ...m3 }] },
              scoresHidden: phase !== 'trial',
              trialStart: '2026-12-13T15:00:00Z',
              lastSuccessfulRun: '2026-12-13T15:15:00Z',
              stalled: false,
              lastErrors: [],
              coverage: [
                {
                  division: 'SP1',
                  planned: 4,
                  onTime: 3,
                  missed: 1,
                  lateInRegister: 0,
                  settled: 2,
                  abstained: 1,
                  excluded: 1,
                  upcomingRegistered: 0,
                  unknownKickoffs: 1,
                  coreFallbacks: 2,
                  missingPrices: 3,
                  oldestPriceMinutes: 8,
                },
              ],
              missed: [
                {
                  fixture: 'A'.repeat(100) + ' – Team B',
                  kickoff: '2026-12-14T20:00:00Z',
                  reason: 'no-registration',
                },
              ],
              markets: [{ market: 'btts', settled: 0 }],
            }
          : [],
      }),
    );
    await page.goto('/model-v2');
    const quality = page.getByRole('region', {
      name: language === 'nl' ? 'Datakwaliteit per competitie' : 'Data quality per competition',
    });
    await expect(quality.getByRole('cell')).toHaveText(['1', '2', '3', '8']);
    await quality.focus();
    await expect(quality).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.mv2-markets')).toBeVisible();
    const trial = page.locator('.mv2-over15');
    await expect(trial.getByRole('heading')).toHaveText(
      language === 'nl' ? 'M3 · Over 1.5 goals' : 'M3 · Over 1.5 goals',
    );
    await expect(trial.locator('.mv2-candidate td').last()).toHaveText(
      language === 'nl' ? '0,18500' : '0.18500',
    );
    await trial.locator('summary').click();
    await expect(trial.locator('details tbody')).toContainText('La Liga');
    await expect(trial.locator('details tbody')).toContainText('75');
    await expect(page.locator('.mv2-export a[href$="phase=trial"]')).toHaveCount(2);
    await expect(page.locator('.mv2-export a[href$="phase=formal"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    phase = 'formal';
    await page.locator('.model-v2-page .refresh-button').click();
    await expect(page.locator('.mv2-markets')).toHaveCount(0);
    await expect(trial).toHaveCount(0);
    await expect(page.locator('.mv2-export a')).toHaveCount(2);
    phase = 'closed';
    await page.locator('.model-v2-page .refresh-button').click();
    await expect(page.locator('.mv2-export a[href$="phase=formal"]')).toHaveCount(2);
    await expect(page.locator('.mv2-markets')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });
}
