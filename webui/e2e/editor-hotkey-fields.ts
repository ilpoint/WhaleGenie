import type { Locator, Page } from '@playwright/test';

/** Fill each empty shortcut field the same way a person does: open it, then press one key. */
export async function captureEmptyHotkeyFields(page: Page, form: Locator): Promise<void> {
  for (const hotkey of await form.locator('.hotkey-binding').all()) {
    if (await hotkey.locator('wg-hotkey-keys .key.empty').count() === 0) {
      continue;
    }
    await hotkey.click();
    await page.keyboard.press('F8');
    await page.waitForTimeout(40);
  }
}