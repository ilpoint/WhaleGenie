import { expect, test } from '@playwright/test';

test('图编辑页在工作台显示打开、保存与画布', async ({ page }) => {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await expect(page.locator('wg-graph-page')).toBeVisible();
  await expect(page.locator('wg-graph-page .bar label')).toContainText('打开');
  await expect(page.locator('wg-graph-page .bar button')).toContainText('保存');
  await expect(page.locator('wg-graph-page wg-graph-workbench')).toBeVisible();
});

test('图编辑页保存按钮可生成下载', async ({ page }) => {
  await page.goto('/?bridge=mock&window=workbench#editor');
  const download = page.waitForEvent('download');
  await page.locator('wg-graph-page .bar button').click();
  await expect(await download).toBeTruthy();
});