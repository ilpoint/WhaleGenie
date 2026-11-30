import { expect, test } from '@playwright/test';

/**
 * Disabled macros stay where they were placed. The surface shows them dimmed and refuses to run
 * them, while an explicit removal is the only thing that takes an entry off the surface.
 */

test('a disabled menu cell keeps its place and does not activate', async ({ page }) => {
  await page.goto('/?bridge=mock&overlay=menu');
  await expect(page.locator('wg-overlay-menu button.cell:not(.empty)').first()).toBeVisible();

  await page.evaluate(() => {
    const cell = window.__mock!.surfaceMenu.common.flatMap((page) => page.cells)[0]!;
    cell.enabled = false;
    window.__mock!.push('surface.menu.refreshed', {});
  });

  const cell = page.locator('wg-overlay-menu button.cell:not(.empty)').first();
  await expect(cell).toHaveClass(/disabled/);
  await expect(cell).toHaveAttribute('title', /已停用/);
  await cell.click();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__mock!.seen.includes('surface.menu.activate'))).toBe(false);
});

test('a disabled wheel position keeps its sector and dims its label', async ({ page }) => {
  await page.goto('/?bridge=mock&overlay=wheel');
  await expect(page.locator('wg-overlay-wheel .sector').first()).toBeVisible();

  await page.evaluate(() => {
    const wheel = structuredClone(window.__mock!.surfaceWheel);
    wheel.slots[0]!.tone = 'disabled';
    window.__mock!.push('surface.wheel.changed', wheel);
  });

  await expect(page.locator('wg-overlay-wheel .sector.disabled')).toHaveCount(1);
  await expect(page.locator('wg-overlay-wheel .slot.muted').first()).toBeVisible();
});

test('a disabled panel member keeps its button and does not run', async ({ page }) => {
  await page.goto('/?bridge=mock&overlay=panel');
  await expect(page.locator('wg-overlay-panel button.member').first()).toBeVisible();

  await page.evaluate(() => {
    const panel = structuredClone(window.__mock!.surfacePanel);
    panel.items[0]!.state = 'disabled';
    window.__mock!.push('surface.panel.changed', panel);
  });

  const member = page.locator('wg-overlay-panel button.member').first();
  await expect(member).toHaveClass(/disabled/);
  await member.click();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__mock!.seen.includes('surface.panel.run'))).toBe(false);
});
