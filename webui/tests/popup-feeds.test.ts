import { beforeEach, describe, expect, it } from 'vitest';
import { popup } from '../src/features/graph/popup/popup-store.js';
import type { PopupFeed } from '../src/features/graph/popup/popup-types.js';
import { bridge, type BridgeApi } from '../src/shared/bridge/bridge.js';

/**
 * The node form and the graph's data edges. The host's draft is a step and has no edges, so the
 * page tells the popup which parameters the graph feeds and which of them the person dropped.
 */
const feeds: PopupFeed[] = [
  { param: 'ms', from: { node: 'n1', port: 'result:elapsed' }, source: '等待条件' },
  { param: 'note', from: { node: 'n1', port: 'result:text' }, source: '等待条件' },
];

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

    return { open: true, canConfirm, page: 'base' } as unknown as T;
  },
  on: () => () => {},
} as unknown as BridgeApi);

async function open(): Promise<void> {
  await popup.action.openNode({ nodes: [node] }, 'n2', 'demo', feeds);
}

describe('the node form and the data edges into its node', () => {
  beforeEach(() => {
    calls.length = 0;
    canConfirm = true;
  });

  it('opens a draft with the parameters the graph feeds', async () => {
    await open();

    expect(calls[0]?.method).toBe('editor.actionOpen');
    expect(popup.get().feeds).toEqual(feeds);
    expect(popup.get().cut).toEqual([]);
  });

  it('moves a parameter from the feeds to the cut when its link is dropped, once', async () => {
    await open();

    popup.action.cutFeed('ms');
    popup.action.cutFeed('ms');

    expect(popup.get().cut).toEqual(['ms']);
  });

  it('confirms with the links that survived and the parameters that were cut', async () => {
    await open();
    popup.action.cutFeed('ms');

    const result = await popup.action.confirmAction();

    expect(result?.node).toEqual(node);
    expect(result?.feeds).toEqual([feeds[1]]);
    expect(result?.cut).toEqual(['ms']);
    expect(popup.get().actionForm).toBeNull();
    expect(popup.get().feeds).toEqual([]);
    expect(popup.get().cut).toEqual([]);
  });

  it('confirms with every link when none was dropped', async () => {
    await open();

    const result = await popup.action.confirmAction();

    expect(result?.feeds).toEqual(feeds);
    expect(result?.cut).toEqual([]);
  });

  it('does not confirm while the form itself refuses', async () => {
    canConfirm = false;
    await open();
    popup.action.cutFeed('ms');

    expect(await popup.action.confirmAction()).toBeNull();
    expect(calls.some((call) => call.method === 'editor.actionConfirm')).toBe(false);
    expect(popup.get().cut).toEqual(['ms']);
  });

  it('forgets the links of a draft that is dropped', async () => {
    await open();
    popup.action.cutFeed('ms');

    await popup.action.cancelAction();

    expect(popup.get().feeds).toEqual([]);
    expect(popup.get().cut).toEqual([]);
  });

  it('opens a new step with nothing fed', async () => {
    await open();

    await popup.action.openAction('control.note');

    expect(popup.get().feeds).toEqual([]);
    expect(popup.get().cut).toEqual([]);
  });
});
