import { describe, expect, it } from 'vitest';
import type { ParamField } from '../src/features/graph/node-params.js';
import { NodeParamsPanel } from '../src/features/graph/node-params-panel.js';

function field(overrides: Partial<ParamField>): ParamField {
  return {
    name: 'ms',
    shape: 'Number',
    required: true,
    options: [],
    connected: false,
    value: 10,
    ...overrides,
  };
}

async function mount(fields: ParamField[]): Promise<NodeParamsPanel> {
  const panel = new NodeParamsPanel();
  panel.fields = fields;
  panel.label = '延时';
  document.body.append(panel);
  await panel.updateComplete;
  return panel;
}

describe('node parameter panel', () => {
  it('renders a text/number field with its label', async () => {
    const panel = await mount([field({})]);
    const input = panel.shadowRoot!.querySelector<HTMLInputElement>('input#ms');

    expect(input?.type).toBe('number');
    expect(input?.value).toBe('10');
    expect(panel.shadowRoot!.querySelector('.title')?.textContent).toContain('延时');
  });

  it('reports an edit upward', async () => {
    const panel = await mount([field({})]);
    let detail: unknown = null;
    panel.addEventListener('param-change', (event) => {
      detail = (event as CustomEvent).detail;
    });

    const input = panel.shadowRoot!.querySelector<HTMLInputElement>('input#ms')!;
    input.value = '25';
    input.dispatchEvent(new Event('change'));

    expect(detail).toEqual({ name: 'ms', value: 25 });
  });

  it('shows a connected parameter as read-only', async () => {
    const panel = await mount([field({ connected: true })]);
    expect(panel.shadowRoot!.querySelector('input#ms')).toBeNull();
    expect(panel.shadowRoot!.querySelector('.connected')).not.toBeNull();
  });

  it('emits close without changing anything', async () => {
    const panel = await mount([field({})]);
    let closed = false;
    panel.addEventListener('close', () => {
      closed = true;
    });

    panel.shadowRoot!.querySelector<HTMLButtonElement>('button[data-action="close"]')!.click();
    expect(closed).toBe(true);
  });

  it('edits the rows that name the results of a node', async () => {
    const panel = await mount([field({ name: 'returns', shape: 'Rows', rows: 'returns', resultKeys: ['encoded'], value: [{ key: 'encoded', name: 'b64' }] })]);
    const input = panel.shadowRoot!.querySelector<HTMLInputElement>('input[data-role="name"]');
    expect(input?.value).toBe('b64');
    expect(panel.shadowRoot!.querySelector('select[data-role="key"] option')?.textContent).toBe('encoded');

    let detail: unknown = null;
    panel.addEventListener('param-change', (event) => {
      detail = (event as CustomEvent).detail;
    });
    input!.value = 'saved';
    input!.dispatchEvent(new Event('change'));

    expect(detail).toEqual({ name: 'returns', value: [{ key: 'encoded', name: 'saved' }] });
  });

  it('adds a row for a result nobody has named yet and removes one again', async () => {
    const panel = await mount([field({ name: 'returns', shape: 'Rows', rows: 'returns', resultKeys: ['encoded', 'length'], value: [{ key: 'encoded', name: 'b64' }] })]);
    const seen: unknown[] = [];
    panel.addEventListener('param-change', (event) => {
      seen.push((event as CustomEvent).detail);
    });

    panel.shadowRoot!.querySelector<HTMLButtonElement>('button[data-action="add-row"]')!.click();
    panel.shadowRoot!.querySelector<HTMLButtonElement>('button[data-action="remove-row"]')!.click();

    expect(seen[0]).toEqual({ name: 'returns', value: [{ key: 'encoded', name: 'b64' }, { key: 'length', name: '' }] });
    expect(seen[1]).toEqual({ name: 'returns', value: [] });
  });

  it('says why the rows are empty while a node names no result', async () => {
    const panel = await mount([field({ name: 'returns', shape: 'Rows', rows: 'returns', resultKeys: ['encoded'], value: undefined })]);

    expect(panel.shadowRoot!.querySelector('.hint')?.textContent).toContain('Graph.ReturnsHint');
    expect(panel.shadowRoot!.querySelector('input[data-role="name"]')).toBeNull();
  });
});
