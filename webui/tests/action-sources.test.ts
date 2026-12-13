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
const choice: PopupFeed = { param: 'dataText', from: { node: 'n1', port: 'result:encoded' }, source: '编码' };
const nothing: PopupDraft = { feeds: [], pins: [], sources: { dataText: [choice] } };

let actionKey = 'data.base64Encode';

bridge.connect({
  call: async <T>(): Promise<T> => ({ open: true, canConfirm: true, page: 'base', actionKey }) as unknown as T,
  on: () => () => {},
} as unknown as BridgeApi);

function rows(...names: string[]): EditorActionRow[] {
  return [{ cells: names.map((name) => ({ name, label: name })) }] as unknown as EditorActionRow[];
}

async function mount(draft: PopupDraft = nothing, names: string[] = ['dataText']): Promise<WgActionSources> {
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

    const field = line(section, 'dataText');
    expect(field.pin.checked).toBe(true);
    expect(field.pin.disabled).toBe(true);
    expect(field.select.disabled).toBe(false);
    expect(field.options).toEqual(['', '0']);
  });

  it('opens the choice when the pin is turned on', async () => {
    const section = await mount();

    popup.action.setPin('dataText', true);
    await section.updateComplete;

    const field = line(section, 'dataText');
    expect(field.pin.checked).toBe(true);
    expect(field.select.disabled).toBe(false);
  });

  it('keeps the pin of a linked parameter fixed and shows the source it has', async () => {
    const section = await mount({ feeds: [choice], pins: [], sources: { dataText: [choice] } });

    const field = line(section, 'dataText');
    expect(field.pin.checked).toBe(true);
    expect(field.pin.disabled).toBe(true);
    expect(field.select.value).toBe('0');
  });

  it('links the parameter when a source is chosen and drops the link for a typed value', async () => {
    const section = await mount();
    popup.action.setPin('dataText', true);
    await section.updateComplete;

    choose(line(section, 'dataText').select, '0');
    expect(popup.get().feeds).toEqual([choice]);

    await section.updateComplete;
    choose(line(section, 'dataText').select, '');
    expect(popup.get().feeds).toEqual([]);
  });

  it('lists only the parameters some result could feed', async () => {
    actionKey = 'control.delay';
    try {
      const section = await mount(nothing, ['ms']);

      expect([...section.shadowRoot!.querySelectorAll('.source-line')]).toEqual([]);
    } finally {
      actionKey = 'data.base64Encode';
    }
  });
});
