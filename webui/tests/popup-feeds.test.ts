import { beforeEach, describe, expect, it } from 'vitest';
import { popup } from '../src/features/graph/popup/popup-store.js';
import type { PopupDraft, PopupFeed } from '../src/features/graph/popup/popup-types.js';
import { bridge, type BridgeApi } from '../src/shared/bridge/bridge.js';

/**
 * The node form and where a node's values come from. The host's draft is a step and has no edges
 * and no pins, so the page tells the popup what the graph says — the links the node has, the pins
 * it turned on, the results each parameter could take — and the popup hands the choices back.
 */
const linked: PopupFeed = { param: 'ms', from: { node: 'n1', port: 'result:elapsed' }, source: '等待条件' };
const other: PopupFeed = { param: 'note', from: { node: 'n1', port: 'result:text' }, source: '等待条件' };
const choice: PopupFeed = { param: 'ms', from: { node: 'n3', port: 'result:took' }, source: '另一个' };

const node = { id: 'n2', type: 'control.delay', params: { ms: 5 }, meta: {}, lists: {} };

const calls: { method: string; params: unknown }[] = [];
let canConfirm = true;

bridge.connect({
  call: async <T>(method: string, params?: unknown): Promise<T> => {
    calls.push({ method, params });
    if (method === 'editor.actionConfirm') {
      return { isNew: false, node, feeds: [] } as T;
    }

    if (method === 'editor.actionCancel') {
      return null as T;
    }

    return { open: true, canConfirm, page: 'base', actionKey: 'control.delay',
      rows: [{ cells: [{ name: 'note', columns: [{ name: 'Text' }], rows: [{ cells: [''] }], condition: { join: 'All', nodes: [], editable: true } }] }],
      advancedRows: [], returns: [], callArguments: [], meta: {} } as unknown as T;
  },
  on: () => () => {},
} as unknown as BridgeApi);

function draft(feeds: PopupFeed[] = [linked, other], pins: string[] = []): PopupDraft {
  return { feeds, pins, sources: { ms: [choice], note: [] } };
}

async function open(feeds?: PopupFeed[], pins?: string[]): Promise<void> {
  await popup.action.openNode({ nodes: [node] }, 'n2', 'demo', draft(feeds, pins));
}

