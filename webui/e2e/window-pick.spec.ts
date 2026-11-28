import { expect, test } from '@playwright/test';

/**
 * 取窗口浮层：C# 推 window.pick.state，页面只画框和读数。真窗口的指针、F1 与让位由宿主负责；
 * 这里守住页面在“有目标/无目标”两种状态下的几何与文字。
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/?bridge=mock&overlay=window-pick');
  await page.waitForFunction(() => document.querySelector('wg-window-pick') !== null);
});

function state(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    hasTarget: true,
    left: 40,
    top: 50,
    width: 640,
    height: 360,
    hintLeft: 40,
    hintTop: 80,
    hintWidth: 440,
    hintHeight: 72,
    title: '记事本',
    program: 'notepad',
    canConfirm: true,
    ...overrides,
  };
}

test('取窗口浮层框住目标并显示标题', async ({ page }) => {
  await page.evaluate((frame) => window.__mock!.push('window.pick.state', frame), state());

  const frame = page.locator('wg-window-pick .frame');
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute('style', /left:40px/);
  await expect(frame).toHaveAttribute('style', /width:640px/);
  await expect(page.locator('wg-window-pick .title')).toHaveText('记事本');
  await expect(page.locator('wg-window-pick .where')).toHaveText('notepad');
  await expect(page.locator('wg-window-pick .how')).toContainText('F1 确认');
});

test('没有标题的窗口保留目标但提示不能确认', async ({ page }) => {
  await page.evaluate((frame) => window.__mock!.push('window.pick.state', frame), state({
    canConfirm: false,
    title: '',
    program: '',
  }));

  await expect(page.locator('wg-window-pick .frame')).toBeVisible();
  await expect(page.locator('wg-window-pick .title')).toHaveText('没有标题的窗口');
  await expect(page.locator('wg-window-pick .how')).toContainText('没有标题');
});

test('没有目标时只留读数卡', async ({ page }) => {
  await page.evaluate((frame) => window.__mock!.push('window.pick.state', frame), state({
    hasTarget: false,
    title: '',
    program: '',
    canConfirm: false,
  }));

  await expect(page.locator('wg-window-pick .frame')).toHaveCount(0);
  await expect(page.locator('wg-window-pick .title')).toHaveText('这里没有窗口。');
});