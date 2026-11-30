import { expect, test } from '@playwright/test';

/**
 * 问话浮层：程序在没有编辑页面时推 prompt.request，页面画卡片并把答案经 prompt.respond 送回去。
 * 真窗口由 C# 的固定 520×400 WebView 宿主打开；这里守住页面这一半的形状与回传。
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/?bridge=mock&overlay=prompt');
  await page.waitForFunction(() => document.querySelector('wg-prompt') !== null);
});

function request(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    requestId: 7,
    kind: 'choice',
    title: '宏在等待',
    message: '要现在继续吗？',
    value: '',
    primaryLabel: '继续',
    secondaryLabel: '跳过',
    cancelLabel: '停止',
    defaultPrimary: true,
    tone: 'normal',
    ...overrides,
  };
}

test('问话浮层显示选项并回传选择', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('prompt.request', payload), request());

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading')).toHaveText('宏在等待');
  await page.locator('wg-prompt fluent-button', { hasText: '跳过' }).click();

  await expect.poll(() => page.evaluate(() => window.__mock!.calls.some(
    (call) => call.method === 'prompt.respond'
      && call.params['requestId'] === 7
      && call.params['choice'] === 'secondary'))).toBe(true);
});

test('文本问话保留默认值并回车提交', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('prompt.request', payload), request({
    kind: 'text',
    value: '默认答案',
    secondaryLabel: null,
    cancelLabel: '取消',
  }));

  const input = page.locator('wg-prompt input.value');
  await expect(input).toHaveValue('默认答案');
  await input.fill('新的答案');
  await input.press('Enter');

  await expect.poll(() => page.evaluate(() => window.__mock!.calls.some(
    (call) => call.method === 'prompt.respond'
      && call.params['requestId'] === 7
      && call.params['choice'] === 'primary'
      && call.params['text'] === '新的答案'))).toBe(true);
});

test('Escape 取消问话', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('prompt.request', payload), request());

  await page.locator('wg-prompt fluent-button', { hasText: '停止' }).focus();
  await page.keyboard.press('Escape');

  await expect.poll(() => page.evaluate(() => window.__mock!.calls.some(
    (call) => call.method === 'prompt.respond'
      && call.params['choice'] === 'cancel'))).toBe(true);
});