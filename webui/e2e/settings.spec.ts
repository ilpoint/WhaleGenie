import { expect, test, type Page } from '@playwright/test';

/**
 * 设置窗口：开在当前页面上、拖动与上下拉伸、关闭回原页面，以及窗口里的设置卡片。跑在 mock 模式
 * 上——真实桥的真机验收在手动清单里，这里守住的是页面本身的约定。
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/?bridge=mock');
  await expect(page.locator('wg-titlebar .title')).toContainText('鲸灵');
});

/** 页面按命令域发方法名，具体命令在 params 的 kind 里；断言一条调用，而不是去看方法名。 */
function called(page: Page, method: string, params: Record<string, string>): Promise<boolean> {
  return page.evaluate(({ method: wanted, params: wantedParams }) => window.__mock!.calls.some(
    (call) => call.method === wanted
      && Object.entries(wantedParams).every(([name, value]) => call.params[name] === value)),
  { method, params });
}

test('设置页读取并显示常规设置', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const window = page.locator('wg-settings-window');
  await expect(window).toBeVisible();
  await expect(window.locator('.window')).toBeFocused();
  await expect(window.locator('.name')).toHaveText('设置');
  await expect(window.locator('.buttons .close')).toBeVisible();
  // 轮盘菜单并进设置后，rail 是六项。
  await expect(page.locator('wg-settings .rail button')).toHaveCount(6);
  await expect(page.locator('wg-settings .header input[type="search"]')).toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.state')))
    .toBe(true);
});

test('文字识别模型可以从设置页下载', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const card = page.locator('wg-settings .card').filter({ hasText: '读取方式' });
  await expect(card.getByText('Small: 未下载')).toBeVisible();
  await card.locator('fluent-button', { hasText: '下载模型' }).first().click();
  await expect.poll(() => called(page, 'settings.downloadOcrModel', { model: 'small' }))
    .toBe(true);
  await expect(card.getByText('Small: 已下载')).toBeVisible();
});

test('设置开在页面上方，关闭后回到原页面', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="公共 Subflow 库"]').click();
  await expect(page.locator('wg-library')).toBeVisible();
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();

  const window = page.locator('wg-settings-window');
  await expect(window).toBeVisible();
  await expect(page.locator('wg-library')).toBeVisible();
  await expect(page.locator('wg-nav .activity button[aria-label="设置"]'))
    .toHaveAttribute('aria-current', 'page');

  await window.locator('.buttons .close').click();
  await expect(window).toHaveCount(0);
  await expect(page.locator('wg-library')).toBeVisible();
  await expect(page).toHaveURL(/#library$/);
  await expect(page.locator('wg-nav .activity button[aria-label="设置"]'))
    .toHaveAttribute('aria-current', 'false');
  await expect(page.locator('wg-nav .activity button[aria-label="设置"]')).toBeFocused();
});

test('设置窗口可拖动，标题栏上沿可上下拉伸', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const frame = page.locator('wg-settings-window .window');
  await expect(frame).toBeVisible();
  const opened = await frame.boundingBox();
  expect(opened).not.toBeNull();

  // 标题栏拖动整扇窗口；往上拖，因为窗口默认已经贴近内容区下边。
  await page.mouse.move(opened!.x + 120, opened!.y + 20);
  await page.mouse.down();
  await page.mouse.move(opened!.x + 170, opened!.y + 8, { steps: 4 });
  await page.mouse.up();
  const moved = await frame.boundingBox();
  expect(moved!.x).toBeGreaterThan(opened!.x + 30);
  expect(moved!.y).toBeLessThan(opened!.y - 4);

  // 标题栏的上沿拉的是窗口高度，不是拖动：上边跟着指针下移，下边不动。
  await page.mouse.move(moved!.x + moved!.width / 2, moved!.y + 2);
  await page.mouse.down();
  await page.mouse.move(moved!.x + moved!.width / 2, moved!.y + 72, { steps: 6 });
  await page.mouse.up();
  const stretched = await frame.boundingBox();
  expect(stretched!.height).toBeLessThan(moved!.height - 40);
  expect(stretched!.y).toBeGreaterThan(moved!.y + 40);
  expect(stretched!.y + stretched!.height).toBeCloseTo(moved!.y + moved!.height, 0);

  // 关掉再开，窗口还在刚才的位置和大小。
  await page.locator('wg-settings-window .buttons .close').click();
  await expect(page.locator('wg-settings-window')).toHaveCount(0);
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const reopened = await frame.boundingBox();
  expect(reopened!.x).toBeCloseTo(stretched!.x, 0);
  expect(reopened!.y).toBeCloseTo(stretched!.y, 0);
  expect(reopened!.width).toBeCloseTo(stretched!.width, 0);
  expect(reopened!.height).toBeCloseTo(stretched!.height, 0);
});

