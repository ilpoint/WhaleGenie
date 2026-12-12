import { expect, test } from '@playwright/test';

/** 按键替换是项目规则：独立页、随工作流包保存，不混在机器设置里。 */
test.beforeEach(async ({ page }) => {
  await page.goto('/?bridge=mock');
  await expect(page.locator('wg-titlebar .title')).toContainText('鲸灵');
});

test('主界面可管理项目按键替换并捕获原键与目标键', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="按键替换"]').click();
  await expect(page.locator('wg-replacements h1')).toHaveText('按键替换');
  await expect(page).toHaveURL(/#replacements$/);

  await page.locator('wg-replacements fluent-button', { hasText: '添加替换' }).click();
  const source = page.locator('wg-replacements [data-replacement-source="0"]');
  const target = page.locator('wg-replacements [data-replacement-target="0"]');
  await expect(source).toBeVisible();
  await expect(source).toHaveClass(/active/);

  await page.keyboard.press('CapsLock');
  await expect(source.locator('wg-hotkey-keys')).toContainText('CapsLock');

  await target.click();
  await expect(target).toHaveClass(/active/);
  await page.keyboard.press('Control+Shift+S');
  await expect(target.locator('wg-hotkey-keys')).toContainText('Ctrl');
  await expect(target.locator('wg-hotkey-keys')).toContainText('S');

  await page.locator('wg-replacements fluent-switch').click();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.projectState.keyReplacements[0]?.enabled))
    .toBe(false);

  await page.locator('wg-replacements .remove').click();
  await expect(page.locator('wg-replacements .empty')).toBeVisible();
});
