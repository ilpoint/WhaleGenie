import { expect, test, type Locator, type Page } from '@playwright/test';

// The graph page driven the way a person drives it: nodes are added from the palette, values are
// typed into the node, ports are dragged together, and what the page then shows is what is asserted.
// The bridge is the mock host; the behaviour under test is the page's own.

const EDITOR = '/?bridge=mock&window=workbench#editor';

// Two nodes side by side need more room than the default window gives the canvas.
test.use({ viewport: { width: 1920, height: 1080 } });

async function openEditor(page: Page): Promise<void> {
  await page.goto(EDITOR);
  await expect(page.locator('wg-graph-page wg-graph-workbench')).toBeVisible();
  await expect(page.locator('.react-flow')).toBeVisible();
}

async function addAction(page: Page, key: string): Promise<void> {
  const card = page.locator(`wg-graph-page .palette .action[data-key="${key}"]`).first();
  if ((await card.count()) === 0) {
    // The action lives in the library's other dock.
    const flow = page.getByRole('tab', { name: '流程控制' });
    const basic = page.getByRole('tab', { name: '基础动作' });
    await ((await flow.getAttribute('aria-selected')) === 'true' ? basic : flow).click();
  }

  await card.click();
  await expect(page.locator('.react-flow__node').filter({ has: page.locator(`[data-id]`) })).not.toHaveCount(0);
}

/** The document the page holds, read through the page element wherever the shell put it. */
function readDocument(page: Page) {
  return page.evaluate(() => {
    const find = (root: Document | ShadowRoot | Element): Element | null => {
      const direct = root.querySelector('wg-graph-page');
      if (direct) {
        return direct;
      }

      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          const hit = find(el.shadowRoot);
          if (hit) {
            return hit;
          }
        }
      }

      return null;
    };

    const element = find(document) as (Element & { document?: unknown }) | null;
    return element?.document ? JSON.parse(JSON.stringify(element.document)) : null;
  });
}

function readProblems(page: Page) {
  return page.evaluate(() => {
    const find = (root: Document | ShadowRoot | Element): Element | null => {
      const direct = root.querySelector('wg-graph-page');
      if (direct) {
        return direct;
      }

      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          const hit = find(el.shadowRoot);
          if (hit) {
            return hit;
          }
        }
      }

      return null;
    };

    const element = find(document) as (Element & { problems?: { code: string }[] }) | null;
    return (element?.problems ?? []).map((problem) => problem.code);
  });
}

/**
 * Edits a node the way a person does now: double-click its title to open the node form, type the
 * value into the form's field and confirm. The card itself only shows what the node holds.
 */
async function editInPopup(page: Page, index: number, value: string): Promise<void> {
  await page.locator('.react-flow__node').nth(index).locator('.flow-node-title span[title]').dblclick();
  const popup = page.locator('wg-action-editor');
  await expect(popup).toBeVisible();

  const field = popup.locator('wg-action-page wg-action-field [data-parameter] input, '
    + 'wg-action-page wg-action-field [data-parameter] textarea').first();
  await field.fill(value);
  await field.press('Tab');

  await popup.locator('fluent-button', { hasText: '保存步骤' }).click();
  await expect(popup).toBeHidden();
}

async function dragNode(page: Page, index: number, dx: number, dy: number): Promise<void> {
  const title = page.locator('.react-flow__node').nth(index).locator('.flow-node-title span[title]');
  const box = await title.boundingBox();
  if (!box) {
    throw new Error('the node has no title on the canvas');
  }

  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 10 });
  await page.mouse.up();
}

async function dragHandle(page: Page, from: string, to: string): Promise<void> {
  const source = await page.locator(from).first().boundingBox();
  const target = await page.locator(to).first().boundingBox();
  if (!source || !target) {
    throw new Error('a port is not on the canvas');
  }

  const start = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
  const end = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await page.mouse.up();
}

