import { afterEach, describe, expect, it } from 'vitest';
import { html, render } from 'lit';
import type { EditorCharacterPad, EditorKeyPad } from '../../../src/shared/bridge/protocol.js';
import { WgCharacterPad } from '../../../src/features/editor/character-pad.js';
import { WgKeyPad } from '../../../src/features/editor/key-pad.js';

function keyPad(): EditorKeyPad {
  const row = (label: string, value: string, width = 1) => ({ label, value, width });
  const rows = Array.from({ length: 6 }, (_, index) => [
    row('Key ' + String(index + 1), 'Key' + String(index + 1)),
    row('Key ' + String(index + 1) + 'b', 'Key' + String(index + 1) + 'b'),
  ]);
  rows.push([row('Insert', 'Insert'), row('Delete', 'Delete')]);
  rows.push([row('NumLock', 'NumLock'), row('Num 7', 'NumPad7')]);
  rows.push([row('Num 4', 'NumPad4'), row('Num +', 'NumPadAdd'), row('Enter', 'NumPadEnter')]);
  rows.push([row('Num 0', 'NumPad0'), row('Left', 'Left')]);
  rows.push([row('F13', 'F13'), row('MediaPlay', 'MediaPlay')]);
  return { mode: 'key', maxLength: 0, rows };
}

function characterPad(): EditorCharacterPad {
  return {
    maximumLength: 40,
    rows: [
      [
        { normal: 'a', shifted: 'A', width: 1, kind: 'char' },
        { normal: 'b', shifted: 'B', width: 1, kind: 'char' },
      ],
      [
        { normal: 'Shift', shifted: 'Shift', width: 2, kind: 'shift' },
        { normal: 'space', shifted: 'space', width: 5, kind: 'space' },
      ],
    ],
  };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('virtual keyboards', () => {
  it('lays the standard rows on a physical keyboard and keeps the extra keys below it', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    render(html`<wg-key-pad .pad=${keyPad()}></wg-key-pad>`, host);
    const pad = host.querySelector('wg-key-pad') as WgKeyPad;
    expect(pad).toBeInstanceOf(WgKeyPad);
    await pad.updateComplete;

    const root = pad.shadowRoot;
    expect(root?.querySelector('.keyboard-shell')).not.toBeNull();
    expect(root?.querySelectorAll('.function-row .keycap')).toHaveLength(2);
    expect(root?.querySelectorAll('.main-board .key-row')).toHaveLength(5);
    expect(root?.querySelector('.nav-board')).not.toBeNull();
    expect(root?.querySelector('.numpad-board')).not.toBeNull();
    expect(root?.querySelector('.num-add')).not.toBeNull();
    expect(root?.querySelector('.num-enter')).not.toBeNull();
    expect(root?.querySelector('.num-zero')).not.toBeNull();
    expect(root?.querySelector('.arrow-grid')).not.toBeNull();
    expect(root?.querySelectorAll('.extra-grid .keycap')).toHaveLength(2);

    const extra = root?.querySelector('.extra-keys');
    expect(extra?.previousElementSibling?.classList.contains('keyboard-shell')).toBe(true);
  });

  it('moves the floating keyboard by dragging its title bar', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    render(html`<wg-key-pad .pad=${keyPad()}></wg-key-pad>`, host);
    const pad = host.querySelector('wg-key-pad') as WgKeyPad;
    await pad.updateComplete;

    const head = pad.shadowRoot?.querySelector<HTMLElement>('.head');
    const card = pad.shadowRoot?.querySelector<HTMLElement>('.card');
    expect(head).not.toBeNull();
    expect(card).not.toBeNull();
    Object.defineProperty(card!, 'offsetWidth', { value: 200 });
    Object.defineProperty(card!, 'offsetHeight', { value: 100 });
    head!.setPointerCapture = () => undefined;
    head!.releasePointerCapture = () => undefined;

    const pointer = (type: string, x: number, y: number) =>
      new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    head!.dispatchEvent(pointer('pointerdown', 20, 20));
    head!.dispatchEvent(pointer('pointermove', 1640, 820));
    await pad.updateComplete;

    expect(card!.style.transform).toBe('translate(1620px, 800px)');
  });

  it('reports the picked key from a keycap', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    render(html`<wg-key-pad .pad=${keyPad()}></wg-key-pad>`, host);
    const pad = host.querySelector('wg-key-pad') as WgKeyPad;
    await pad.updateComplete;
    const picked: string[] = [];
    pad.addEventListener('wg-pad-key', (event: Event) => {
      picked.push((event as CustomEvent<{ value: string }>).detail.value);
    });

    pad.shadowRoot?.querySelector<HTMLButtonElement>('.keyboard-shell .keycap')?.click();
    expect(picked).toEqual(['Key1']);
  });

  it('uses the same keyboard chassis for the literal character pad', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    render(html`<wg-character-pad .pad=${characterPad()}></wg-character-pad>`, host);
    const pad = host.querySelector('wg-character-pad') as WgCharacterPad;
    expect(pad).toBeInstanceOf(WgCharacterPad);
    await pad.updateComplete;

    const root = pad.shadowRoot;
    expect(root?.querySelector('.keyboard-shell')).not.toBeNull();
    expect(root?.querySelectorAll('.keyboard-layout.character .key-row')).toHaveLength(2);
    expect(root?.querySelectorAll('.keycap')).toHaveLength(4);
  });
});