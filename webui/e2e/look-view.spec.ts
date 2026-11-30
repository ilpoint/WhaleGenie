import { expect, test, type Page } from '@playwright/test';

/**
 * 运行取景的只读查看器：运行面板先画摘要与缩略图，点开后才向程序要完整分辨率；
 * 标记列表、识别文字、固定帧与回到最新都在页面这一侧守住。
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/?bridge=mock&window=workbench#run');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await page.locator('wg-run .side .macros .macro-row').first().click();
  await page.locator('wg-run .inspector-tabs button', { hasText: '取景' }).click();
});

function seen(page: Page, method: string): Promise<boolean> {
  return page.evaluate(
    (wanted) => (window as unknown as { __mock: { seen: string[] } }).__mock.seen.includes(wanted),
    method,
  );
}

test('运行结果卡点开后显示标记、识别文字并回到面板', async ({ page }) => {
  await expect(page.locator('wg-run .look-card')).toBeVisible();
  await expect(page.locator('wg-run .look-count')).toContainText('2');
  await expect(page.locator('wg-run .look-summary')).toContainText('找到了');

  await page.locator('wg-run .look-preview').click();
  await expect(page.locator('wg-run .look-modal')).toBeVisible();
  await expect(page.locator('wg-look-view')).toBeVisible();
  await expect(page.locator('wg-look-view .mark')).toHaveCount(3);
  await expect(page.locator('wg-look-view .mark .reading code')).toContainText('Save');
  await expect.poll(() => seen(page, 'run.lookImage')).toBe(true);

  await page.locator('wg-look-view .mark').first().hover();
  await expect(page.locator('wg-look-view .mark.highlight')).toHaveCount(1);

  await page.locator('wg-look-view .close').click();
  await expect(page.locator('wg-run .look-modal')).toHaveCount(0);
});

test('筛选、逐条显隐、全屏与保存都在查看器里完成', async ({ page }) => {
  await page.locator('wg-run .look-preview').click();
  await expect(page.locator('wg-look-view')).toBeVisible();

  const filter = page.locator('wg-look-view input.filter');
  await filter.fill('Save');
  await expect(page.locator('wg-look-view .mark')).toHaveCount(1);
  await filter.fill('');

  const first = page.locator('wg-look-view .mark .pick').first();
  await expect(first).toBeChecked();
  await first.click();
  await expect(first).not.toBeChecked();
  await page.locator('wg-look-view .marks-head fluent-button', { hasText: '全选' }).click();
  await expect(first).toBeChecked();

  await page.locator('wg-look-view footer fluent-button', { hasText: '全屏' }).click();
  await expect(page.locator('wg-look-view .look-view.fullscreen')).toBeVisible();
  await page.locator('wg-look-view footer fluent-button', { hasText: '退出全屏' }).click();

  await page.locator('wg-look-view footer fluent-button', { hasText: '保存图片…' }).click();
  await expect(page.locator('wg-run .look-notice')).toContainText('look.png');
});

test('步骤行的取景入口打开同一张图，固定后可以回到最新', async ({ page }) => {
  await page.locator('wg-run .step .step-look').first().click();
  await expect(page.locator('wg-look-view')).toBeVisible();
  await page.locator('wg-look-view .close').click();

  // 第二行必须在查看器里打开第二张，而不是继续显示当前激活的第一张。
  await page.locator('wg-run .step .step-look').nth(1).click();
  await expect(page.locator('wg-look-view h2')).toContainText('s2');
  await page.locator('wg-look-view .close').click();

  await page.locator('wg-run .look-thumb').nth(1).click();
  await expect(page.locator('wg-run .look-pinned')).toBeVisible();

  // 反过来也成立：当前激活第二张时，点第一行仍要打开第一张。
  await page.locator('wg-run .step .step-look').first().click();
  await expect(page.locator('wg-look-view h2')).toContainText('s1');
  await page.locator('wg-look-view .close').click();

  await page.locator('wg-run .look-pinned fluent-button').click();
  await expect(page.locator('wg-run .look-pinned')).toHaveCount(0);
});