// The row table of a parameter is edited in the action popup now, and the popup draws what the
// host's draft holds. The e2e mock host answers `editor.actionOpen` with one scalar field per
// action and ignores the row commands (`rowAdd`, `rowCell`, `rowRemove`), so the popup's rows
// editor cannot be driven here; this spec keeps what can be checked: the side panel is gone and
// the popup is what opens a node.
test('单击节点打开参数浮窗：五页签、拾取器和自动保存', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'vision.findImage');
  const card = page.locator('.react-flow__node').first();
  await card.locator('.flow-node-title span[title]').click();

  await expect(page.locator('wg-node-params')).toHaveCount(0);
  await expect(page.locator('wg-graph-workbench aside')).toHaveCount(0);
  await expect(card.locator('input')).toHaveCount(0);

  const popup = page.locator('wg-action-editor');
  await expect(popup).toBeVisible();
  await expect(popup.locator('.tabs button')).toHaveCount(5);
  await expect(popup.locator('.tabs button').nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(popup.locator('wg-inspector-picker-strip .card')).toHaveCount(2);
  await expect(popup.locator('footer')).toContainText('自动保存');

  await popup.locator('.tabs button').nth(1).click();
  await expect(popup.locator('.tabs button').nth(1)).toHaveAttribute('aria-selected', 'true');

  await popup.locator('.tabs button').nth(2).click();
  await expect(popup.locator('wg-action-exec')).toBeVisible();

  await popup.locator('.tabs button').nth(3).click();
  await expect(popup.locator('wg-action-returns')).toBeVisible();

  await popup.locator('.tabs button').nth(4).click();
  await expect(popup.locator('.body')).toContainText('没有');
});

test('从动作面板添加的节点出现在画布上，带着它的端口并成为入口', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');

  await expect(page.locator('.react-flow__node')).toHaveCount(1);
  const node = page.locator('.react-flow__node').first();
  await expect(node.locator('.flow-handle.exec')).toHaveCount(2);
  // ms takes a number, but a pin is drawn for it only when a link is.
  await expect(node.locator('.flow-handle.param')).toHaveCount(0);

  const document = await readDocument(page);
  expect(document.nodes).toHaveLength(1);
  expect(document.nodes[0].type).toBe('control.delay');
  expect(document.entry).toBe(document.nodes[0].id);
});

test('在节点里填上必填参数后问题清空，保存工作流可用', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.if');
  await expect.poll(() => readProblems(page)).toContain('MissingParameter');

  await editInPopup(page, 0, 'true');

  await expect.poll(async () => (await readDocument(page)).nodes[0].params.condition).toBe('true');
  await expect.poll(() => readProblems(page)).toEqual([]);
  await expect(page.getByRole('button', { name: '保存工作流' })).toBeEnabled();
});

test('新节点带着动作的默认值：延时的毫秒数，等待类动作的间隔与步骤超时', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await addAction(page, 'control.waitUntil');

  const document = await readDocument(page);
  expect(document.nodes[0].params).toEqual({ ms: 1000 });
  expect(document.nodes[1].params).toEqual({ intervalMs: 200 });
  expect(document.nodes[1].meta).toEqual({ timeoutMs: 600000 });
  await expect(page.locator('.react-flow__node').first().locator('.flow-row-value')).toHaveText('1000');
});

test('新加的节点接在流程末尾，节点和它的连线一步撤销', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await addAction(page, 'control.note');

  const document = await readDocument(page);
  expect(document.entry).toBe(document.nodes[0].id);
  expect(document.edges.map((edge: { from: { node: string }; to: { node: string } }) => [edge.from.node, edge.to.node]))
    .toEqual([[document.nodes[0].id, document.nodes[1].id]]);
  await expect.poll(() => readProblems(page)).not.toContain('NoIncomingExec');

  await page.getByRole('button', { name: '撤销上一步操作 (Ctrl + Z)' }).click();
  const undone = await readDocument(page);
  expect(undone.nodes).toHaveLength(1);
  expect(undone.edges).toHaveLength(0);
});

test('把执行出口拖到另一个节点的执行入口，第二个节点不再是孤立的', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  // A pasted copy is a node of its own: nothing leads into it until a wire does.
  await page.locator('.react-flow__node').first().locator('.flow-node-title span[title]').click();
  await page.getByRole('button', { name: '复制选中的节点' }).click();
  await page.getByRole('button', { name: '粘贴复制的节点' }).click();
  await expect(page.locator('.react-flow__node-action')).toHaveCount(2);
  // Far enough apart to tell the two nodes apart, near enough that the canvas does not pan
  // while the port is dragged: the action library and the inspector take two thirds of the width.
  await dragNode(page, 1, 140, 60);
  await expect.poll(() => readProblems(page)).toContain('NoIncomingExec');

  await dragHandle(
    page,
    '.react-flow__node >> nth=0 >> .flow-handle.exec.react-flow__handle-right',
    '.react-flow__node >> nth=1 >> .flow-handle.exec.react-flow__handle-left',
  );

  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await expect.poll(() => readProblems(page)).not.toContain('NoIncomingExec');
  const document = await readDocument(page);
  expect(document.edges).toHaveLength(1);
  expect(document.edges[0].kind).toBe('exec');
});

