import { expect, test } from '@playwright/test';

/**
 * Pages are managed from the floating menu itself. Right-clicking a page dot asks first, and only
 * the accepted answer removes the page; the other pages stay where they are.
 */
test('right-clicking a page dot asks before removing the page', async ({ page }) => {
  await page.goto('/?bridge=mock&overlay=menu');
  const dots = page.locator('wg-overlay-menu .dots').first().locator('.dot:not(.add)');
  await expect(dots).toHaveCount(2);

  await dots.nth(1).click({ button: 'right' });
  const confirm = page.locator('wg-overlay-menu .page-confirm');
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: '取消' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(dots).toHaveCount(2);

  await dots.nth(1).click({ button: 'right' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: '删除这一页' }).click();
  await expect.poll(async () => page.evaluate(() =>
    window.__mock!.seen.includes('surface.menu.page.remove'))).toBe(true);
  await expect(dots).toHaveCount(1);
});