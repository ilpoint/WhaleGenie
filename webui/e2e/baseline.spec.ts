import { expect, test, type Page } from '@playwright/test';

/**
 * Visual and keyboard baselines for the editor workbench. The screenshots are the pre-optimisation
 * reference: update them only together with an intentional visual change, never to make a red run
 * green. Keyboard snapshots record the focus path through the same representative form.
 */

async function openEditor(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?bridge=mock&window=workbench#editor');
  await expect(page.locator('wg-workbench')).toBeVisible();
  await page.evaluate(() => window.__mock!.push('editor.openRequested', { name: '自动保存' }));
  await expect(page.locator('wg-editor-tabs .tab').first()).toBeVisible();
}

async function openDelayForm(page: Page): Promise<void> {
  await page.locator('wg-editor-palette .source', { hasText: '流程控制' }).click();
  await page.locator('wg-editor-palette .card', { hasText: '延迟' }).first().click();
  await page.locator('wg-editor .toolbar fluent-button', { hasText: '添加步骤' }).click();
  await expect(page.locator('wg-action-editor .dialog')).toBeVisible();
}

async function setTheme(page: Page, light: boolean): Promise<void> {
  const theme = await page.evaluate(() => window.__mock!.theme);
  await page.evaluate((next) => window.__mock!.push('theme.changed', next), {
    ...theme,
    mode: light ? 'light' : 'dark',
    baseLight: light,
    accentHex: null,
  });
  await expect(page.locator('html')).toHaveAttribute('data-theme', light ? 'light' : 'dark');
}

async function focusPath(page: Page, count: number): Promise<string[]> {
  const path: string[] = [];
  for (let index = 0; index < count; index += 1) {
    await page.keyboard.press('Tab');
    path.push(await page.evaluate(() => {
      let element = document.activeElement as HTMLElement | null;
      while (element?.shadowRoot?.activeElement) {
        element = element.shadowRoot.activeElement as HTMLElement;
      }

      if (element === null) {
        return 'body';
      }

      return [
        element.tagName.toLowerCase(),
        element.getAttribute('role') ?? '',
        element.getAttribute('aria-label') ?? '',
        element.getAttribute('data-parameter') ?? '',
        element.getAttribute('type') ?? '',
        (element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40),
      ].join('|');
    }));
  }

  return path;
}

test('visual baseline: editor and action form', async ({ page }) => {
  await openEditor(page);
  await expect(page.locator('wg-workbench')).toHaveScreenshot('editor-dark.png');

  await openDelayForm(page);
  await expect(page.locator('wg-action-editor .dialog')).toHaveScreenshot('action-form-dark.png');
});

test('visual baseline: value editor', async ({ page }) => {
  await openEditor(page);
  await openDelayForm(page);
  await page.locator('wg-action-editor .param[data-parameter="ms"] wg-value-field .chip').click();
  await expect(page.locator('wg-value-editor .dialog')).toBeVisible();
  await expect(page.locator('wg-value-editor .dialog')).toHaveScreenshot('value-editor-dark.png');
});

test('visual baseline: light editor', async ({ page }) => {
  await openEditor(page);
  await setTheme(page, true);
  await expect(page.locator('wg-workbench')).toHaveScreenshot('editor-light.png');
});

test('keyboard baseline: tab path through the action form', async ({ page }) => {
  await openEditor(page);
  await openDelayForm(page);
  const input = page.locator('wg-action-editor .param[data-parameter="ms"] wg-value-field input');
  await input.focus();

  expect((await focusPath(page, 8)).join('\n')).toMatchSnapshot('action-form-keyboard.txt');
});