test('撤销与重做把节点里改的值拿回再放回', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await editInPopup(page, 0, '2500');
  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms).toBe(2500);

  await page.getByRole('button', { name: '撤销上一步操作 (Ctrl + Z)' }).click();
  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms).toBe(1000);

  await page.getByRole('button', { name: '恢复被撤销的操作 (Ctrl + Y)' }).click();
  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms).toBe(2500);
});

test('容器打开独立子图画布，面包屑可以返回父图', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.if');
  await expect(page.locator('.react-flow__node-action')).toHaveCount(1);
  await expect(page.locator('.crumbs')).toHaveCount(0);

  // The list's "＋" says where the library's next action goes.
  await page.getByRole('button', { name: '＋ then' }).click();
  await addAction(page, 'control.delay');
  await expect(page.locator('.react-flow__node-action')).toHaveCount(1);

  const document = await readDocument(page);
  expect(Object.keys(document.nodes[0].lists)).toContain('then');
  expect(document.nodes[0].lists.then.nodes).toHaveLength(1);

  // The child list opens as a canvas of its own; the parent card stays a summary.
  await page.locator('.flow-list-open').click();
  await expect(page.locator('.crumbs')).toBeVisible();
  await expect(page.locator('.react-flow__node-action')).toHaveCount(1);
  await editInPopup(page, 0, '2500');
  await expect.poll(async () => (await readDocument(page)).nodes[0].lists.then.nodes[0].params.ms).toBe(2500);

  await page.locator('.crumb-back').click();
  await expect(page.locator('.crumbs')).toHaveCount(0);
  await expect(page.locator('.react-flow__node-action')).toHaveCount(1);
});

test('工具条复制、粘贴、再制与删除选中的节点，检查器可以收起', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await page.locator('.react-flow__node').first().locator('.flow-node-title span[title]').click();

  await page.getByRole('button', { name: '复制选中的节点' }).click();
  await page.getByRole('button', { name: '粘贴复制的节点' }).click();
  await expect(page.locator('.react-flow__node-action')).toHaveCount(2);

  await page.getByRole('button', { name: '再制选中的节点' }).click();
  await expect(page.locator('.react-flow__node-action')).toHaveCount(3);

  await page.getByRole('button', { name: '删除选中的节点' }).click();
  await expect(page.locator('.react-flow__node-action')).toHaveCount(2);
  await expect.poll(async () => (await readDocument(page)).nodes).toHaveLength(2);

  await expect(page.locator('wg-graph-inspector')).toBeVisible();
  await page.getByRole('button', { name: '收起检视器' }).click();
  await expect(page.locator('wg-graph-inspector')).toHaveCount(0);
  await page.getByRole('button', { name: '显示检视器' }).click();
  await expect(page.locator('wg-graph-inspector')).toBeVisible();
});

test('独立的图文件没有触发入口：入口按钮不可用，第一个动作标为起点', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');

  await expect(page.locator('wg-trigger-add button')).toBeDisabled();
  await expect(page.locator('.react-flow__node-trigger')).toHaveCount(0);
  await expect(page.locator('.react-flow__node .flow-node-start')).toHaveText('起点');
});

