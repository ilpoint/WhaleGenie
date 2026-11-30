import { expect, test, type Page } from '@playwright/test';

async function openEditor(page: Page): Promise<void> {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await page.evaluate(() => window.__mock!.push('editor.openRequested', { name: '自动保存' }));
  await expect(page.locator('wg-editor-tabs .tab').first()).toBeVisible();
}

function called(page: Page, method: string, params: Record<string, string>): Promise<boolean> {
  return page.evaluate(({ method: wanted, params: wantedParams }) => window.__mock!.calls.some(
    (call) => call.method === wanted
      && Object.entries(wantedParams).every(([name, value]) => call.params[name] === value)),
  { method, params });
}

test('颜色触发入口用屏幕取色和开关', async ({ page }) => {
  await openEditor(page);
  await page.locator('wg-macro-settings select[aria-label="添加入口"]').selectOption({ label: '颜色' });
  await page.locator('wg-macro-settings button.link-button', { hasText: '添加入口' }).click();
  const fields = page.locator('wg-macro-settings .trigger-fields');
  await expect(fields).toBeVisible();

  // A browser colour dialog is not the desktop picker: the field keeps the hex text, and the
  // pipette asks the host for a pixel read.
  await expect(fields.locator('input[type="color"]')).toHaveCount(0);
  await fields.locator('[data-trigger-color-pick]').click();
  await expect.poll(() => called(page, 'editor.trigger', { kind: 'colorPick' })).toBe(true);
  await expect(fields.locator('[data-trigger-color-input]')).toHaveValue('#3A7BD5');

  const follow = fields.locator('.trigger-switch fluent-switch');
  await expect(follow).toHaveJSProperty('checked', false);
  await follow.click();
  await expect(follow).toHaveJSProperty('checked', true);
  await expect.poll(() => called(page, 'editor.trigger',
    { kind: 'field', family: 'color', field: 'follow' })).toBe(true);
});