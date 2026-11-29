import { expect, test, type Page } from '@playwright/test';

/**
 * 取景浮层：宿主推 lookpick.request，页面画冻结画面、框、放大镜和颜色行；答案经
 * lookpick.confirm / lookpick.cancel 回去。真画面由 C# 截图，这里用一张小图守住几何与回传。
 */

const IMAGE = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">'
  + '<rect width="50" height="100" fill="#ff0000"/>'
  + '<rect x="50" width="50" height="100" fill="#00ff00"/></svg>').toString('base64')}`;

test.beforeEach(async ({ page }) => {
  await page.goto('/?bridge=mock&overlay=look-pick');
  await page.waitForFunction(() => document.querySelector('wg-look-pick') !== null);
});

function lookView(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    image: IMAGE,
    frameWidth: 100,
    frameHeight: 100,
    imageWidth: 100,
    imageHeight: 100,
    originX: 0,
    originY: 0,
    centreX: 50,
    centreY: 50,
    marks: [{ x: 10, y: 20, width: 30, height: 40, role: 'hit', score: 1, label: '' }],
    chosenIndex: 1,
    kind: 'template',
    minimum: null,
    note: '',
    source: '',
    method: 'gdi',
    pictureNumber: 0,
    pictureCount: 0,
    ...overrides,
  };
}

function request(viewOverrides: Record<string, unknown> = {},
  overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    requestId: 9,
    mode: 'offset',
    view: lookView(viewOverrides),
    entries: [],
    variables: ['dx', 'dy'],
    ...overrides,
  };
}

/** Click a picture pixel through the zoom and camera the picker fitted it at. */
async function clickImage(page: Page, x: number, y: number,
  modifiers: Array<'Shift'> = []): Promise<void> {
  const wrap = page.locator('wg-look-pick #board-wrap');
  await expect(wrap).toHaveAttribute('data-camera');
  const zoom = Number(await wrap.getAttribute('data-zoom'));
  const camera = (await wrap.getAttribute('data-camera') ?? '0,0')
    .split(',')
    .map(Number);
  await page.locator('wg-look-pick canvas.board').click({
    position: {
      x: (x - (camera[0] ?? 0) + 0.5) * zoom,
      y: (y - (camera[1] ?? 0) + 0.5) * zoom,
    },
    modifiers,
  });
}

test('偏差点选显示读数并回传相对命中中心的偏移', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('lookpick.request', payload), request({
    originX: 100,
    originY: 200,
    centreX: 150,
    centreY: 220,
  }));
  await expect(page.locator('wg-look-pick h2')).toHaveText('点在哪里');
  await page.locator('wg-look-pick canvas.board').waitFor();
  await clickImage(page, 60, 70);
  await expect(page.locator('wg-look-pick .readout')).toContainText('偏移 10, 50');

  await page.locator('wg-look-pick footer fluent-button').last().click();
  await expect.poll(() => page.evaluate(() => window.__mock!.calls.some(
    (call) => call.method === 'lookpick.confirm'
      && call.params['requestId'] === 9
      && call.params['x'] === 10
      && call.params['y'] === 50))).toBe(true);
});

test('颜色点选生成一行并可编辑后回传', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('lookpick.request', payload), request({}, { mode: 'colours' }));
  await expect(page.locator('wg-look-pick h2')).toHaveText('偏移与颜色');
  await clickImage(page, 40, 70);
  const row = page.locator('wg-look-pick .entry').first();
  await expect(row.locator('.coords')).toHaveText('-10, 20');
  await expect(row.locator('.swatch')).toHaveCount(1);
  await expect(row.locator('.swatch').first()).toHaveAttribute('title', '#FF0000');

  await row.click({ button: 'right' });
  await page.locator('wg-look-entries .context-menu button', { hasText: '编辑…' }).click();
  const input = page.locator('wg-look-pick input.entry-input');
  await expect(input).toBeVisible();
  await input.fill('-10,20,#00FF00');
  await page.locator('wg-look-pick .editor footer fluent-button').last().click();
  await expect(row.locator('.coords')).toHaveText('-10, 20');
  await expect(row.locator('.swatch').first()).toHaveAttribute('title', '#00FF00');

  await page.locator('wg-look-pick footer fluent-button').last().click();
  await expect.poll(() => page.evaluate(() => window.__mock!.calls.some(
    (call) => call.method === 'lookpick.confirm'
      && call.params['requestId'] === 9
      && Array.isArray(call.params['entries'])
      && (call.params['entries'] as string[])[0] === '-10,20,#00FF00'))).toBe(true);
});

test('未选中时连续点击可以加第二个位置', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('lookpick.request', payload), request({}, { mode: 'colours' }));
  await clickImage(page, 40, 70);
  await clickImage(page, 80, 70);

  await expect(page.locator('wg-look-entries .entry')).toHaveCount(2);
  await expect(page.locator('wg-look-entries .entry').nth(0).locator('.coords')).toHaveText('-10, 20');
  await expect(page.locator('wg-look-entries .entry').nth(1).locator('.coords')).toHaveText('30, 20');
});

test('选中一行后 Shift 点另一处加备选色', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('lookpick.request', payload), request({}, { mode: 'colours' }));
  await clickImage(page, 40, 70);
  const row = page.locator('wg-look-pick .entry').first();
  await row.click({ position: { x: 8, y: 8 } });
  await clickImage(page, 80, 70, ['Shift']);

  await expect(row).toHaveAttribute('title', '-10,20,#FF0000|#00FF00');
  await expect(row.locator('.swatch')).toHaveCount(2);
});

test('打开时带出已有颜色行', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('lookpick.request', payload), request({}, { mode: 'colours', entries: ['-10,20,#FF0000'] }));

  await expect(page.locator('wg-look-pick .readout')).toContainText('已有 1 条');
  await expect(page.locator('wg-look-entries .entry')).toHaveCount(1);
  await expect(page.locator('wg-look-entries .entry')).toHaveAttribute('title', '-10,20,#FF0000');
  await expect(page.locator('wg-look-entries .entry .coords')).toHaveText('-10, 20');
});

test('滚轮缩放画面，空白处按住拖动平移', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('lookpick.request', payload), request({
    frameWidth: 1000,
    frameHeight: 1000,
    imageWidth: 1000,
    imageHeight: 1000,
    marks: [],
    chosenIndex: 0,
    centreX: 500,
    centreY: 500,
  }));
  const canvas = page.locator('wg-look-pick canvas.board');
  await canvas.waitFor();
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error('canvas has no box');
  }
  const wrap = page.locator('wg-look-pick #board-wrap');
  const before = Number(await wrap.getAttribute('data-zoom'));
  const loupe = page.locator('wg-look-pick canvas.loupe');
  const middle = { x: box.width / 2, y: box.height / 2 };
  await canvas.hover({ position: middle });
  await expect(loupe).toBeVisible();
  const loupeBox = await loupe.boundingBox();
  expect(loupeBox?.x).toBeGreaterThan(box.x + middle.x);
  expect(loupeBox?.x).toBeLessThan(box.x + middle.x + 20);
  for (let step = 0; step < 5; step++) {
    await page.mouse.wheel(0, -120);
  }
  await expect(loupe).toBeVisible();
  const afterLoupe = await loupe.boundingBox();
  expect(afterLoupe?.x).toBeGreaterThan(box.x + middle.x);
  expect(afterLoupe?.x).toBeLessThan(box.x + middle.x + 20);

  const after = Number(await wrap.getAttribute('data-zoom'));
  expect(after).toBeGreaterThan(before);
  const markerWidth = await page.locator('wg-look-pick canvas.markers')
    .evaluate((element) => element.width);
  const viewportWidth = await wrap.evaluate((element) =>
    element.clientWidth * (window.devicePixelRatio || 1));
  expect(markerWidth).toBeLessThanOrEqual(Math.ceil(viewportWidth) + 2);
  const cameraBefore = await wrap.getAttribute('data-camera');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 140, box.y + box.height / 2 - 80);
  await page.mouse.up();
  expect(await wrap.getAttribute('data-camera')).not.toBe(cameraBefore);
});

test('右键删除一行，点列表空白取消选中', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('lookpick.request', payload), request({}, { mode: 'colours' }));
  await clickImage(page, 40, 70);
  const row = page.locator('wg-look-entries .entry').first();
  await row.click();
  await expect(row).toHaveClass(/selected/);
  await page.locator('wg-look-entries .entry-list').click({ position: { x: 5, y: 200 } });
  await expect(row).not.toHaveClass(/selected/);

  await row.click({ button: 'right' });
  await page.locator('wg-look-entries .context-menu button', { hasText: '删除' }).click();
  await expect(page.locator('wg-look-entries .entry')).toHaveCount(0);
});

test('取消回传 cancel', async ({ page }) => {
  await page.evaluate((payload) => window.__mock!.push('lookpick.request', payload), request());

  await page.locator('wg-look-pick footer fluent-button').first().click();

  await expect.poll(() => page.evaluate(() => window.__mock!.calls.some(
    (call) => call.method === 'lookpick.cancel' && call.params['requestId'] === 9))).toBe(true);
});