test('工程里的工作流：每条触发入口一个节点并连到起点，添加入口、双击编辑、停用与删除', async ({ page }) => {
  await openEditor(page);
  const path = page.locator('wg-graph-toolbar input');
  await path.fill('demo');
  await path.press('Tab');
  await page.getByRole('button', { name: '打开工作流' }).click();
  await expect(page.locator('wg-trigger-add button')).toBeEnabled();

  await addAction(page, 'control.delay');
  await expect(page.locator('.react-flow__node-trigger')).toHaveCount(0);
  await expect(page.locator('.react-flow__node .flow-node-start')).toHaveText('起点');

  // The bar adds an entry, and the new entry opens for editing.
  await page.locator('wg-trigger-add button').click();
  await expect(page.locator('.react-flow__node-trigger')).toHaveCount(1);
  await expect(page.locator('.react-flow__edge.trigger')).toHaveCount(1);
  const details = page.locator('wg-trigger-details');
  await expect(details).toBeVisible();

  // A key binding is captured from the keyboard, and the node says what it now waits for.
  await details.locator('[data-action="capture"]').click();
  await page.keyboard.press('F8');
  await expect(page.locator('.react-flow__node-trigger .flow-trigger-summary')).toHaveText('F8');
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);

  // A second entry of another kind stands beside the first and points at the same start.
  await page.locator('wg-trigger-add select').selectOption('Menu');
  await page.locator('wg-trigger-add button').click();
  await expect(page.locator('.react-flow__node-trigger')).toHaveCount(2);
  await expect(page.locator('.react-flow__edge.trigger')).toHaveCount(2);
  await page.keyboard.press('Escape');

  // Double-clicking an entry opens its own details; switching it off marks the node.
  // Double-clicking an entry opens its own details; switching it off marks the node.
  await page.locator('.react-flow__node-trigger').first().dblclick();
  await expect(details).toBeVisible();
  await details.locator('[data-action="enabled"]').uncheck();
  await expect(page.locator('.react-flow__node-trigger .flow-trigger').first()).toHaveClass(/off/);

  // Deleting it from the window takes its node away and closes the window.
  await details.locator('[data-action="remove"]').click();
  await expect(page.locator('.react-flow__node-trigger')).toHaveCount(1);
  await expect(details).toHaveCount(0);
});

/** Opens a workflow of the project or one of a package, the way the toolbar does it. */
async function openWorkflow(page: Page, locator: string): Promise<void> {
  const path = page.locator('wg-graph-toolbar input');
  await path.fill(locator);
  await path.press('Tab');
  await page.getByRole('button', { name: '打开工作流' }).click();
  // The settings of the workflow are read once the document is adopted.
  await expect(page.locator('wg-graph-inspector wg-inspector-settings [role="tab"]')).toHaveCount(3);
}

function inspectorField(page: Page, field: string) {
  return page.locator(`wg-graph-inspector wg-inspector-settings [data-field="${field}"] input`);
}

function mockRevision(page: Page): Promise<number> {
  return page.evaluate(() => (
    window as unknown as { __mock: { graphState: { revision: number } } }
  ).__mock.graphState.revision);
}

function settingFields(page: Page): Promise<unknown[]> {
  return page.evaluate(() => (
    window as unknown as { __mock: { calls: { method: string; params: Record<string, unknown> }[] } }
  ).__mock.calls.filter((call) => call.method === 'graph.setting').map((call) => call.params['field']));
}

test('变量中心列出节点读取的变量，以及读取它的节点', async ({ page }) => {
  await openEditor(page);
  await openWorkflow(page, '演示宏');
  const used = page.locator('wg-graph-inspector wg-inspector-variables [data-variable="count"]');

  await expect(used.locator('.name')).toHaveText('Counter');
  await expect(used.locator('.raw')).toHaveText('count');
  await expect(used.locator('.uses')).toContainText('用到它的步骤：');
  await expect(used.locator('.uses')).toContainText('control.delay');
});

test('在检视器里改名，工具条显示的工作流名称跟着变，文档不重新载入', async ({ page }) => {
  await openEditor(page);
  await openWorkflow(page, 'demo');
  const name = inspectorField(page, 'name');
  await expect(name).toHaveValue('demo');
  const revision = await mockRevision(page);

  await name.fill('renamed');
  await name.press('Enter');

  await expect(page.locator('wg-graph-toolbar input')).toHaveValue('renamed');
  await expect(name).toHaveValue('renamed');
  expect(await mockRevision(page)).toBe(revision);
});

test('在检视器里修改描述：离开输入框时发送，字段显示宿主回答的值', async ({ page }) => {
  await openEditor(page);
  await openWorkflow(page, 'demo');
  const description = inspectorField(page, 'description');
  await expect(description).toHaveValue('');

  await description.fill('新的说明');
  await description.press('Tab');

  await expect(description).toHaveValue('新的说明');
  await expect.poll(() => settingFields(page)).toEqual(['description']);
});

/** The parameter blocks of the interface tab. */
function parameterRows(page: Page): Locator {
  return page.locator('wg-inspector-declarations .list[data-family="parameter"] > .row');
}

