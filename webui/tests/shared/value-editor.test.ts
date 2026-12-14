import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MockValueEditor } from '../../src/shared/bridge/mock-value-editor.js';
import type {
  EditorValueFunction,
  EditorValueVariable,
} from '../../src/shared/bridge/protocol.js';
import wordTables from '../../src/shared/bridge/generated/strings.json';
import { strings } from '../../src/shared/strings/strings.js';
import type { WgValueEditor } from '../../src/shared/value-editor/value-editor.js';
import '../../src/shared/value-editor/value-editor.js';

/**
 * 共享取值窗口：页面只画宿主给的画面、把每一次按键原样交回，不解析也不改写式子。画面由
 * mock 取值会话给出，形状与宿主下发的一致。
 */

const count: EditorValueVariable = {
  name: 'count',
  display: '计数',
  type: 'number',
  group: 'Global',
  origin: 'project',
  source: '工程',
  description: '数过的次数',
  persistent: false,
  tone: 'numbers',
  details: '计数 · 数字',
};

const length: EditorValueFunction = {
  name: 'len',
  tag: 'len',
  heading: 'len(x)',
  writtenAs: 'len(x)',
  arityNote: '1 个参数',
  hint: '取长度',
  group: 'text',
  insert: 'len()',
  arguments: [{ label: 'x', hint: '要量的东西' }],
};

const LENGTH_TITLE = 'len(x) — len(x) — 取长度';

interface Mounted {
  element: WgValueEditor;
  commands: Array<[string, Record<string, unknown>]>;
  confirmed: number;
  cancelled: number;
}

async function mount(value = '10', valueForm = 'Value'): Promise<Mounted> {
  const mock = new MockValueEditor(
    { valueChoices: [count] },
    { value, isNumber: true, valueForm, label: '延时 · 毫秒' },
    [length],
    () => {},
  );
  const mounted: Mounted = {
    element: document.createElement('wg-value-editor'),
    commands: [],
    confirmed: 0,
    cancelled: 0,
  };
  mounted.element.snapshot = mock.snapshot();
  mounted.element.onCommand = (action, params) => {
    mounted.commands.push([action, params ?? {}]);
    mounted.element.snapshot = mock.command(action, params ?? {});
  };
  mounted.element.onConfirm = () => { mounted.confirmed++; };
  mounted.element.onCancel = () => { mounted.cancelled++; };
  document.body.append(mounted.element);
  await mounted.element.updateComplete;
  return mounted;
}

beforeEach(() => {
  strings.load({ language: 'zh-Hans', entries: wordTables.zh });
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('shared value editor', () => {
  it('draws the band and the panels from the host picture', async () => {
    const { element } = await mount();
    const root = element.shadowRoot!;

    expect(element.style.display).toBe('grid');
    expect(root.querySelector('.band .token')?.textContent).toContain('10');
    expect(root.querySelector(`button[title="${count.details}"]`)?.textContent).toContain('计数');
    expect(root.querySelector(`button[title="${LENGTH_TITLE}"]`)?.textContent).toContain('len');
  });

  it('stays closed without a picture', async () => {
    const { element } = await mount();
    element.snapshot = null;
    await element.updateComplete;

    expect(element.style.display).toBe('none');
    expect(element.shadowRoot!.querySelector('.dialog')).toBeNull();
  });

  it('hands a sign, a variable and a function back as commands', async () => {
    const { element, commands } = await mount();
    const root = element.shadowRoot!;

    root.querySelector<HTMLElement>('.signs button[title="加"]')!.click();
    root.querySelector<HTMLElement>(`button[title="${count.details}"]`)!.click();
    root.querySelector<HTMLElement>(`button[title="${LENGTH_TITLE}"]`)!.click();
    await element.updateComplete;

    expect(commands).toEqual([
      ['place', { token: ' + ' }],
      ['variable', { name: 'count' }],
      ['function', { name: 'len' }],
    ]);
    expect(root.querySelector('.band .token')?.textContent).toContain('len(');
  });

  it('answers the buttons and the keys', async () => {
    const mounted = await mount();
    const root = mounted.element.shadowRoot!;

    root.querySelector<HTMLElement>('footer button.ghost')!.click();
    root.querySelector<HTMLElement>('footer fluent-button')!.click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true }));

    expect(mounted.cancelled).toBe(2);
    expect(mounted.confirmed).toBe(1);
    expect(mounted.commands.map(([action]) => action)).toEqual(['undo', 'redo']);
  });

  it('keeps OK disabled while the host says it cannot confirm', async () => {
    const { element } = await mount('');

    expect(element.shadowRoot!.querySelector('footer fluent-button')?.hasAttribute('disabled')).toBe(true);
  });

  it('shows a plain text box in text mode', async () => {
    const { element } = await mount('一句话', 'Text');
    const root = element.shadowRoot!;

    expect(root.querySelector<HTMLTextAreaElement>('textarea.text-body')?.value).toBe('一句话');
    expect(root.querySelector('.band')).toBeNull();
  });
});
