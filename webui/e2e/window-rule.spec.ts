import { expect, test, type Page } from '@playwright/test';

async function openEditor(page: Page): Promise<void> {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await page.evaluate(() => window.__mock!.push('editor.openRequested', { name: '自动保存' }));
  await expect(page.locator('wg-editor-tabs .tab').first()).toBeVisible();
}

async function openWindowTriggerRule(page: Page) {
  await page.locator('wg-macro-settings select[aria-label="添加入口"]').selectOption({ label: '窗口' });
  await page.locator('wg-macro-settings button.link-button', { hasText: '添加入口' }).click();
  await page.locator('wg-macro-settings .trigger-fields button', { hasText: '选择窗口' }).click();
  const rule = page.locator('wg-window-rule .dialog');
  await expect(rule).toBeVisible();
  return rule;
}

test('匹配对象和筛选方式分别选择并提交新组合', async ({ page }) => {
  await openEditor(page);
  const rule = await openWindowTriggerRule(page);
  const field = rule.locator('.detail-panel select').first();
  const compare = rule.locator('.detail-panel select').nth(1);
  await rule.locator('.window', { hasText: 'Untitled - Notepad' }).click();
  await field.selectOption('process');
  await compare.selectOption('regex');
  await rule.locator('.detail-panel input:not([type="checkbox"])').fill('^note');
  await rule.locator('.actions fluent-button', { hasText: '使用这个窗口' }).click();

  await expect.poll(() => page.evaluate(() => window.__mock!.calls.some((call) =>
    call.method === 'editor.trigger' && call.params['field'] === 'how'
      && call.params['value'] === 'processRegex'))).toBe(true);
});

test('窗口句柄只提供等于并使用数字内容框', async ({ page }) => {
  await openEditor(page);
  const rule = await openWindowTriggerRule(page);
  const field = rule.locator('.detail-panel select').first();
  const compare = rule.locator('.detail-panel select').nth(1);
  await field.selectOption('handle');

  await expect(compare).toBeDisabled();
  await expect(compare).toHaveValue('equals');
  await expect(rule.locator('.detail-panel input[type="number"]')).toBeVisible();
  await expect(rule.locator('.checks')).toHaveCount(0);
});

test('选窗口和再次选窗口都不重置匹配方式', async ({ page }) => {
  await openEditor(page);
  const rule = await openWindowTriggerRule(page);
  const field = rule.locator('.detail-panel select').first();
  const compare = rule.locator('.detail-panel select').nth(1);

  await rule.locator('.window', { hasText: 'Calculator' }).click();
  await expect(field).toHaveValue('title');
  await expect(compare).toHaveValue('contains');

  await field.selectOption('process');
  await page.waitForTimeout(300);
  await expect(field).toHaveValue('process');
  await expect(compare).toHaveValue('contains');
  await expect(rule.locator('.detail-panel input:not([type="checkbox"])')).toHaveValue('calc');

  await rule.locator('.window', { hasText: 'Untitled - Notepad' }).click();
  await page.waitForTimeout(300);
  await expect(field).toHaveValue('process');
  await expect(compare).toHaveValue('contains');
  await expect(rule.locator('.detail-panel input:not([type="checkbox"])')).toHaveValue('notepad');
});