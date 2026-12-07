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

  it('emits cancel without changing anything', async () => {
    const panel = await mount([field({})]);
    let cancelled = false;
    panel.addEventListener('cancel', () => {
      cancelled = true;
    });

    panel.shadowRoot!.querySelector<HTMLButtonElement>('button[data-action="cancel"]')!.click();
    expect(cancelled).toBe(true);
  });
});
