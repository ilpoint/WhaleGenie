import { describe, expect, it } from 'vitest';
import { WgActionSources } from '../src/features/graph/popup/action-sources.js';
import { popup } from '../src/features/graph/popup/popup-store.js';
import type { EditorActionRow, PopupDraft, PopupFeed } from '../src/features/graph/popup/popup-types.js';
import { bridge, type BridgeApi } from '../src/shared/bridge/bridge.js';

/**
 * The section that says where a node's values come from: the input pin of every parameter some
 * result could feed and, behind the pin, the choice between typing a value and taking a named
 * result of an earlier node.
 */
const choice: PopupFeed = { param: 'ms', from: { node: 'n1', port: 'result:elapsed' }, source: '等待条件' };
const nothing: PopupDraft = { feeds: [], pins: [], sources: { ms: [choice] } };

let actionKey = 'control.delay';

bridge.connect({
  call: async <T>(): Promise<T> => ({ open: true, canConfirm: true, page: 'base', actionKey }) as unknown as T,
  on: () => () => {},
} as unknown as BridgeApi);

function rows(...names: string[]): EditorActionRow[] {
  return [{ cells: names.map((name) => ({ name, label: name })) }] as unknown as EditorActionRow[];
}

async function mount(draft: PopupDraft = nothing, names: string[] = ['ms']): Promise<WgActionSources> {
  await popup.action.openNode({ nodes: [] }, 'n2', 'demo', draft);
  const section = new WgActionSources();
  section.rows = rows(...names);
  document.body.append(section);
  await section.updateComplete;
  return section;
}

function line(section: WgActionSources, name: string) {
  const root = section.shadowRoot!.querySelector(`.source-line[data-parameter="${name}"]`);
  if (!root) {
    throw new Error(`no line for ${name}`);
  }

  return {
    pin: root.querySelector<HTMLInputElement>('input[type="checkbox"]')!,
    select: root.querySelector<HTMLSelectElement>('select')!,
    options: [...root.querySelectorAll('option')].map((option) => option.value),
  };
}

function choose(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event('change'));
}

describe('where the values of a node come from', () => {
  it('lists a parameter that has no pin with its choice closed', async () => {
    const section = await mount();

    const ms = line(section, 'ms');
    expect(ms.pin.checked).toBe(false);
    expect(ms.pin.disabled).toBe(false);
    expect(ms.select.disabled).toBe(true);
    expect(ms.options).toEqual(['', '0']);
  });

  it('opens the choice when the pin is turned on', async () => {
    const section = await mount();

    popup.action.setPin('ms', true);
    await section.updateComplete;

    const ms = line(section, 'ms');
    expect(ms.pin.checked).toBe(true);
    expect(ms.select.disabled).toBe(false);
  });

  it('keeps the pin of a linked parameter fixed and shows the source it has', async () => {
    const section = await mount({ feeds: [choice], pins: [], sources: { ms: [choice] } });

    const ms = line(section, 'ms');
    expect(ms.pin.checked).toBe(true);
    expect(ms.pin.disabled).toBe(true);
    expect(ms.select.value).toBe('0');
  });

  it('links the parameter when a source is chosen and drops the link for a typed value', async () => {
    const section = await mount();
    popup.action.setPin('ms', true);
    await section.updateComplete;

    choose(line(section, 'ms').select, '0');
    expect(popup.get().feeds).toEqual([choice]);

    await section.updateComplete;
    choose(line(section, 'ms').select, '');
    expect(popup.get().feeds).toEqual([]);
  });

  it('lists only the parameters some result could feed', async () => {
    actionKey = 'control.repeat';
    try {
      const section = await mount(nothing, ['times', 'intervalMs', 'returns', 'body']);

      expect([...section.shadowRoot!.querySelectorAll('.source-line')]
        .map((row) => row.getAttribute('data-parameter'))).toEqual(['times', 'intervalMs']);
    } finally {
      actionKey = 'control.delay';
    }
  });
});
