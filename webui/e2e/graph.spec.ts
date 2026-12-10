import { expect, test } from '@playwright/test';

test('图编辑页在工作台显示打开、保存与画布', async ({ page }) => {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await expect(page.locator('wg-graph-page')).toBeVisible();
  await expect(page.locator('wg-graph-toolbar .toolbar button').first()).toContainText('打开');
  await expect(page.locator('wg-graph-toolbar .toolbar button').nth(1)).toContainText('保存');
  await expect(page.locator('wg-graph-page wg-graph-workbench')).toBeVisible();
});

test('图编辑页的路径可编辑并保留在输入框里', async ({ page }) => {
  await page.goto('/?bridge=mock&window=workbench#editor');
  const path = page.locator('wg-graph-toolbar input');
  await path.fill('demo.graph.json');
  await expect(path).toHaveValue('demo.graph.json');
});

test('把项目工作流读进图页保存回工作流包并重开', async ({ page }) => {
  await page.goto('/?bridge=mock&window=workbench#editor');
  const path = page.locator('wg-graph-toolbar input');
  await path.fill('演示宏');

  await page.getByRole('button', { name: '打开工作流' }).click();
  await expect.poll(() => page.evaluate(() => (
    window as unknown as { __mock: { graphState: { graph: { entry: string } } } }
  ).__mock.graphState.graph.entry)).toBe('m1');

  await page.getByRole('button', { name: '保存工作流' }).click();
  await expect.poll(() => page.evaluate(() => (
    window as unknown as { __mock: { macroGraphs: Record<string, { entry: string }> } }
  ).__mock.macroGraphs['演示宏']?.entry)).toBe('m1');

  await page.evaluate(() => {
    (window as unknown as {
      __mock: { macroGraphs: Record<string, { entry: string; nodes: unknown[]; edges: unknown[] }> };
    }).__mock.macroGraphs['演示宏'] = { entry: 'm2', nodes: [], edges: [] };
  });
  await page.getByRole('button', { name: '打开工作流' }).click();
  await expect.poll(() => page.evaluate(() => (
    window as unknown as { __mock: { graphState: { graph: { entry: string } } } }
  ).__mock.graphState.graph.entry)).toBe('m2');
});

test('图编辑页可以从动作面板添加节点', async ({ page }) => {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await page.getByRole('tab', { name: '流程控制' }).click();
  await page.locator('wg-graph-page .palette .action[data-key="control.delay"]').first().click();
  await expect(page.locator('wg-graph-page .react-flow__node-action')).toHaveCount(1);
});