test('工作流接口：添加形参再删除', async ({ page }) => {
  await openEditor(page);
  await openWorkflow(page, 'demo');
  await page.getByRole('tab', { name: '工作流接口' }).click();
  const rows = parameterRows(page);
  await expect(rows).toHaveCount(1);

  await page.getByRole('button', { name: '添加形参' }).click();
  await expect(rows).toHaveCount(2);
  await rows.nth(1).locator('[data-action="remove"]').click();
  await expect(rows).toHaveCount(1);
});

/** A box on the page, as Playwright measures it. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The box of something that is drawn; a control that is not on the page has none. */
async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error('a control of the row is not drawn');
  }

  return box;
}

/** Whether a box lies beside nothing outside the frame: a control cut off sideways fails this. */
function withinWidth(inner: Box, frame: Box): boolean {
  return inner.x >= frame.x - 0.5 && inner.x + inner.width <= frame.x + frame.width + 0.5;
}

/** Whether a box lies inside another, allowing for the fraction of a pixel a measurement rounds to. */
function inside(inner: Box, frame: Box): boolean {
  return withinWidth(inner, frame) && inner.y >= frame.y - 0.5
    && inner.y + inner.height <= frame.y + frame.height + 0.5;
}

test('工作流接口：检视器默认宽度、最窄与最宽时，形参一行的每个控件都在检视器之内，没有横向滚动', async ({ page }) => {
  await openEditor(page);
  await openWorkflow(page, 'demo');
  await page.getByRole('tab', { name: '工作流接口' }).click();
  await page.getByRole('button', { name: '添加形参' }).click();
  const rows = parameterRows(page);
  await expect(rows).toHaveCount(2);

  const inspector = page.locator('wg-graph-inspector');
  const frame = await boxOf(inspector);
  expect(frame.width).toBe(340);

  // Every control of the first parameter: name, kind, required, default, description, up, down, remove.
  const row = rows.first();
  const control = {
    name: row.locator('wg-setting-text[data-field="name"] input'),
    kind: row.locator('select'),
    required: row.locator('input[type="checkbox"]'),
    default: row.locator('wg-setting-text[data-field="default"] input'),
    description: row.locator('wg-setting-text[data-field="description"] input'),
    up: row.getByRole('button', { name: '上移' }),
    down: row.getByRole('button', { name: '下移' }),
    remove: row.locator('[data-action="remove"]'),
  };
  const boxes: Box[] = [];
  for (const locator of Object.values(control)) {
    await expect(locator).toBeVisible();
    boxes.push(await boxOf(locator));
  }

  // None of them is cut off by the inspector's edge, and the name has room to be typed in.
  expect(boxes.filter((box) => !inside(box, frame))).toEqual([]);
  expect((await boxOf(control.name)).width).toBeGreaterThanOrEqual(80);

  // The name, the kind and the three buttons share the first line.
  const middles: number[] = [];
  for (const locator of [control.name, control.kind, control.up, control.down, control.remove]) {
    const box = await boxOf(locator);
    middles.push(box.y + box.height / 2);
  }
  expect(Math.max(...middles) - Math.min(...middles)).toBeLessThanOrEqual(1);

  // Nothing the inspector holds is wider than the inspector itself.
  const overflow = await inspector.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // The same at the narrowest and the widest width the grip gives: the lines wrap, nothing is cut off.
  const grip = page.locator('wg-graph-inspector .grip');
  const panel = page.locator('wg-inspector-declarations');
  await grip.focus();
  for (const [key, width] of [['ArrowRight', 240], ['ArrowLeft', 640]] as const) {
    for (let step = 0; step < 30 && (await boxOf(inspector)).width !== width; step += 1) {
      await page.keyboard.press(key);
    }
    await expect.poll(async () => (await boxOf(inspector)).width).toBe(width);

    const edge = await boxOf(inspector);
    const atEdge: Box[] = [];
    for (const locator of Object.values(control)) {
      atEdge.push(await boxOf(locator));
    }
    expect(atEdge.filter((box) => !withinWidth(box, edge))).toEqual([]);
    expect((await boxOf(control.name)).width).toBeGreaterThanOrEqual(80);
    expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test('包里的工作流不能改名：名称框不可用；独立的图文件没有工作流设置', async ({ page }) => {
  await openEditor(page);
  await expect(page.locator('wg-graph-inspector wg-inspector-settings .empty'))
    .toContainText('独立的图文件没有工作流设置。');

  await openWorkflow(page, 'C:/macros/demo.wgmacro');
  const name = inspectorField(page, 'name');
  await expect(name).toHaveValue('demo');
  await expect(name).toBeDisabled();
  await expect(page.locator('wg-graph-inspector wg-inspector-settings [data-field="name"] .hint'))
    .toContainText('包里的工作流在打开包的地方改名。');
});

/** Drags a card of the library onto the canvas, the way a person does: the browser delivers the drag. */
async function dragCard(page: Page, cardSelector: string, targetSelector: string): Promise<void> {
  const card = page.locator(cardSelector).first();
  if ((await card.count()) === 0) {
    // The action lives in the library's other dock.
    const flow = page.getByRole('tab', { name: '流程控制' });
    const basic = page.getByRole('tab', { name: '基础动作' });
    await ((await flow.getAttribute('aria-selected')) === 'true' ? basic : flow).click();
  }

  await card.dragTo(page.locator(targetSelector).first());
}

test('把动作卡片拖到画布上：节点加在顶层，落在松手的位置', async ({ page }) => {
  await openEditor(page);
  const pane = page.locator('.react-flow__pane');
  const target = await pane.boundingBox();
  if (!target) {
    throw new Error('the canvas is not drawn');
  }

  // Where the canvas shows the macro before the card is dropped: the view and how far it is zoomed.
  const view = await page.locator('.react-flow__viewport').evaluate((element) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(element as HTMLElement).transform);
    return { tx: matrix.m41, ty: matrix.m42, zoom: matrix.a };
  });

  await dragCard(page, 'wg-graph-page .palette .action[data-key="control.delay"]', '.react-flow__pane');

  await expect(page.locator('.react-flow__node-action')).toHaveCount(1);
  const document = await readDocument(page);
  expect(document.nodes).toHaveLength(1);
  expect(document.nodes[0].type).toBe('control.delay');
  expect(document.entry).toBe(document.nodes[0].id);

  // The node keeps the place the card was let go at, in the canvas's own coordinates: a click
  // would have put it on the library's free spot instead.
  const drop = { x: target.width / 2, y: target.height / 2 };
  const place = { x: (drop.x - view.tx) / view.zoom, y: (drop.y - view.ty) / view.zoom };
  expect(Math.abs(document.nodes[0].x - place.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(document.nodes[0].y - place.y)).toBeLessThanOrEqual(2);
});

test('把动作卡片拖进容器的子列表区域：节点加到那个列表里，并画在容器里面', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.if');
  await expect(page.locator('.react-flow__node-action')).toHaveCount(1);

  await dragCard(page, 'wg-graph-page .palette .action[data-key="control.delay"]', '.flow-list-area');

  await expect(page.locator('.react-flow__node-action')).toHaveCount(2);
  const document = await readDocument(page);
  expect(document.nodes).toHaveLength(1);
  expect(document.nodes[0].lists.then.nodes).toHaveLength(1);
  expect(document.nodes[0].lists.then.nodes[0].type).toBe('control.delay');

  // The child is drawn inside the container's card, as any step of that list is.
  const container = await page.locator('.react-flow__node-action').first().boundingBox();
  const child = await page.locator('.react-flow__node-action').nth(1).boundingBox();
  if (!container || !child) {
    throw new Error('a card is not drawn');
  }

  expect(child.x).toBeGreaterThanOrEqual(container.x);
  expect(child.y).toBeGreaterThanOrEqual(container.y);
  expect(child.x + child.width).toBeLessThanOrEqual(container.x + container.width);
  expect(child.y + child.height).toBeLessThanOrEqual(container.y + container.height);
});

test('Subflow 面板：工程里的工作流直接调用，公共 Subflow 先导入再调用', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('tab', { name: 'Subflow' }).click();

  // A workflow of the project is called by its name.
  const workflow = page.locator('wg-graph-page .palette .sub-card[data-call="登录助手"]');
  await expect(workflow).toBeVisible();
  await workflow.click();
  await expect(page.locator('.react-flow__node-action')).toHaveCount(1);
  let document = await readDocument(page);
  expect(document.nodes[0]).toMatchObject({
    type: 'control.runMacro',
    title: '登录助手',
    params: { macro: '登录助手' },
  });

  // A public Subflow has no name in this project until it is copied in.
  const published = page.locator('wg-graph-page .palette .sub-card[data-call="public.tidy"]');
  await expect(published).toBeVisible();
  await published.click();
  await expect(page.locator('.react-flow__node-action')).toHaveCount(2);
  document = await readDocument(page);
  expect(document.nodes[1]).toMatchObject({
    type: 'control.runMacro',
    title: '整理桌面',
    params: { macro: '整理桌面' },
  });

  // The copy was asked for before the node was added, and the dock now lists it with the workflows.
  const imports = await page.evaluate(() => (
    window as unknown as { __mock: { calls: { method: string; params: Record<string, unknown> }[] } }
  ).__mock.calls.filter((call) => call.method === 'graph.subflow').map((call) => call.params));
  expect(imports).toEqual([{ kind: 'import', id: 'public.tidy', version: 3, source: 'local' }]);
  await expect(page.locator('wg-graph-page .palette .sub-card[data-call="整理桌面"]')).toBeVisible();
});