test('设置窗口可最大化与还原', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const frame = page.locator('wg-settings-window .window');
  await expect(frame).toBeVisible();
  const before = await frame.boundingBox();
  expect(before).not.toBeNull();

  await page.locator('wg-settings-window .buttons .maximize').click();
  await expect(frame).toHaveAttribute('data-maximized', 'true');
  await expect(page.locator('wg-settings-window .grip')).toHaveCount(0);
  const area = await page.evaluate(() => {
    const shell = document.querySelector('wg-shell')!;
    const layer = shell.shadowRoot!.querySelector('.window-layer')!.getBoundingClientRect();
    return {
      x: Math.round(layer.x), y: Math.round(layer.y),
      width: Math.round(layer.width), height: Math.round(layer.height),
    };
  });
  const full = await frame.boundingBox();
  expect(full!.x).toBeCloseTo(area.x, 0);
  expect(full!.y).toBeCloseTo(area.y, 0);
  expect(full!.width).toBeCloseTo(area.width, 0);
  expect(full!.height).toBeCloseTo(area.height, 0);

  await page.locator('wg-settings-window .buttons .maximize').click();
  await expect(frame).toHaveAttribute('data-maximized', 'false');
  const restored = await frame.boundingBox();
  expect(restored!.x).toBeCloseTo(before!.x, 0);
  expect(restored!.y).toBeCloseTo(before!.y, 0);
  expect(restored!.width).toBeCloseTo(before!.width, 0);
  expect(restored!.height).toBeCloseTo(before!.height, 0);
});

test('窗口四边向宿主请求缩放', async ({ page }) => {
  await page.mouse.move(12, 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(() => called(page, 'window.resize', { edge: 'top' })).toBe(true);

  await page.mouse.move(2, 300);
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(() => called(page, 'window.resize', { edge: 'left' })).toBe(true);
});

test('文件菜单先吃 Esc，再按一次才关设置窗口', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const window = page.locator('wg-settings-window');
  await expect(window).toBeVisible();

  await page.locator('wg-titlebar .menu', { hasText: '文件' }).getByRole('button', { name: '文件' }).click();
  await expect(page.getByRole('menuitem', { name: '打开工作流项目' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem', { name: '打开工作流项目' })).toHaveCount(0);
  await expect(window).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(window).toHaveCount(0);
});

test('设置页自定义主题可改强调色', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const theme = page.locator('wg-settings .card').filter({ hasText: '主题' }).first();
  await theme.locator('select').selectOption('custom');
  const accent = theme.locator('input[type="color"]');
  await expect(accent).toBeVisible();
  await accent.fill('#ff0000');
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('theme.set')))
    .toBe(true);
});

test('设置分类跳转到对应卡片而不是相邻段落', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const rail = page.locator('wg-settings .rail');
  for (const [label, section] of [
    ['输入行为', 'input'],
    ['悬浮菜单', 'menu'],
    ['轮盘菜单', 'wheel'],
  ] as const) {
    await test.step(label, async () => {
      await rail.getByRole('button', { name: label }).click();
      await expect(rail.locator('button[aria-current="true"]')).toHaveText(label);
      await expect.poll(async () => {
        const content = await page.locator('wg-settings .pane > .content').boundingBox();
        const card = await page.locator(`wg-settings [data-settings-section="${section}"]`).first()
          .boundingBox();
        return content && card ? Math.abs(card.y - content.y) : Number.POSITIVE_INFINITY;
      }).toBeLessThan(4);
    });
  }

  await test.step('存储位置', async () => {
    await rail.getByRole('button', { name: '存储位置' }).click();
    await expect(rail.locator('button[aria-current="true"]')).toHaveText('存储位置');
    const content = page.locator('wg-settings .pane > .content');
    await expect.poll(async () => content.evaluate((element) => {
      return element.scrollTop + element.clientHeight >= element.scrollHeight - 2;
    })).toBe(true);
  });
});

test('设置页内编辑轮盘扇区与动作', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const wheel = page.locator('wg-settings .card').filter({ hasText: '轮盘扇区与动作' }).first();
  await expect(wheel.locator('.wheel-rings .sector').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: '预览轮盘', exact: true })).toHaveCount(0);
  const slider = page.locator('wg-settings .slider-row');
  await expect(slider).toBeVisible();
  expect((await slider.boundingBox())?.width ?? 0).toBeGreaterThan(400);
  await wheel.locator('.wheel-slot').nth(1).click();
  const editor = wheel.locator('.slot-editor');
  await expect(editor).toBeVisible();
  await editor.locator('select').selectOption({ label: '备份' });
  await editor.locator('input').fill('备用动作');
  await editor.locator('fluent-button', { hasText: '保存' }).click();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.wheel.slot.set')))
    .toBe(true);
});

