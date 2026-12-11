import { expect, test, type Page } from '@playwright/test';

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
test('选中节点不再有侧边参数面板：节点只显示值，双击才打开动作浮窗', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.runMacro');
  const card = page.locator('.react-flow__node').first();
  await card.locator('.flow-node-title span[title]').click();

  // Nothing beside the canvas edits the node, and the card itself stays display-only.
  await expect(page.locator('wg-node-params')).toHaveCount(0);
  await expect(page.locator('wg-graph-workbench aside')).toHaveCount(0);
  await expect(card.locator('input')).toHaveCount(0);

  // Double-clicking the node is what opens the action popup that edits it.
  await card.locator('.flow-node-title span[title]').dblclick();
  const popup = page.locator('wg-action-editor');
  await expect(popup).toBeVisible();
  await expect(popup.locator('wg-action-page wg-action-field [data-parameter]').first()).toBeVisible();
});

test('从动作面板添加的节点出现在画布上，带着它的端口并成为入口', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');

  await expect(page.locator('.react-flow__node')).toHaveCount(1);
  const node = page.locator('.react-flow__node').first();
  await expect(node.locator('.flow-handle.exec')).toHaveCount(2);
  await expect(node.locator('.flow-handle.param')).toHaveCount(1);

  const document = await readDocument(page);
  expect(document.nodes).toHaveLength(1);
  expect(document.nodes[0].type).toBe('control.delay');
  expect(document.entry).toBe(document.nodes[0].id);
});

test('在节点里填上必填参数后问题清空，保存工作流可用', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await expect.poll(() => readProblems(page)).toContain('MissingParameter');

  await editInPopup(page, 0, '2500');

  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms).toBe(2500);
  await expect.poll(() => readProblems(page)).toEqual([]);
  await expect(page.getByRole('button', { name: '保存工作流' })).toBeEnabled();
});

test('把执行出口拖到另一个节点的执行入口，第二个节点不再是孤立的', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await addAction(page, 'control.note');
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
  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms ?? null).toBeNull();

  await page.getByRole('button', { name: '恢复被撤销的操作 (Ctrl + Y)' }).click();
  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms).toBe(2500);
});

test('容器的子步骤嵌套显示在容器节点里，没有面包屑', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.if');
  await expect(page.locator('.react-flow__node-action')).toHaveCount(1);
  await expect(page.locator('.crumbs')).toHaveCount(0);

  // The list's "＋" says where the library's next action goes.
  await page.getByRole('button', { name: '＋ then' }).click();
  await addAction(page, 'control.delay');
  await expect(page.locator('.react-flow__node-action')).toHaveCount(2);

  const document = await readDocument(page);
  expect(Object.keys(document.nodes[0].lists)).toContain('then');
  expect(document.nodes[0].lists.then.nodes).toHaveLength(1);

  // The child is drawn inside the container's card.
  const container = await page.locator('.react-flow__node-action').first().boundingBox();
  const child = await page.locator('.react-flow__node-action').nth(1).boundingBox();
  if (!container || !child) {
    throw new Error('a card is not drawn');
  }
  expect(child.x).toBeGreaterThanOrEqual(container.x);
  expect(child.y).toBeGreaterThanOrEqual(container.y);
  expect(child.x + child.width).toBeLessThanOrEqual(container.x + container.width);
  expect(child.y + child.height).toBeLessThanOrEqual(container.y + container.height);

  // The nested step opens the node form like any other.
  await editInPopup(page, 1, '2500');
  await expect.poll(async () => (await readDocument(page)).nodes[0].lists.then.nodes[0].params.ms).toBe(2500);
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
