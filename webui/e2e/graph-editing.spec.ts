import { expect, test, type Page } from '@playwright/test';

// The graph page driven the way a person drives it: nodes are added from the palette, values are
// typed into the node, ports are dragged together, and what the page then shows is what is asserted.
// The bridge is the mock host; the behaviour under test is the page's own.

const EDITOR = '/?bridge=mock&window=workbench#editor';

// Two nodes side by side need more room than the default window gives the canvas.
test.use({ viewport: { width: 1920, height: 1080 } });

// The canvas always draws the entry marker; an action node is one the file holds.
const ACTION = '.react-flow__node-action';
const MARKER = '.react-flow__node-entry';

async function openEditor(page: Page): Promise<void> {
  await page.goto(EDITOR);
  await expect(page.locator('wg-graph-page wg-graph-workbench')).toBeVisible();
  await expect(page.locator('.react-flow')).toBeVisible();
}

async function addAction(page: Page, key: string): Promise<void> {
  await page.locator(`wg-graph-page .palette .action[title="${key}"]`).first().click();
  await expect(page.locator(ACTION)).not.toHaveCount(0);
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

async function typeInNode(page: Page, index: number, value: string): Promise<void> {
  const input = page.locator(ACTION).nth(index).locator('input').first();
  await input.fill(value);
  await input.press('Tab');
}

async function dragNode(page: Page, index: number, dx: number, dy: number): Promise<void> {
  const title = page.locator(ACTION).nth(index).locator('.flow-node-title span');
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

/** Drags the first action's execution output onto the second action's execution input. */
async function connectActions(page: Page): Promise<void> {
  await dragHandle(
    page,
    `${ACTION} >> nth=0 >> .flow-handle.exec.react-flow__handle-right`,
    `${ACTION} >> nth=1 >> .flow-handle.exec.react-flow__handle-left`,
  );
}

test('画布上常驻入口节点：空图时独自停在画布上，入口动作被删后入口交给它后面那一步', async ({ page }) => {
  await openEditor(page);

  // A graph with nothing in it shows the marker, the hint and the problem that says what is missing.
  await expect(page.locator(ACTION)).toHaveCount(0);
  await expect(page.locator(MARKER)).toBeVisible();
  await expect(page.locator('wg-graph-workbench .empty')).toBeVisible();
  await expect.poll(() => readProblems(page)).toContain('EntryMissing');

  await addAction(page, 'control.delay');
  await addAction(page, 'control.note');
  await dragNode(page, 1, 240, 60);
  await connectActions(page);

  await expect(page.locator('.react-flow__edge.entry')).toHaveCount(1);
  await expect(page.locator('wg-graph-workbench .empty')).toHaveCount(0);
  const before = await readDocument(page);
  expect(before.entry).toBe(before.nodes[0].id);

  // Deleting the entry hands it to the step that ran after it, and the marker follows.
  await page.locator(ACTION).first().locator('.flow-node-title span').click();
  await page.keyboard.press('Delete');
  await expect(page.locator(ACTION)).toHaveCount(1);

  const after = await readDocument(page);
  expect(after.nodes).toHaveLength(1);
  expect(after.nodes[0].id).toBe(before.nodes[1].id);
  expect(after.entry).toBe(after.nodes[0].id);
  await expect(page.locator('.react-flow__edge.entry')).toHaveCount(1);
  await expect.poll(() => readProblems(page)).not.toContain('EntryHasIncoming');
});

test('行表参数在参数面板里按列编辑：加一行、填值、删一行', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.runMacro');
  await page.locator(ACTION).first().locator('.flow-node-title span').click();

  const table = page.locator('wg-node-params .rows[data-field="arguments"]');
  await expect(table).toBeVisible();
  await table.locator('button[data-action="add-row"]').click();
  await expect(table.locator('.row')).toHaveCount(1);

  const name = table.locator('input[data-role="name"]');
  await name.fill('数量');
  await name.press('Tab');
  const value = table.locator('input[data-role="value"]');
  await value.fill('3');
  await value.press('Tab');

  await expect.poll(async () => (await readDocument(page)).nodes[0].params.arguments)
    .toEqual([{ name: '数量', value: '3', given: false }]);

  await table.locator('button[data-action="remove-row"]').click();
  await expect.poll(async () => (await readDocument(page)).nodes[0].params.arguments).toEqual([]);
});

test('从动作面板添加的节点出现在画布上，带着它的端口并成为入口', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');

  await expect(page.locator(ACTION)).toHaveCount(1);
  const node = page.locator(ACTION).first();
  await expect(node.locator('.flow-handle.exec')).toHaveCount(2);
  await expect(node.locator('.flow-handle.param')).toHaveCount(1);
  // The entry is the canvas's marker in front of that node, not a node of the file.
  await expect(page.locator(MARKER)).toBeVisible();
  await expect(page.locator('.react-flow__edge.entry')).toHaveCount(1);

  const document = await readDocument(page);
  expect(document.nodes).toHaveLength(1);
  expect(document.nodes[0].type).toBe('control.delay');
  expect(document.entry).toBe(document.nodes[0].id);
});

test('在节点里填上必填参数后问题清空，保存宏可用', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await expect.poll(() => readProblems(page)).toContain('MissingParameter');

  await typeInNode(page, 0, '2500');

  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms).toBe(2500);
  await expect.poll(() => readProblems(page)).toEqual([]);
  await expect(page.getByRole('button', { name: '保存宏' })).toBeEnabled();
});

test('把执行出口拖到另一个节点的执行入口，第二个节点不再是孤立的', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await addAction(page, 'control.note');
  await dragNode(page, 1, 240, 60);
  await expect.poll(() => readProblems(page)).toContain('NoIncomingExec');

  await connectActions(page);

  await expect(page.locator('.react-flow__edge:not(.entry)')).toHaveCount(1);
  await expect.poll(() => readProblems(page)).not.toContain('NoIncomingExec');
  const document = await readDocument(page);
  expect(document.edges).toHaveLength(1);
  expect(document.edges[0].kind).toBe('exec');
});

test('撤销与重做把节点里改的值拿回再放回', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.delay');
  await typeInNode(page, 0, '2500');
  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms).toBe(2500);

  await page.getByRole('button', { name: '撤销' }).click();
  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms ?? null).toBeNull();

  await page.getByRole('button', { name: '重做' }).click();
  await expect.poll(async () => (await readDocument(page)).nodes[0].params.ms).toBe(2500);
});

test('容器的子列表在同一块画布上打开成子图，加节点后能回到宏这一层', async ({ page }) => {
  await openEditor(page);
  await addAction(page, 'control.if');
  await page.locator(ACTION).first().locator('.flow-node-title span').click();
  await page.getByRole('button', { name: '编辑子图' }).first().click();

  await expect(page.locator('.crumbs')).toBeVisible();
  await expect(page.locator(ACTION)).toHaveCount(0);
  await expect(page.locator(MARKER)).toBeVisible();
  await addAction(page, 'control.delay');
  await expect(page.locator(ACTION)).toHaveCount(1);

  await page.locator('.crumbs button[data-depth="0"]').click();
  await expect(page.locator('.crumbs')).toHaveCount(0);
  await expect(page.locator(ACTION)).toHaveCount(1);
  const document = await readDocument(page);
  expect(Object.keys(document.nodes[0].lists)).toContain('then');
  expect(document.nodes[0].lists.then.nodes).toHaveLength(1);
});