test('录制面板：工具条打开面板，开始再停止录制，录到的节点加到画布上', async ({ page }) => {
  await openEditor(page);
  await page.locator('wg-graph-toolbar [data-command="record"]').click();
  const panel = page.locator('wg-graph-page .palette .record-panel');
  await expect(panel).toBeVisible();

  const record = panel.locator('[data-action="record"]');
  await expect(record).toHaveText('开始录制');
  await record.click();
  await expect(record).toContainText('停止录制');
  await record.click();

  await expect(page.locator('.react-flow__node-action')).toHaveCount(2);
  const document = await readDocument(page);
  expect(document.nodes.map((node: { type: string }) => node.type)).toEqual(['control.delay', 'input.mouseMove']);
  expect(document.entry).toBe(document.nodes[0].id);
  // What was recorded runs in the order it was done: the nodes are chained as they were captured.
  expect(document.edges.map((edge: { from: { node: string }; to: { node: string } }) => [edge.from.node, edge.to.node]))
    .toEqual([[document.nodes[0].id, document.nodes[1].id]]);
  // What the recorder writes is complete as it stands: the parameters it left to the catalogue's
  // defaults are not reported as missing.
  await expect.poll(() => readProblems(page)).not.toContain('MissingParameter');
  await expect(panel.locator('[data-action="record"]')).toHaveText('开始录制');
});

