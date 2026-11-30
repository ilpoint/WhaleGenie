import { expect, test, type Page } from '@playwright/test';

async function openEditor(page: Page): Promise<void> {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await page.evaluate(() => window.__mock!.push('editor.openRequested', { name: '自动保存' }));
  await expect(page.locator('wg-editor-tabs .tab').first()).toBeVisible();
}

async function addResizeStep(page: Page): Promise<void> {
  await page.locator('wg-editor-palette .source', { hasText: '基础动作' }).click();
  await page.locator('wg-editor-palette .card', { hasText: '移动或调整窗口大小' }).first().click();
  await page.locator('wg-editor .toolbar fluent-button', { hasText: '添加步骤' }).click();
  const form = page.locator('wg-action-editor .dialog');
  for (const name of ['x', 'y', 'width', 'height']) {
    await form.locator(`.param[data-parameter="${name}"] input`).fill('1');
  }
  await form.locator('footer fluent-button').last().click();
  await expect(form).toHaveCount(0);
}

async function openStepEditor(page: Page): Promise<void> {
  await page.locator('wg-step-tree .row', { hasText: '移动或调整窗口大小' }).first().dblclick();
  await expect(page.locator('wg-action-editor .dialog')).toBeVisible();
}

async function closeStepEditor(page: Page): Promise<void> {
  await page.locator('wg-action-editor footer fluent-button').last().click();
  await expect(page.locator('wg-action-editor .dialog')).toHaveCount(0);
}

test('窗口规则字段选另一个窗口时保留匹配方式', async ({ page }) => {
  await openEditor(page);
  await addResizeStep(page);
  await openStepEditor(page);
  await page.locator('wg-action-editor .param[data-parameter="window"] button',
    { hasText: '选择窗口' }).click();

  const rule = page.locator('wg-window-rule .dialog');
  const field = rule.locator('.detail-panel select').first();
  const compare = rule.locator('.detail-panel select').nth(1);
  await rule.locator('.window', { hasText: 'Calculator' }).click();
  await field.selectOption('process');
  await page.waitForTimeout(300);
  await expect(field).toHaveValue('process');
  await expect(compare).toHaveValue('contains');

  await rule.locator('.window', { hasText: 'Untitled - Notepad' }).click();
  await expect(field).toHaveValue('process');
  await expect(compare).toHaveValue('contains');
  await rule.locator('.actions fluent-button', { hasText: '取消' }).click();
  await expect(page.locator('wg-window-rule')).toHaveCount(0);
  await closeStepEditor(page);
});

test('捕获窗口保留已经选好的匹配方式', async ({ page }) => {
  await openEditor(page);
  await addResizeStep(page);
  await openStepEditor(page);
  const field = page.locator('wg-action-editor .param[data-parameter="window"]');

  await field.locator('button', { hasText: '选择窗口' }).click();
  const rule = page.locator('wg-window-rule .dialog');
  await rule.locator('.window', { hasText: 'Calculator' }).click();
  await rule.locator('.detail-panel select').first().selectOption('process');
  await rule.locator('.actions fluent-button', { hasText: '使用这个窗口' }).click();
  await expect(page.locator('wg-window-rule')).toHaveCount(0);

  await field.locator('button', { hasText: '捕获窗口' }).click();
  await expect.poll(() => page.evaluate(() =>
    window.__mock!.seen.includes('editor.actionWindowPick'))).toBe(true);
  await expect.poll(async () => page.evaluate(() => {
    const calls = window.__mock!.calls.filter((call) =>
      call.method === 'editor.action' && call.params['kind'] === 'windowRule');
    return calls.length;
  })).toBeGreaterThanOrEqual(2);

  const written = await page.evaluate(() => {
    const calls = window.__mock!.calls.filter((call) =>
      call.method === 'editor.action' && call.params['kind'] === 'windowRule');
    return String(calls.at(-1)?.params['rule'] ?? '');
  });
  const picked = JSON.parse(written) as { title: string; how: string };
  expect(picked.title).toBe('Untitled - Notepad');
  expect(picked.how).toBe('process');
  await closeStepEditor(page);
});