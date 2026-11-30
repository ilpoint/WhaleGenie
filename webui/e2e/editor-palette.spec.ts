import { expect, test, type Page } from '@playwright/test';

async function openEditor(page: Page): Promise<void> {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await page.evaluate(() => window.__mock!.push('editor.openRequested', { name: '自动保存' }));
  await expect(page.locator('wg-editor-tabs .tab').first()).toBeVisible();
}

async function selectSource(page: Page, label: string): Promise<void> {
  await page.locator('wg-editor-palette .source', { hasText: label }).click();
  await page.waitForTimeout(60);
}

test('动作库可按来源、分类与名称过滤', async ({ page }) => {
  await openEditor(page);
  await selectSource(page, '流程控制');
  await expect(page.locator('wg-editor-palette .card', { hasText: '重复' })).toBeVisible();
  await page.locator('wg-editor-palette .action-search').fill('重复');
  await expect(page.locator('wg-editor-palette .card')).toHaveCount(1);
  await selectSource(page, '基础动作');
  await page.locator('wg-editor-palette .action-search').evaluate((input) => {
    (input as HTMLInputElement).value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('wg-editor-palette .rail button', { hasText: '键鼠' }).click();
  await expect(page.locator('wg-editor-palette .card', { hasText: '按键' })).toBeVisible();
  await expect(page.locator('wg-editor-palette .card', { hasText: '读取文件' })).toHaveCount(0);
});

test('动作库动作片是等宽等高方形圆角，无图标并按分类使用不同描边色', async ({ page }) => {
  await openEditor(page);
  const cards = page.locator('wg-editor-palette .cards .card');
  await expect(cards.first()).toBeVisible();
  await expect(cards.locator('svg')).toHaveCount(0);
  const metrics = await cards.evaluateAll((items) => items.map((item) => {
    const box = item.getBoundingClientRect();
    const style = getComputedStyle(item);
    return {
      width: Math.round(box.width),
      height: Math.round(box.height),
      radius: Number.parseFloat(style.borderTopLeftRadius),
      edge: style.borderTopColor,
      category: (item as HTMLElement).dataset['category'] ?? '',
    };
  }));

  expect(new Set(metrics.map((card) => card.width)).size).toBe(1);
  expect(new Set(metrics.map((card) => card.height)).size).toBe(1);
  expect(Math.max(...metrics.map((card) => card.radius))).toBeLessThanOrEqual(6);
  expect(new Set(metrics.map((card) => card.edge)).size).toBeGreaterThan(2);
  expect(metrics.every((card) => card.category.length > 0)).toBe(true);
});

test('拖动作片到空步骤列表会打开动作表单', async ({ page }) => {
  await openEditor(page);
  await selectSource(page, '流程控制');
  await page.locator('wg-editor-palette .action-search').fill('延迟');
  await page.locator('wg-editor-palette .card', { hasText: '延迟' })
    .dragTo(page.locator('wg-step-tree .empty'));
  await expect(page.locator('wg-action-editor .dialog')).toBeVisible();
  await page.locator('wg-action-editor footer fluent-button', { hasText: '取消' }).click();
});