test('窗口规则对话框可 Esc 或右上角关闭，选中窗口有勾选标记', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const rules = page.locator('wg-settings .card').filter({ hasText: '悬浮菜单窗口规则' }).first();
  await rules.locator('fluent-button', { hasText: '新增规则' }).click();

  const dialog = page.locator('wg-window-rule .dialog');
  await expect(dialog).toBeVisible();
  const first = dialog.locator('.window').first();
  await first.click();
  await expect(first).toHaveAttribute('aria-selected', 'true');
  await expect(first.locator('.tick')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('wg-window-rule')).toHaveCount(0);
  await expect(page.locator('wg-settings-window')).toBeVisible();

  await rules.locator('fluent-button', { hasText: '新增规则' }).click();
  await expect(dialog).toBeVisible();
  await dialog.locator('.dialog-head .close').click();
  await expect(page.locator('wg-window-rule')).toHaveCount(0);
});

test('设置项的 info 说明可悬停打开，Esc 或点别处收起', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const row = page.locator('wg-settings .hotkey').first();
  const info = row.locator('wg-info-hint .hint-button');
  await info.hover();

  const bubble = row.locator('wg-info-hint .hint-bubble');
  await expect(bubble).toBeVisible();
  await expect(bubble).toContainText('全局快捷键');

  await page.keyboard.press('Escape');
  await expect(bubble).toHaveCount(0);
  await expect(page.locator('wg-settings-window')).toBeVisible();

  await info.click();
  await expect(bubble).toBeVisible();
  await page.locator('wg-settings .header input').click();
  await expect(bubble).toHaveCount(0);
});

test('设置搜索隐藏不匹配的卡片并给出空结果，分类标出当前段落', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const rail = page.locator('wg-settings .rail');
  await expect(rail.locator('button[aria-current="true"]')).toHaveText('语言与启动');

  await rail.getByRole('button', { name: '存储位置' }).click();
  await expect(rail.locator('button[aria-current="true"]')).toHaveText('存储位置');

  const search = page.locator('wg-settings .header input');
  await search.fill('zzzz-not-a-setting');
  await expect(page.locator('wg-settings .no-match')).toHaveText('没有匹配你输入内容的设置项。');
  await expect(page.locator('wg-settings .card:not([hidden])')).toHaveCount(0);
  await expect(page.locator('wg-settings .card').first()).toBeHidden();

  await search.fill('驱动');
  await expect(page.locator('wg-settings .no-match')).toHaveCount(0);
  await expect(page.locator('wg-settings .card', { hasText: '驱动级输入' })).toBeVisible();
  await expect(page.locator('wg-settings .card', { hasText: '主题' }).first()).toBeHidden();
});

test('设置页内编辑悬浮菜单与窗口规则', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const menu = page.locator('wg-settings .card').filter({ hasText: '悬浮菜单' }).first();
  await menu.locator('fluent-button', { hasText: '鼠标中键按下（默认）' }).click();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.menu.capture')))
    .toBe(true);
  await menu.locator('fluent-switch').first().click();
  await expect
    .poll(async () => page.evaluate(() =>
      window.__mock!.seen.includes('settings.menu.onlyInPrograms')))
    .toBe(true);

  const rules = page.locator('wg-settings .card').filter({ hasText: '悬浮菜单窗口规则' }).first();
  await expect(rules.getByText('分页在悬浮菜单里管理；右键页码可以删除。')).toBeVisible();
  await expect(rules.locator('fluent-button', { hasText: '新增一页' })).toHaveCount(0);
  await rules.locator('fluent-button', { hasText: '新增规则' }).click();
  const dialog = page.locator('wg-window-rule');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.window').first()).toContainText('Notepad');
  await dialog.locator('.window').first().click();
  await dialog.locator('fluent-button', { hasText: '使用这个窗口' }).click();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.menu.rule.add')))
    .toBe(true);
});

test('设置页可编辑禁用轮盘的程序规则', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const wheel = page.locator('wg-settings .card').filter({ hasText: '轮盘扇区与动作' }).first();
  await wheel.locator('fluent-button', { hasText: '新增禁用程序' }).click();
  const dialog = page.locator('wg-window-rule');
  await expect(dialog).toBeVisible();
  await dialog.locator('.window').first().click();
  await dialog.locator('fluent-button', { hasText: '使用这个窗口' }).click();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.wheel.blocked.add')))
    .toBe(true);

  const blocked = wheel.locator('.blocked-rules .rule').first();
  await expect(blocked).toContainText('Notepad');
  await blocked.locator('fluent-button', { hasText: '编辑规则' }).click();
  await expect(dialog).toBeVisible();
  await dialog.locator('fluent-button', { hasText: '使用这个窗口' }).click();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.wheel.blocked.edit')))
    .toBe(true);
});

