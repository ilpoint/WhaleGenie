import { expect, test, type Page } from '@playwright/test';

/**
 * Visual and keyboard baselines for the editor workbench. The screenshots are the pre-optimisation
 * reference: update them only together with an intentional visual change, never to make a red run
 * green. Keyboard snapshots record the focus path through the same representative form.
 */

async function openEditor(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?bridge=mock&window=workbench#editor');
  // The shell's real backdrop is native Mica (or its solid fallback); a browser screenshot has no
  // window behind it, so the test gives the transparent gutters the same solid fallback.
  await page.addStyleTag({ content: 'html, body { background: var(--colorNeutralBackground2); }' });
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

test('visual baseline: run panel', async ({ page }) => {
  await openEditor(page);
  await page.locator('wg-workbench .tabs button', { hasText: '运行调试' }).click();
  await expect(page.locator('wg-run')).toBeVisible();
  await expect(page.locator('wg-run')).toHaveScreenshot('run-dark.png');
});

test('visual baseline: loaded run panel', async ({ page }) => {
  await openEditor(page);
  await page.locator('wg-workbench .tabs button', { hasText: '运行调试' }).click();
  await expect(page.locator('wg-run')).toBeVisible();
  await page.locator('wg-run .side .macros .macro-row').first().click();
  await expect(page.locator('wg-run .step').first()).toBeVisible();
  await expect(page.locator('wg-run')).toHaveScreenshot('run-loaded-dark.png');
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

test('visual baseline: light action form', async ({ page }) => {
  await openEditor(page);
  await setTheme(page, true);
  await openDelayForm(page);
  await expect(page.locator('wg-action-editor .dialog')).toHaveScreenshot('action-form-light.png');
});

test('value chip sits inside the field shell', async ({ page }) => {
  await openEditor(page);
  await openDelayForm(page);
  const dialog = await page.locator('wg-action-editor .dialog').boundingBox();
  expect(dialog).not.toBeNull();
  expect(dialog!.width).toBeGreaterThanOrEqual(719);
  expect(dialog!.width).toBeLessThanOrEqual(721);
  const shell = await page.locator(
    'wg-action-editor .param[data-parameter="ms"] wg-value-field .shell',
  ).boundingBox();
  const chip = await page.locator(
    'wg-action-editor .param[data-parameter="ms"] wg-value-field .chip',
  ).boundingBox();
  expect(shell).not.toBeNull();
  expect(chip).not.toBeNull();
  expect(chip!.x).toBeGreaterThan(shell!.x);
  expect(chip!.x + chip!.width).toBeLessThanOrEqual(shell!.x + shell!.width + 1);
  expect(chip!.y).toBeGreaterThanOrEqual(shell!.y);
  expect(chip!.y + chip!.height).toBeLessThanOrEqual(shell!.y + shell!.height + 1);
});

test('action form width can be dragged', async ({ page }) => {
  await openEditor(page);
  await openDelayForm(page);
  const dialog = page.locator('wg-action-editor .dialog');
  const before = await dialog.boundingBox();
  const grip = await page.locator('wg-action-editor .grip.right').boundingBox();
  expect(before).not.toBeNull();
  expect(grip).not.toBeNull();

  await page.mouse.move(grip!.x + grip!.width / 2, grip!.y + grip!.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip!.x + grip!.width / 2 + 120, grip!.y + grip!.height / 2);
  await page.mouse.up();

  const after = await dialog.boundingBox();
  expect(after).not.toBeNull();
  expect(after!.width).toBeGreaterThan(before!.width + 80);
  expect(after!.width).toBeLessThanOrEqual(1101);
});

test('action form height stays stable between tabs', async ({ page }) => {
  await openEditor(page);
  await openDelayForm(page);
  const dialog = page.locator('wg-action-editor .dialog');
  const before = await dialog.boundingBox();
  expect(before).not.toBeNull();
  expect(before!.height).toBeGreaterThanOrEqual(699);
  expect(before!.height).toBeLessThanOrEqual(701);

  await page.locator('wg-action-editor .tabs button', { hasText: '执行与容错' }).click();
  const exec = await dialog.boundingBox();
  await page.locator('wg-action-editor .tabs button', { hasText: '其它设置' }).click();
  const other = await dialog.boundingBox();
  expect(exec).not.toBeNull();
  expect(other).not.toBeNull();
  expect(exec!.height).toBeGreaterThanOrEqual(699);
  expect(exec!.height).toBeLessThanOrEqual(701);
  expect(other!.height).toBeGreaterThanOrEqual(699);
  expect(other!.height).toBeLessThanOrEqual(701);
});

test('info icon reveals the hidden explanation', async ({ page }) => {
  await openEditor(page);
  await openDelayForm(page);
  const hint = page.locator('wg-action-editor .sections h3 wg-info-hint .hint-button').first();
  await hint.hover();
  const bubble = page.locator('wg-action-editor .sections h3 wg-info-hint .hint-bubble').first();
  await expect(bubble).toBeVisible();
  await expect(bubble).toContainText('结果');
});

test('keyboard baseline: tab path through the action form', async ({ page }) => {
  await openEditor(page);
  await openDelayForm(page);
  const input = page.locator('wg-action-editor .param[data-parameter="ms"] wg-value-field input');
  await input.focus();

  expect((await focusPath(page, 8)).join('\n')).toMatchSnapshot('action-form-keyboard.txt');
});