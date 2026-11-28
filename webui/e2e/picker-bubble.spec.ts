import { expect, test } from '@playwright/test';

/**
 * The shared web bubble beside native pickers: C# pushes title/detail/hint, the native host places
 * the small window, and this page only paints the card.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/?bridge=mock&overlay=picker-bubble');
  await page.waitForFunction(() => document.querySelector('wg-picker-bubble') !== null);
});

test('native picker bubble shows title, program and shortcut hint', async ({ page }) => {
  await page.evaluate((bubble) => window.__mock!.push('picker.bubble', bubble), {
    title: '记事本',
    detail: 'notepad',
    hint: 'F1 确认',
  });

  const card = page.locator('wg-picker-bubble .card');
  await expect(card).toBeVisible();
  await expect(page.locator('wg-picker-bubble .title')).toHaveText('记事本');
  await expect(page.locator('wg-picker-bubble .detail')).toHaveText('notepad');
  await expect(page.locator('wg-picker-bubble .hint')).toHaveText('F1 确认');
});

test('an untitled window keeps the hint but explains why it cannot be taken', async ({ page }) => {
  await page.evaluate((bubble) => window.__mock!.push('picker.bubble', bubble), {
    title: '没有标题的窗口',
    detail: '',
    hint: '这扇窗口没有标题，换一扇有标题的',
  });

  await expect(page.locator('wg-picker-bubble .title')).toHaveText('没有标题的窗口');
  await expect(page.locator('wg-picker-bubble .hint')).toContainText('没有标题');
});