/** The data edges of the document the page holds. */
async function dataEdges(page: Page): Promise<{ from: { node: string; port: string }; to: { node: string; port: string } }[]> {
  const document = await readDocument(page);
  return document.edges.filter((edge: { kind: string }) => edge.kind === 'data');
}

test('连线传入的参数在浮窗里只读并标出来源；确定不改，文档不变；断开后填的值归节点', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.waitUntil');
  await addAction(page, 'control.delay');
  await dragNode(page, 1, 140, 60);

  await dragHandle(
    page,
    '.react-flow__node >> nth=0 >> .flow-handle.result[data-handleid="result:elapsed"]',
    '.react-flow__node >> nth=1 >> .flow-node-title',
  );
  await expect.poll(async () => (await dataEdges(page)).length).toBe(1);

  // The popup names where the value comes from and draws no field for it.
  const card = page.locator('.react-flow__node').nth(1).locator('.flow-node-title span[title]');
  const popup = page.locator('wg-action-editor');
  await card.dblclick();
  await expect(popup).toBeVisible();
  await expect(popup.locator('wg-action-sources .source-line[data-parameter="ms"]')).toHaveCount(1);
  await expect(popup.locator('wg-action-sources .source-line[data-parameter="ms"] option:checked'))
    .toContainText('elapsed');
  await expect(popup.locator('wg-action-page wg-action-field [data-parameter="ms"]')).toHaveCount(0);

  // Confirming a draft that changed nothing leaves the link and the node's own value as they were.
  await popup.locator('fluent-button', { hasText: '保存步骤' }).click();
  await expect(popup).toBeHidden();
  expect(await dataEdges(page)).toHaveLength(1);
  expect((await readDocument(page)).nodes[1].params.ms).toBe(1000);

  // Choosing to type the value brings the field back, and what is typed there is what the node keeps.
  await card.dblclick();
  await expect(popup).toBeVisible();
  await popup.locator('wg-action-sources .source-line[data-parameter="ms"] select').selectOption('');
  const field = popup.locator('wg-action-page wg-action-field [data-parameter="ms"] input').first();
  await field.fill('250');
  await field.press('Tab');
  await popup.locator('fluent-button', { hasText: '保存步骤' }).click();
  await expect(popup).toBeHidden();

  expect(await dataEdges(page)).toHaveLength(0);
  expect((await readDocument(page)).nodes[1].params.ms).toBe(250);
});

