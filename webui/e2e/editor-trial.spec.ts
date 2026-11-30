import { expect, test, type Page } from '@playwright/test';

/** The picture a trial run shows: it zooms around the pointer and moves under a drag. */
async function openEditor(page: Page): Promise<void> {
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await page.evaluate(() => window.__mock!.push('editor.openRequested', { name: '自动保存' }));
  await expect(page.locator('wg-editor-tabs .tab').first()).toBeVisible();
}

test('试运行结果支持滚轮缩放和拖动画面', async ({ page }) => {
  await openEditor(page);
  await page.locator('wg-editor-palette .source', { hasText: '基础动作' }).click();
  await page.waitForTimeout(60);
  await page.locator('wg-editor-palette .action-search').fill('找图');
  await page.locator('wg-editor-palette .card', { hasText: '找图' }).first().dblclick();
  const form = page.locator('wg-action-editor .dialog');
  await expect(form).toBeVisible();
  await form.locator('footer fluent-button', { hasText: '运行' }).click();

  const look = page.locator('wg-trial-look');
  await expect(look).toBeVisible();
  const wrap = look.locator('#trial-board-wrap');
  await expect(wrap).toHaveAttribute('data-camera');
  const canvas = look.locator('canvas.board');
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error('trial canvas has no box');
  }

  const before = Number(await wrap.getAttribute('data-zoom'));
  await canvas.hover({ position: { x: box.width / 2, y: box.height / 2 } });
  for (let step = 0; step < 5; step++) {
    await page.mouse.wheel(0, -120);
  }
  await expect.poll(async () => Number(await wrap.getAttribute('data-zoom')))
    .toBeGreaterThan(before);

  const cameraBefore = await wrap.getAttribute('data-camera');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2 - 60);
  await page.mouse.up();
  expect(await wrap.getAttribute('data-camera')).not.toBe(cameraBefore);
});