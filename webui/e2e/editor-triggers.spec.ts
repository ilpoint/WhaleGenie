import { expect, test, type Page } from '@playwright/test';

async function openEditor(page: Page): Promise<void> {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await page.evaluate(() => window.__mock!.push('editor.openRequested', { name: '自动保存' }));
  await expect(page.locator('wg-editor-tabs .tab').first()).toBeVisible();
}

async function addTrigger(page: Page, label: string): Promise<void> {
  await page.locator('wg-macro-settings select[aria-label="添加入口"]').selectOption({ label });
  await page.locator('wg-macro-settings button.link-button', { hasText: '添加入口' }).click();
}

function called(page: Page, method: string, params: Record<string, string>): Promise<boolean> {
  return page.evaluate(({ method: wanted, params: wantedParams }) => window.__mock!.calls.some(
    (call) => call.method === wanted
      && Object.entries(wantedParams).every(([name, value]) => call.params[name] === value)),
  { method, params });
}

test('触发入口给窗口循环，并把菜单/轮盘放在已有入口之后', async ({ page }) => {
  await openEditor(page);
  await addTrigger(page, '窗口');
  const fields = page.locator('wg-macro-settings .trigger-fields');
  const loopRow = fields.locator('label.field').filter({ hasText: '循环' });
  await expect(loopRow.locator('select')).toBeVisible();
  await loopRow.locator('select').selectOption('Hold');
  await expect
    .poll(() => called(page, 'editor.trigger', { kind: 'loop', loop: 'Hold' }))
    .toBe(true);

  await addTrigger(page, '定时');
  await expect(page.locator('wg-macro-settings .trigger-fields label.field')
    .filter({ hasText: '循环' })).toHaveCount(0);

  await addTrigger(page, '悬浮菜单');
  await addTrigger(page, '轮盘菜单');
  const rows = page.locator('wg-macro-settings .trigger');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(2).locator('.kind')).toHaveText('悬浮菜单');
  await expect(rows.nth(3).locator('.kind')).toHaveText('轮盘菜单');
});