import { test, expect } from '@playwright/test';
for (const width of [820, 1024])
  test(`tablet layout at ${width}px uses the floating tab bar without overflow`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'The explicit tablet widths run once');
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date('2026-09-12T08:00:00Z'));
    for (const path of ['/', '/odds', '/combis', '/match/demo-2026-09-12-0']) {
      await page.goto(path);
      const nav = page.locator('.sidebar nav');
      await expect(nav).toHaveCSS('position', 'fixed');
      const box = await nav.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(900);
      expect(box!.width).toBeLessThanOrEqual(560);
      // Every tab label fits inside its own tab.
      const overflowing = await page.evaluate(
        () =>
          [...document.querySelectorAll('.sidebar .nav-item')].filter(
            (item) => item.scrollWidth > item.clientWidth + 1,
          ).length,
      );
      expect(overflowing).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  });
