import { html, render } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';
import type { EditorActionField } from '../../../src/shared/bridge/protocol.js';
import '../../../src/features/editor/action-key-rows.js';

function field(): EditorActionField {
  return {
    name: 'keySequence',
    keys: [
      { number: 1, keys: 'Ctrl+K', hold: '', gap: '' },
      { number: 2, keys: 'F8', hold: '20', gap: '100' },
    ],
  } as unknown as EditorActionField;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('key run rows', () => {
  it('shows keys above the keyboard, capture and timing controls', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    render(html`<wg-key-run-rows .field=${field()}></wg-key-run-rows>`, host);
    const rows = document.querySelector('wg-key-run-rows') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await rows.updateComplete;

    const root = rows.shadowRoot;
    expect(root?.querySelectorAll('.key-run-row')).toHaveLength(2);
    expect(root?.querySelectorAll('.key-run-head wg-hotkey-keys')).toHaveLength(2);
    expect(root?.querySelectorAll('.key-run-actions button')).toHaveLength(4);
    const inputs = [...(root?.querySelectorAll<HTMLInputElement>('.key-run-time input') ?? [])];
    expect(inputs.map((input) => input.value)).toEqual(['', '', '20', '100']);
    expect(inputs.every((input) => input.placeholder.length > 0)).toBe(true);
  });
});