test('浮窗里打开输入引脚：节点记下它，卡片上出现引脚；再关掉就收回', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  const card = page.locator('.react-flow__node').first();
  const popup = page.locator('wg-action-editor');
  const pin = popup.locator('wg-action-sources .source-line[data-parameter="ms"] input[type="checkbox"]');
  await expect(card.locator('.flow-handle.param')).toHaveCount(0);

  await card.locator('.flow-node-title span[title]').dblclick();
  await expect(popup).toBeVisible();
  await expect(pin).not.toBeChecked();
  await pin.check();
  await popup.locator('fluent-button', { hasText: '保存步骤' }).click();
  await expect(popup).toBeHidden();

  expect((await readDocument(page)).nodes[0].pins).toEqual(['ms']);
  await expect(card.locator('.flow-handle.param')).toHaveCount(1);

  await card.locator('.flow-node-title span[title]').dblclick();
  await expect(popup).toBeVisible();
  await expect(pin).toBeChecked();
  await pin.uncheck();
  await popup.locator('fluent-button', { hasText: '保存步骤' }).click();
  await expect(popup).toBeHidden();

  expect((await readDocument(page)).nodes[0].pins).toEqual([]);
  await expect(card.locator('.flow-handle.param')).toHaveCount(0);
});

test('新节点只带默认引脚：延时的毫秒数没有引脚，查找图片的区域和窗口有', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await addAction(page, 'vision.findImage');

  // ms takes a number, but a node does not get a pin for it until a link is drawn.
  const delay = page.locator('.react-flow__node').nth(0);
  await expect(delay.locator('.flow-handle.param')).toHaveCount(0);
  await expect(delay.locator('.flow-row-name')).toHaveText(['ms']);

  // A region is drawn like a value, and it carries a pin as a place and a window rule do. The
  // values the catalogue gives are drawn; a region has none and stays empty.
  const find = page.locator('.react-flow__node').nth(1);
  await expect(find.locator('.flow-handle.param')).toHaveCount(2);
  await expect(find.locator('.flow-row-name')).toContainText(['window', 'region']);
  await expect(find.locator('.flow-row-value').first()).toHaveText('screen');
  const region = find.locator('.flow-row', { has: page.locator('.flow-row-name[title="region"]') });
  await expect(region.locator('.flow-row-value')).toHaveText('');
});

test('把线拖到卡片上：只有一个参数能接时直接连上，引脚随之出现', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.waitUntil');
  await addAction(page, 'control.delay');
  await dragNode(page, 1, 140, 60);

  const delay = page.locator('.react-flow__node').nth(1);
  await expect(delay.locator('.flow-handle.param')).toHaveCount(0);

  // The wire ends on the card, not on a port.
  await dragHandle(
    page,
    '.react-flow__node >> nth=0 >> .flow-handle.result[data-handleid="result:elapsed"]',
    '.react-flow__node >> nth=1 >> .flow-node-title',
  );

  await expect.poll(async () => (await dataEdges(page)).length).toBe(1);
  const document = await readDocument(page);
  expect((await dataEdges(page))[0].to).toEqual({ node: document.nodes[1].id, port: 'param:ms' });
  await expect(delay.locator('.flow-handle.param')).toHaveCount(1);
  await expect(delay.locator('.flow-row-linked')).toHaveText('连线传入');
});

test('把线拖到卡片上：多个参数能接时弹出选择，选中的那个连上', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'vision.findImage');
  await addAction(page, 'input.mouseClick');
  await dragNode(page, 1, 160, 60);

  await dragHandle(
    page,
    '.react-flow__node >> nth=0 >> .flow-handle.result[data-handleid="result:match"]',
    '.react-flow__node >> nth=1 >> .flow-node-title',
  );

  const menu = page.locator('.flow-choose');
  await expect(menu).toBeVisible();
  await expect(menu.locator('button')).toHaveText(['window', 'place']);
  await menu.getByRole('menuitem', { name: 'place' }).click();
  await expect(menu).toBeHidden();

  const edges = await dataEdges(page);
  expect(edges).toHaveLength(1);
  expect(edges[0].to.port).toBe('param:place');
});
