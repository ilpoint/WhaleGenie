import { expect, test, type Locator, type Page } from '@playwright/test';

async function openEditor(page: Page): Promise<void> {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await page.evaluate(() => window.__mock!.push('editor.openRequested', { name: '自动保存' }));
  await expect(page.locator('wg-editor-tabs .tab').first()).toBeVisible();
}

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

test('工作台滚动条统一为细圆头', async ({ page }) => {
  await openEditor(page);
  const scrollbars = await page.locator('wg-editor-palette .scroll').evaluate((element) => ({
    width: getComputedStyle(element, '::-webkit-scrollbar').width,
    radius: getComputedStyle(element, '::-webkit-scrollbar-thumb').borderRadius,
  }));
  expect(scrollbars.width).toBe('10px');
  expect(scrollbars.radius).toBe('10000px');
});

test('主壳只让标题和活动栏透出材质', async ({ page }) => {
  await page.goto('/?bridge=mock');
  await expect(page.locator('wg-titlebar .bar')).toBeVisible();

  expect(await backgroundAlpha(page.locator('wg-titlebar .bar'))).toBeLessThan(0.99);
  expect(await backgroundAlpha(page.locator('wg-nav'))).toBeLessThan(0.99);
  expect(await backgroundAlpha(page.locator('wg-shell > .content'))).toBe(1);
});

test('工作台只让标题、动作库和检视器透出材质', async ({ page }) => {
  await openEditor(page);

  expect(await backgroundAlpha(page.locator('wg-workbench .bar'))).toBeLessThan(0.99);
  expect(await backgroundAlpha(page.locator('wg-workbench > .tabs'))).toBeLessThan(0.99);
  expect(await backgroundAlpha(page.locator('wg-editor-palette'))).toBeLessThan(0.99);
  expect(await backgroundAlpha(page.locator('wg-editor-inspector'))).toBeLessThan(0.99);
  expect(await backgroundAlpha(page.locator('wg-editor .center'))).toBe(1);

  await page.locator('wg-workbench .tabs button', { hasText: '运行调试' }).click();
  await expect(page.locator('wg-run')).toBeVisible();
  await page.locator('wg-run .side .macros .macro-row').first().click();
  await expect(page.locator('wg-run .steps')).toBeVisible();
  expect(await backgroundAlpha(page.locator('wg-run .side'))).toBeLessThan(0.99);
  expect(await backgroundAlpha(page.locator('wg-run .steps'))).toBe(1);
});
