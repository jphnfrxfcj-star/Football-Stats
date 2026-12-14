import { test, expect } from '@playwright/test';
for (const width of [360, 390])
  test(`phone layout at ${width}px keeps navigation and controls accessible`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'mobile', 'Phone-specific layout');
    await page.setViewportSize({ width, height: 800 });
    await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
    await page.goto('/');
    const nav = page.locator('.sidebar nav');
    await expect(nav).toHaveCSS('position', 'fixed');
    await expect(page.locator('.feature-banner')).not.toBeVisible();
    await expect(page.locator('.spotlight-card').first()).toBeVisible();
    // Touch screens get no hover styling: a tapped row keeps its own background.
    const firstRow = page.locator('.fixture-row').first();
    const restingBackground = await firstRow.evaluate(
      (row) => getComputedStyle(row).backgroundColor,
    );
    await firstRow.hover();
    await expect(firstRow).toHaveCSS('background-color', restingBackground);
    // Rows without prices hide their empty odds strip; check the layout on a priced row.
    await expect(page.locator('.fixture-odds.no-odds').first()).toBeHidden();
    const programRow = page.locator('.fixture-row').first();
    const programLayout = await programRow.evaluate((row) => {
      // Demo data has no prices; show the strip to measure the priced layout.
      row.querySelector('.fixture-odds')?.classList.remove('no-odds');
      const box = (selector: string) => row.querySelector(selector)!.getBoundingClientRect();
      const home = box('.fixture-team.home .team-badge');
      const away = box('.fixture-team.away .team-badge');
      const time = box('.fixture-time');
      const odds = [...row.querySelectorAll('.fixture-odd')].map((cell) =>
        cell.getBoundingClientRect(),
      );
      return {
        badgeLeftDifference: Math.abs(home.left - away.left),
        homeAboveAway: home.bottom <= away.top,
        timeLeftOfTeams: time.right <= home.left,
        oddsBelowTeams: odds.every((cell) => cell.top > home.bottom && cell.top > away.bottom),
        oddsSameLine: odds.every((cell) => Math.abs(cell.top - odds[0].top) < 1),
        oddsOrdered: odds[0].right < odds[1].left && odds[1].right < odds[2].left,
      };
    });
    expect(programLayout).toMatchObject({
      homeAboveAway: true,
      timeLeftOfTeams: true,
      oddsBelowTeams: true,
      oddsSameLine: true,
      oddsOrdered: true,
    });
    expect(programLayout.badgeLeftDifference).toBeLessThan(1);
    const box = await nav.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(801);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `/tmp/mobile-home-${width}.png` });
    await page.getByRole('button', { name: 'Combivoorstellen', exact: true }).click();
    // Explanations open as a bottom sheet instead of an inline disclosure.
    const explainer = page.getByRole('button', { name: 'Hoe worden voorstellen gekozen?' });
    await expect(page.getByLabel('Minimale doelodd')).toBeVisible();
    await explainer.click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    // The sheet slides up and rests on the bottom edge of the screen.
    await expect
      .poll(async () => {
        const box = await sheet.boundingBox();
        return Math.round(box!.y + box!.height);
      })
      .toBe(800);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(explainer).toBeFocused();
    await page
      .getByRole('button', { name: 'Doe een voorstel' })
      .evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const action = await page.getByRole('button', { name: 'Doe een voorstel' }).boundingBox();
    const bottom = await nav.boundingBox();
    expect(action!.y + action!.height).toBeLessThanOrEqual(bottom!.y);
    await page.screenshot({ path: `/tmp/mobile-combis-${width}.png` });
    await page.getByRole('button', { name: 'Matchanalyse', exact: true }).click();
    const analysisControls = page.locator('.match-picker-controls');
    const dateInput = page.getByLabel('Analysedatum');
    const searchInput = page.getByLabel('Competitie voor analyse');
    const dateBox = await dateInput.boundingBox();
    const searchBox = await searchInput.boundingBox();
    const controlsBox = await analysisControls.boundingBox();
    expect(dateBox!.y + dateBox!.height).toBeLessThanOrEqual(searchBox!.y);
    expect(dateBox!.x).toBeGreaterThanOrEqual(controlsBox!.x);
    expect(searchBox!.x).toBeGreaterThanOrEqual(controlsBox!.x);
    expect(dateBox!.x + dateBox!.width).toBeLessThanOrEqual(controlsBox!.x + controlsBox!.width);
    expect(searchBox!.x + searchBox!.width).toBeLessThanOrEqual(
      controlsBox!.x + controlsBox!.width,
    );
    const teamBox = await page.getByLabel('Ploeg voor analyse').boundingBox();
    // Competition and team sit side by side as two chips below the day strip.
    expect(searchBox!.x + searchBox!.width).toBeLessThanOrEqual(teamBox!.x);
    expect(
      Math.abs(searchBox!.y + searchBox!.height / 2 - (teamBox!.y + teamBox!.height / 2)),
    ).toBeLessThan(2);
    await page.screenshot({ path: `/tmp/mobile-analysis-filters-${width}.png` });
    await page.locator('.match-picker-row').first().click();
    // Phones show a compact market list; implied odds and model gap open per market.
    const work = page.getByLabel('Odds versus statistiek');
    await expect(work.locator('.player-table-scroll')).toBeHidden();
    const item = work.locator('.market-item').first();
    const head = await work.locator('.market-list-head').boundingBox();
    const summary = await item.locator('summary').first().boundingBox();
    expect(Math.abs(head!.x - summary!.x)).toBeLessThan(1);
    expect(Math.abs(head!.width - summary!.width)).toBeLessThan(1);
    await expect(item.getByText('Impliciet', { exact: true })).toBeHidden();
    await item.locator('summary').first().click();
    await expect(item.getByText('Impliciet', { exact: true })).toBeVisible();
    await expect(item.getByText('Verschil', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole('button', { name: 'Ons model', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Sluiten', exact: true }).click();
  });