describe('the node form and where the values come from', () => {
  beforeEach(() => {
    calls.length = 0;
    canConfirm = true;
  });

  it('opens a draft with the links, the pins and the choices the graph gives', async () => {
    await open([linked], ['note']);

    expect(calls[0]?.method).toBe('editor.actionOpen');
    expect(popup.get().opened).toEqual(['ms']);
    expect(popup.get().feeds).toEqual([linked]);
    expect(popup.get().pins).toEqual(['note']);
    expect(popup.get().sources['ms']).toEqual([choice]);
  });

  it('replaces the link of a parameter when another source is chosen', async () => {
    await open();

    popup.action.setSource('ms', choice);

    expect(popup.get().feeds).toEqual([choice, other]);
  });

  it('takes the link away when the value is typed here again', async () => {
    await open();

    popup.action.cutFeed('ms');

    expect(popup.get().feeds).toEqual([other]);
  });

  it('turns a pin on, and off again with the link it held', async () => {
    await open([]);

    popup.action.setPin('ms', true);
    popup.action.setSource('ms', choice);
    expect(popup.get().pins).toEqual(['ms']);

    popup.action.setPin('ms', false);
    expect(popup.get().pins).toEqual([]);
    expect(popup.get().feeds).toEqual([]);
  });

  it('confirms with the links that survived, the ones cut and the pins', async () => {
    await open();
    popup.action.cutFeed('ms');
    popup.action.setPin('note', true);

    const result = await popup.action.confirmAction();

    expect(result?.node).toEqual(node);
    expect(result?.feeds).toEqual([{ param: 'note', from: other.from }]);
    expect(result?.cut).toEqual(['ms']);
    expect(result?.pins).toEqual(['note']);
    expect(popup.get().actionForm).toBeNull();
    expect(popup.get().feeds).toEqual([]);
    expect(popup.get().pins).toEqual([]);
  });

  it('confirms a link chosen in the draft and no cut for it', async () => {
    await open([other]);

    popup.action.setSource('ms', choice);
    const result = await popup.action.confirmAction();

    expect(result?.feeds).toEqual([{ param: 'note', from: other.from }, { param: 'ms', from: choice.from }]);
    expect(result?.cut).toEqual([]);
  });

  it('holds a text field in the page and sends it with the confirmation', async () => {
    await open();

    expect(await popup.action.patchActionField('note', 'text', 'hello')).toBe(true);
    expect(popup.get().fieldDraft).toEqual({ note: { text: 'hello' } });
    expect(calls.some((call) => call.method === 'editor.action')).toBe(false);

    await popup.action.confirmAction();

    expect(calls.find((call) => call.method === 'editor.actionConfirm')?.params).toEqual({
      fields: { note: { text: 'hello' } },
      returns: {},
      windows: {},
      calls: {},
      meta: {},
      global: {},
      rows: {},
      rowOps: [],
      branches: 0,
      conditions: [],
    });
    expect(popup.get().fieldDraft).toEqual({});
  });

  it('holds a return row in the page and sends it with the confirmation', async () => {
    await open();

    expect(await popup.action.patchActionReturn('note', { ticked: true, name: 'given' })).toBe(true);
    expect(popup.get().returnDraft).toEqual({ note: { ticked: true, name: 'given' } });
    expect(calls.some((call) => call.method === 'editor.action')).toBe(false);

    await popup.action.confirmAction();

    expect(calls.find((call) => call.method === 'editor.actionConfirm')?.params).toEqual({
      fields: {},
      returns: { note: { ticked: true, name: 'given' } },
      windows: {},
      calls: {},
      meta: {},
      global: {},
      rows: {},
      rowOps: [],
      branches: 0,
      conditions: [],
    });
    expect(popup.get().returnDraft).toEqual({});
  });

  it('holds window and call changes in the page and sends them with the confirmation', async () => {
    await open();

    expect(await popup.action.applyActionWindow('window', 'name', 'Notepad')).toBe(true);
    expect(await popup.action.patchActionCallArgument('target', { given: true, value: 'n1' })).toBe(true);
    expect(popup.get().windowDraft).toEqual({ window: { choice: 'name', value: 'Notepad' } });
    expect(popup.get().callDraft).toEqual({ target: { given: true, value: 'n1' } });

    await popup.action.confirmAction();

    expect(calls.find((call) => call.method === 'editor.actionConfirm')?.params).toEqual({
      fields: {},
      returns: {},
      windows: { window: { choice: 'name', value: 'Notepad' } },
      calls: { target: { given: true, value: 'n1' } },
      meta: {},
      global: {},
      rows: {},
      rowOps: [],
      branches: 0,
      conditions: [],
    });
  });

  it('holds execution settings in the page and sends them with the confirmation', async () => {
    await open();

    expect(await popup.action.patchActionMeta('comment', 'hello')).toBe(true);
    expect(popup.get().metaDraft).toEqual({ comment: { value: 'hello', unit: '' } });

    await popup.action.confirmAction();

    expect(calls.find((call) => call.method === 'editor.actionConfirm')?.params).toEqual({
      fields: {},
      returns: {},
      windows: {},
      calls: {},
      meta: { comment: { value: 'hello', unit: '' } },
      global: {},
      rows: {},
      rowOps: [],
      branches: 0,
      conditions: [],
    });
  });

  it('holds global declaration fields in the page and sends them with the confirmation', async () => {
    await open();

    expect(await popup.action.patchActionGlobal('name', 'count')).toBe(true);
    expect(await popup.action.patchActionGlobal('type', 'Number')).toBe(true);
    expect(popup.get().globalDraft).toEqual({ name: 'count', type: 'Number' });

    await popup.action.confirmAction();

    expect(calls.find((call) => call.method === 'editor.actionConfirm')?.params).toEqual({
      fields: {},
      returns: {},
      windows: {},
      calls: {},
      meta: {},
      global: { name: 'count', type: 'Number' },
      rows: {},
      rowOps: [],
      branches: 0,
      conditions: [],
    });
  });

  it('holds a generic row cell in the page and sends it with the confirmation', async () => {
    await open();

    expect(popup.get().actionForm).not.toBeNull();
    expect(await popup.action.patchActionRow('note', 0, 'Text', 'hello')).toBe(true);
    expect(popup.get().rowDraft).toEqual({ note: { 0: { Text: 'hello' } } });

    await popup.action.confirmAction();

    expect(calls.find((call) => call.method === 'editor.actionConfirm')?.params).toEqual({
      fields: {},
      returns: {},
      windows: {},
      calls: {},
      meta: {},
      global: {},
      rows: { note: { 0: { Text: 'hello' } } },
      rowOps: [],
      branches: 0,
      conditions: [],
    });
  });

  it('holds an added branch in the page and sends it with the confirmation', async () => {
    await open();

    expect(await popup.action.addActionBranch()).toBe(true);
    expect(popup.get().branchDraft).toBe(1);

    await popup.action.confirmAction();

    expect(calls.find((call) => call.method === 'editor.actionConfirm')?.params).toEqual({
      fields: {},
      returns: {},
      windows: {},
      calls: {},
      meta: {},
      global: {},
      rows: {},
      rowOps: [],
      branches: 1,
      conditions: [],
    });
  });

  it('holds condition tree edits in the page and sends them with the confirmation', async () => {
    await open();

    expect(await popup.steps.addConditionRow('n2', 'note')).toBe(true);
    expect(popup.get().conditionOps).toHaveLength(1);

    await popup.action.confirmAction();

    expect(calls.find((call) => call.method === 'editor.actionConfirm')?.params).toEqual({
      fields: {},
      returns: {},
      windows: {},
      calls: {},
      meta: {},
      global: {},
      rows: {},
      rowOps: [],
      branches: 0,
      conditions: [{ kind: 'rowAdd', stepId: 'n2', name: 'note', path: [] }],
    });
  });

  it('does not confirm while the form itself refuses', async () => {
    canConfirm = false;
    await open();
    popup.action.cutFeed('ms');

    expect(await popup.action.confirmAction()).toBeNull();
    expect(calls.some((call) => call.method === 'editor.actionConfirm')).toBe(false);
    expect(popup.get().feeds).toEqual([other]);
  });

  it('forgets the choices of a draft that is dropped', async () => {
    await open();
    popup.action.cutFeed('ms');

    await popup.action.cancelAction();

    expect(popup.get().feeds).toEqual([]);
    expect(popup.get().pins).toEqual([]);
    expect(popup.get().opened).toEqual([]);
  });

  it('opens a new step with nothing linked and nothing pinned', async () => {
    await open();

    await popup.action.openAction('control.note');

    expect(popup.get().feeds).toEqual([]);
    expect(popup.get().pins).toEqual([]);
    expect(popup.get().sources).toEqual({});
  });
});