test('设置页可新增禁用悬浮菜单的程序并预览下半区', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const rules = page.locator('wg-settings .card').filter({ hasText: '悬浮菜单窗口规则' }).first();
  await rules.locator('fluent-button', { hasText: '新增禁用程序' }).click();
  const dialog = page.locator('wg-window-rule');
  await expect(dialog).toBeVisible();
  await dialog.locator('.window').first().click();
  await dialog.locator('fluent-button', { hasText: '使用这个窗口' }).click();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.menu.rule.add')))
    .toBe(true);
  await expect(rules.locator('.rule').filter({ hasText: '悬浮菜单禁止呼出' })).toBeVisible();

  await rules.locator('.rule-text').nth(1).click();
  const preview = rules.locator('wg-menu-preview');
  await expect(preview.locator('.preview-grid')).toBeVisible();
  await preview.locator('.preview-dot').nth(1).click();
  await expect(preview.locator('.preview-cell').nth(1)).toHaveText('备份');
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.menu.preview')))
    .toBe(true);
});

test('设置页可改驱动与画面来源', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const driver = page.locator('wg-settings .card').filter({ hasText: '驱动级输入' }).first();
  await driver.locator('fluent-button', { hasText: '下载驱动' }).click();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.calls.some((call) =>
      call.method === 'app.openExternal'
      && call.params.url === 'https://github.com/vadimgrn/usbip-win2/releases')))
    .toBe(true);
  await driver.locator('fluent-switch').first().click();
  const reading = page.locator('wg-settings .card').filter({ hasText: '窗口画面' }).first();
  await reading.locator('select').nth(0).selectOption('PrintWindow');
  await reading.locator('select').nth(1).selectOption('Gdi');

  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.filter((name) => name === 'settings.update').length))
    .toBeGreaterThanOrEqual(3);
});

test('设置页可打开存储位置', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  await expect(page.locator('wg-settings .storage-row')).toHaveCount(1);
  await page.locator('wg-settings .storage-row fluent-button', { hasText: '打开' }).click();
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.openFolder')))
    .toBe(true);
});

test('设置页可捕获系统热键', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const hotkey = page.locator('wg-settings .hotkey').first();
  await hotkey.locator('fluent-button', { hasText: '设置快捷键' }).click();
  await page.keyboard.press('Control+Alt+F9');
  await expect(hotkey.locator('wg-hotkey-keys .key')).toHaveText(['Ctrl', 'Alt', 'F9']);
  await expect(hotkey.locator('wg-hotkey-keys .plus')).toHaveCount(2);
  await expect(page.locator('wg-nav .system .hotkey')).toContainText('Alt');
});

test('设置页可改语言与主题', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const general = page.locator('wg-settings .card').first();
  await general.locator('select').selectOption('en');
  const theme = page.locator('wg-settings .card')
    .filter({ has: page.getByRole('heading', { name: 'Theme', exact: true }) }).first();
  await theme.locator('select').selectOption('light');
  const material = theme.locator('fluent-switch').first();
  await expect(material).toHaveJSProperty('checked', false);
  await material.click();
  await expect(material).toHaveJSProperty('checked', true);
  await expect(page.locator('wg-settings-window .name')).toHaveText('Settings');

  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.filter((name) => name === 'settings.update').length))
    .toBeGreaterThanOrEqual(1);
  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('theme.set')))
    .toBe(true);
});

test('设置页可开关自动保存项目', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  const general = page.locator('wg-settings .card').first();
  const autoSave = general.locator('fluent-switch').nth(1);
  await expect(autoSave).toHaveJSProperty('checked', true);
  await autoSave.click();

  await expect
    .poll(() => page.evaluate(() => window.__mock!.calls.some((call) =>
      call.method === 'settings.update'
      && (call.params as { patch?: { autoSaveProject?: boolean } }).patch?.autoSaveProject === false)))
    .toBe(true);
});

test('设置页可改常规与画面选项', async ({ page }) => {
  await page.locator('wg-nav .activity button[aria-label="设置"]').click();
  await expect(page.locator('wg-settings-window .name')).toHaveText('设置');
  const general = page.locator('wg-settings .card').first();
  await general.locator('fluent-switch').first().click();
  const frames = page.locator('wg-settings .card')
    .filter({ has: page.getByRole('heading', { name: '画面捕获', exact: true }) }).first();
  await frames.locator('fluent-switch').first().click();
  await frames.locator('input[type="number"]').first().fill('30');
  await frames.locator('input[type="number"]').first().press('Tab');

  await expect
    .poll(async () => page.evaluate(() => window.__mock!.seen.includes('settings.update')))
    .toBe(true);
});
