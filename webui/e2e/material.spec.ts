import { expect, test, type Locator } from '@playwright/test';



/** The alpha channel of a computed background, whatever notation Chromium chose. */
function backgroundAlpha(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const raw = getComputedStyle(element).backgroundColor;
    const rgba = raw.match(/^rgba\([^)]*,\s*([\d.]+)\)$/);
    if (rgba) {
      return Number(rgba[1]);
    }

    const modern = raw.match(/\/\s*([\d.]+)\s*\)$/);
    return modern ? Number(modern[1]) : 1;
  });
}

test('主壳只让标题和活动栏透出材质', async ({ page }) => {
  await page.goto('/?bridge=mock');
  await expect(page.locator('wg-titlebar .bar')).toBeVisible();

  expect(await backgroundAlpha(page.locator('wg-titlebar .bar'))).toBeLessThan(0.99);
  expect(await backgroundAlpha(page.locator('wg-nav'))).toBeLessThan(0.99);
  expect(await backgroundAlpha(page.locator('wg-shell > .content'))).toBe(1);
});

