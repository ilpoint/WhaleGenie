import { afterEach, describe, expect, it } from 'vitest';
import type {
  GraphTriggerCommand,
  GraphTriggerSnapshot,
  WindowRuleState,
} from '../src/shared/bridge/generated/types.js';
import { TriggerDetails } from '../src/features/graph/trigger-details.js';
import { strings } from '../src/shared/strings/strings.js';

// One comparison the word table knows; every other word the component asks for comes back as its key.
strings.load({ language: 'zh-Hans', entries: { 'WindowRule.Short.processStartsWith': '进程开头是' } });

/** A complete entry of one kind; a test overrides only the fields it is about. */
function entry(kind: string, overrides: Partial<GraphTriggerSnapshot> = {}): GraphTriggerSnapshot {
  return {
    id: 'trigger-1',
    kind,
    kindLabel: kind + ' entry',
    summary: 'a summary',
    enabled: true,
    binding: 'Ctrl+K',
    loop: 'Press',
    once: false,
    timerMode: 'Interval',
    time: '08:30',
    interval: '30',
    unit: 'Minutes',
    filePath: 'C:/watch',
    fileChange: 'Any',
    fileFilter: '*.txt',
    fileSubfolders: false,
    processName: 'notepad',
    processChange: 'Started',
    hotstringText: 'btw',
    colorMatch: 'ColorMatches',
    colorHex: '#ff8800',
    colorTolerance: '10',
    colorX: '100',
    colorY: '200',
    followCursor: false,
    idleSeconds: '60',
    windowTitle: 'Notepad',
    windowProcess: 'notepad',
    windowClass: 'Notepad',
    windowHow: 'titleContains',
    windowChange: 'Appeared',
    interfaceTitle: 'Interface title',
    interfaceProcess: 'interface-process',
    interfaceHow: 'process',
    windowCaseSensitive: false,
    windowTrim: true,
    windowMultiline: false,
    hotstringEndChars: '',
    hotstringCaseSensitive: false,
    hotstringInsideWord: false,
    hotstringRequireEnd: true,
    hotstringEraseTyped: true,
    hotstringKeepEnd: false,
    hotstringMaximumLength: 40,
    hotstringEndKeys: [
      { value: 'Space', label: 'Space', checked: true, isCustom: false },
      { value: 'Tab', label: 'Tab', checked: false, isCustom: false },
      { value: '!', label: '!', checked: false, isCustom: true },
    ],
    hotstringEndCaptureProblem: '',
    interfaceHotkey: 'Ctrl+Alt+I',
    interfaceHotkeyProblem: '',
    interfaceGroupMembers: [],
    hasLoop: false,
    ...overrides,
  };
}

interface Mounted {
  panel: TriggerDetails;
  commands: GraphTriggerCommand[];
  events: string[];
}

async function mount(trigger: GraphTriggerSnapshot | null): Promise<Mounted> {
  const panel = new TriggerDetails();
  const commands: GraphTriggerCommand[] = [];
  const events: string[] = [];
  panel.trigger = trigger;
  panel.command = (command) => {
    commands.push(command);
  };
  panel.addEventListener('close', () => {
    events.push('close');
  });
  document.body.append(panel);
  await panel.updateComplete;
  return { panel, commands, events };
}

function find<T extends Element>(panel: TriggerDetails, selector: string): T {
  const found = panel.shadowRoot!.querySelector<T>(selector);
  if (!found) {
    throw new Error('nothing matches ' + selector);
  }
  return found;
}

function text(panel: TriggerDetails, selector: string): string {
  return find(panel, selector).textContent ?? '';
}

function change(panel: TriggerDetails, selector: string, value: string): void {
  const control = find<HTMLInputElement | HTMLSelectElement>(panel, selector);
  control.value = value;
  control.dispatchEvent(new Event('change'));
}

function toggle(panel: TriggerDetails, selector: string, checked: boolean): void {
  const control = find<HTMLInputElement>(panel, selector);
  control.checked = checked;
  control.dispatchEvent(new Event('change'));
}

function click(panel: TriggerDetails, selector: string): void {
  find<HTMLButtonElement>(panel, selector).click();
}

function press(key: string, init: KeyboardEventInit = {}): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, ...init }));
}

type RuleForm = HTMLElement & { rule: WindowRuleState; allowHandle: boolean };

function ruleForm(panel: TriggerDetails): RuleForm {
  return find<RuleForm>(panel, 'wg-window-rule');
}

const rule: WindowRuleState = {
  title: 'Notepad',
  process: 'notepad',
  className: 'Notepad',
  handle: 4321,
  how: 'titleStartsWith',
  caseSensitive: true,
  trim: false,
  multiline: true,
};

function submitRule(panel: TriggerDetails, detail: WindowRuleState = rule): void {
  ruleForm(panel).dispatchEvent(new CustomEvent<WindowRuleState>('wg-rule-submit', {
    detail,
    bubbles: true,
    composed: true,
  }));
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('trigger details', () => {
  it('draws nothing without an entry', async () => {
    const { panel } = await mount(null);

    expect(panel.shadowRoot!.querySelector('.title')).toBeNull();
    expect(panel.shadowRoot!.textContent).toBe('');
  });

  it('names the kind and what the entry says about itself', async () => {
    const { panel } = await mount(entry('Timer'));

    expect(text(panel, '[data-field="kind"]')).toBe('Timer entry');
    expect(text(panel, '.title [data-field="summary"]')).toBe('a summary');
  });

  it('shows a key entry as keycaps in the title row', async () => {
    const { panel } = await mount(entry('Key'));

    expect(panel.shadowRoot!.querySelector('.title wg-hotkey-keys')).not.toBeNull();
  });

  it('draws what the parent hands back', async () => {
    const { panel } = await mount(entry('Key'));
    panel.trigger = entry('Key', { binding: 'Ctrl+J' });
    await panel.updateComplete;

    const keys = find(panel, '.title wg-hotkey-keys');
    expect((keys as unknown as { display: string }).display).toBe('Ctrl+J');
  });

  it('enables and disables the entry', async () => {
    const { panel, commands } = await mount(entry('Key', { enabled: true }));
    toggle(panel, '[data-action="enabled"]', false);

    expect(commands).toEqual([{ kind: 'enabled', triggerId: 'trigger-1', enabled: false }]);
  });

  it('lets a wheel entry not be switched off', async () => {
    const { panel } = await mount(entry('Wheel'));

    expect(find<HTMLInputElement>(panel, '[data-action="enabled"]').disabled).toBe(true);
  });

  it('removes the entry and closes', async () => {
    const { panel, commands, events } = await mount(entry('Key'));
    click(panel, '[data-action="remove"]');

    expect(commands).toEqual([{ kind: 'remove', triggerId: 'trigger-1' }]);
    expect(events).toEqual(['close']);
  });

  it('closes without changing anything', async () => {
    const { panel, commands, events } = await mount(entry('Key'));
    click(panel, '[data-action="close"]');

    expect(commands).toEqual([]);
    expect(events).toEqual(['close']);
  });
});

describe('trigger details: a key entry', () => {
  it('binds the chord the window keydown hands over', async () => {
    const { panel, commands } = await mount(entry('Key'));
    click(panel, '[data-action="capture"]');
    press('Control', { ctrlKey: true });
    expect(commands).toEqual([]);

    press('k', { code: 'KeyK', ctrlKey: true });
    expect(commands).toEqual([{ kind: 'binding', triggerId: 'trigger-1', binding: 'Ctrl+K' }]);
  });

  it('keeps listening while only a modifier is down', async () => {
    const { panel, commands } = await mount(entry('Key'));
    click(panel, '[data-action="set"]');
    press('Shift', { shiftKey: true });
    press('F5', { code: 'F5' });

    expect(commands).toEqual([{ kind: 'binding', triggerId: 'trigger-1', binding: 'F5' }]);
  });

  it('gives the capture up on Escape', async () => {
    const { panel, commands } = await mount(entry('Key'));
    click(panel, '[data-action="capture"]');
    press('Escape');
    press('k', { code: 'KeyK' });

    expect(commands).toEqual([]);
  });

  it('clears the binding', async () => {
    const { panel, commands } = await mount(entry('Key'));
    click(panel, '[data-action="clear"]');

    expect(commands).toEqual([{ kind: 'binding', triggerId: 'trigger-1', binding: '' }]);
  });

  it('stops listening once the entry is gone', async () => {
    const { panel, commands } = await mount(entry('Key'));
    click(panel, '[data-action="capture"]');
    panel.remove();
    press('k', { code: 'KeyK' });

    expect(commands).toEqual([]);
  });
});

describe('trigger details: a timer entry', () => {
  it('writes the mode, the interval and the unit', async () => {
    const { panel, commands } = await mount(entry('Timer'));
    change(panel, '[data-field="timerMode"]', 'Daily');
    change(panel, '[data-field="interval"]', '45');
    change(panel, '[data-field="unit"]', 'Hours');

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'timer', field: 'mode', value: 'Daily' },
      { kind: 'field', triggerId: 'trigger-1', family: 'timer', field: 'interval', value: '45' },
      { kind: 'field', triggerId: 'trigger-1', family: 'timer', field: 'unit', value: 'Hours' },
    ]);
  });

  it('writes the time a daily entry fires at', async () => {
    const { panel, commands } = await mount(entry('Timer', { timerMode: 'Daily' }));
    change(panel, '[data-field="time"]', '09:15');

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'timer', field: 'time', value: '09:15' },
    ]);
    expect(panel.shadowRoot!.querySelector('[data-field="interval"]')).toBeNull();
  });
});

describe('trigger details: a file entry', () => {
  it('writes the path, the change, the filter and the subfolder switch', async () => {
    const { panel, commands } = await mount(entry('File'));
    change(panel, '[data-field="filePath"]', 'D:/out');
    change(panel, '[data-field="fileChange"]', 'Deleted');
    change(panel, '[data-field="fileFilter"]', '*.log');
    toggle(panel, '[data-field="fileSubfolders"]', true);

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'file', field: 'path', value: 'D:/out' },
      { kind: 'field', triggerId: 'trigger-1', family: 'file', field: 'change', value: 'Deleted' },
      { kind: 'field', triggerId: 'trigger-1', family: 'file', field: 'filter', value: '*.log' },
      { kind: 'field', triggerId: 'trigger-1', family: 'file', field: 'subfolders', value: 'true' },
    ]);
  });
});

describe('trigger details: a process entry', () => {
  it('writes the name and the change it waits for', async () => {
    const { panel, commands } = await mount(entry('Process'));
    change(panel, '[data-field="processName"]', 'calc');
    change(panel, '[data-field="processChange"]', 'Stopped');

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'process', field: 'name', value: 'calc' },
      { kind: 'field', triggerId: 'trigger-1', family: 'process', field: 'change', value: 'Stopped' },
    ]);
  });
});

describe('trigger details: a window entry', () => {
  it('says which comparison the rule holds', async () => {
    const { panel } = await mount(entry('Window', { windowHow: 'ProcessStartsWith' }));

    expect(text(panel, '[data-field="rule-summary"]')).toBe('a summary · 进程开头是');
  });

  it('shows a comparison this build does not know as it is stored', async () => {
    const { panel } = await mount(entry('Window', { windowHow: 'SomethingNew' }));

    expect(text(panel, '[data-field="rule-summary"]')).toBe('a summary · somethingNew');
  });

  it('opens the shared rule form with what the entry holds', async () => {
    const { panel } = await mount(entry('Window'));
    click(panel, '[data-action="rule"]');
    await panel.updateComplete;

    expect(ruleForm(panel).allowHandle).toBe(true);
    expect(ruleForm(panel).rule).toEqual({
      title: 'Notepad',
      process: 'notepad',
      className: 'Notepad',
      handle: 0,
      how: 'titleContains',
      caseSensitive: false,
      trim: true,
      multiline: false,
    });
  });

  it('writes every part of the rule the form hands over', async () => {
    const { panel, commands } = await mount(entry('Window'));
    click(panel, '[data-action="rule"]');
    await panel.updateComplete;
    submitRule(panel);
    await panel.updateComplete;

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'window', field: 'how', value: 'titleStartsWith' },
      { kind: 'field', triggerId: 'trigger-1', family: 'window', field: 'title', value: 'Notepad' },
      { kind: 'field', triggerId: 'trigger-1', family: 'window', field: 'process', value: 'notepad' },
      { kind: 'field', triggerId: 'trigger-1', family: 'window', field: 'class', value: 'Notepad' },
      { kind: 'field', triggerId: 'trigger-1', family: 'window', field: 'caseSensitive', value: 'true' },
      { kind: 'field', triggerId: 'trigger-1', family: 'window', field: 'trim', value: 'false' },
      { kind: 'field', triggerId: 'trigger-1', family: 'window', field: 'multiline', value: 'true' },
      { kind: 'field', triggerId: 'trigger-1', family: 'window', field: 'handle', value: '4321' },
    ]);
    expect(panel.shadowRoot!.querySelector('wg-window-rule')).toBeNull();
  });

  it('closes the form again without writing anything', async () => {
    const { panel, commands } = await mount(entry('Window'));
    click(panel, '[data-action="rule"]');
    await panel.updateComplete;
    ruleForm(panel).dispatchEvent(new CustomEvent('wg-rule-close', { bubbles: true, composed: true }));
    await panel.updateComplete;

    expect(commands).toEqual([]);
    expect(panel.shadowRoot!.querySelector('wg-window-rule')).toBeNull();
  });

  it('writes the change the window has to make', async () => {
    const { panel, commands } = await mount(entry('Window'));
    change(panel, '[data-field="windowChange"]', 'Disappeared');

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'window', field: 'change', value: 'Disappeared' },
    ]);
  });
});

describe('trigger details: an interface entry', () => {
  it('offers no handle rule and keeps the ten comparisons', async () => {
    const { panel, commands } = await mount(entry('Interface'));
    click(panel, '[data-action="rule"]');
    await panel.updateComplete;

    expect(ruleForm(panel).allowHandle).toBe(false);
    expect(ruleForm(panel).rule.how).toBe('process');
    expect(ruleForm(panel).rule.title).toBe('Interface title');
    submitRule(panel, { ...rule, how: 'handle' });

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'interface', field: 'how', value: 'titleContains' },
      { kind: 'field', triggerId: 'trigger-1', family: 'interface', field: 'title', value: 'Notepad' },
      { kind: 'field', triggerId: 'trigger-1', family: 'interface', field: 'process', value: 'notepad' },
      { kind: 'field', triggerId: 'trigger-1', family: 'interface', field: 'class', value: 'Notepad' },
      { kind: 'field', triggerId: 'trigger-1', family: 'interface', field: 'caseSensitive', value: 'true' },
      { kind: 'field', triggerId: 'trigger-1', family: 'interface', field: 'trim', value: 'false' },
      { kind: 'field', triggerId: 'trigger-1', family: 'interface', field: 'multiline', value: 'true' },
    ]);
  });

  it('binds and clears the hotkey that opens the group', async () => {
    const { panel, commands } = await mount(entry('Interface'));
    click(panel, '[data-action="hotkey-set"]');
    press('i', { code: 'KeyI', altKey: true, ctrlKey: true });
    click(panel, '[data-action="hotkey-clear"]');

    expect(commands).toEqual([
      { kind: 'interfaceHotkey', triggerId: 'trigger-1', binding: 'Ctrl+Alt+I' },
      { kind: 'interfaceHotkeyClear', triggerId: 'trigger-1' },
    ]);
  });

  it('shows why the hotkey cannot be used and who is in the group', async () => {
    const { panel } = await mount(entry('Interface', {
      interfaceHotkeyProblem: 'taken by another group',
      interfaceGroupMembers: ['Copy Text', 'Paste'],
    }));

    expect(text(panel, '[data-field="hotkey-problem"]')).toBe('taken by another group');
    expect(panel.shadowRoot!.querySelectorAll('[data-field="members"] li')).toHaveLength(2);
  });
});

describe('trigger details: a hotstring entry', () => {
  it('writes the typed word', async () => {
    const { panel, commands } = await mount(entry('Hotstring'));
    change(panel, '[data-field="hotstringText"]', 'omw');

    expect(commands).toEqual([{ kind: 'hotstring', triggerId: 'trigger-1', value: 'omw' }]);
  });

  it('switches one ending key', async () => {
    const { panel, commands } = await mount(entry('Hotstring'));
    click(panel, '[data-end-key="Space"]');
    click(panel, '[data-end-key="!"]');

    expect(commands).toEqual([
      { kind: 'hotstringEndKey', triggerId: 'trigger-1', value: 'Space', checked: false },
      { kind: 'hotstringEndKey', triggerId: 'trigger-1', value: '!', checked: true },
    ]);
  });

  it('takes an ending key from the keyboard and gives the capture up on Escape', async () => {
    const { panel, commands } = await mount(entry('Hotstring'));
    click(panel, '[data-action="end-capture"]');
    press('Escape');
    click(panel, '[data-action="end-capture"]');
    press('Tab');

    expect(commands).toEqual([{ kind: 'hotstringEndCapture', triggerId: 'trigger-1', character: '\t' }]);
  });

  it('writes nothing for a key that is not one character', async () => {
    const { panel, commands } = await mount(entry('Hotstring'));
    click(panel, '[data-action="end-capture"]');
    press('Shift');

    expect(commands).toEqual([]);
  });

  it('puts the ending keys back to the default', async () => {
    const { panel, commands } = await mount(entry('Hotstring'));
    click(panel, '[data-action="end-reset"]');

    expect(commands).toEqual([{ kind: 'hotstringEndReset', triggerId: 'trigger-1' }]);
  });

  it('writes the five matching switches', async () => {
    const { panel, commands } = await mount(entry('Hotstring'));
    toggle(panel, '[data-field="caseSensitive"]', true);
    toggle(panel, '[data-field="insideWord"]', true);
    toggle(panel, '[data-field="requireEnd"]', false);
    toggle(panel, '[data-field="eraseTyped"]', false);
    toggle(panel, '[data-field="keepEnd"]', true);

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'hotstringOption', field: 'caseSensitive', value: 'true' },
      { kind: 'field', triggerId: 'trigger-1', family: 'hotstringOption', field: 'insideWord', value: 'true' },
      { kind: 'field', triggerId: 'trigger-1', family: 'hotstringOption', field: 'requireEnd', value: 'false' },
      { kind: 'field', triggerId: 'trigger-1', family: 'hotstringOption', field: 'eraseTyped', value: 'false' },
      { kind: 'field', triggerId: 'trigger-1', family: 'hotstringOption', field: 'keepEnd', value: 'true' },
    ]);
  });

  it('shows what the host said about the ending key that was captured', async () => {
    const { panel } = await mount(entry('Hotstring', { hotstringEndCaptureProblem: 'not one character' }));

    expect(text(panel, '[data-field="end-capture-problem"]')).toBe('not one character');
  });
});

describe('trigger details: a colour entry', () => {
  it('writes the match, the hex and asks for the desktop picker', async () => {
    const { panel, commands } = await mount(entry('Color'));
    change(panel, '[data-field="colorMatch"]', 'ColorNotMatches');
    change(panel, '[data-field="colorHex"]', '#00ff00');
    click(panel, '[data-action="color-pick"]');

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'color', field: 'match', value: 'ColorNotMatches' },
      { kind: 'field', triggerId: 'trigger-1', family: 'color', field: 'hex', value: '#00ff00' },
      { kind: 'colorPick', triggerId: 'trigger-1' },
    ]);
  });

  it('writes the tolerance, the cursor switch and the point', async () => {
    const { panel, commands } = await mount(entry('Color'));
    change(panel, '[data-field="colorTolerance"]', '25');
    toggle(panel, '[data-field="followCursor"]', true);
    change(panel, '[data-field="colorX"]', '5');
    change(panel, '[data-field="colorY"]', '6');

    expect(commands).toEqual([
      { kind: 'field', triggerId: 'trigger-1', family: 'color', field: 'tolerance', value: '25' },
      { kind: 'field', triggerId: 'trigger-1', family: 'color', field: 'follow', value: 'true' },
      { kind: 'field', triggerId: 'trigger-1', family: 'color', field: 'x', value: '5' },
      { kind: 'field', triggerId: 'trigger-1', family: 'color', field: 'y', value: '6' },
    ]);
  });

  it('leaves the point out while the cursor is followed', async () => {
    const { panel } = await mount(entry('Color', { followCursor: true }));

    expect(panel.shadowRoot!.querySelector('[data-field="colorX"]')).toBeNull();
    expect(panel.shadowRoot!.querySelector('[data-field="colorY"]')).toBeNull();
  });
});

describe('trigger details: the switches every kind shares', () => {
  it('writes the idle seconds', async () => {
    const { panel, commands } = await mount(entry('Idle'));
    change(panel, '[data-field="idleSeconds"]', '120');

    expect(commands).toEqual([{ kind: 'idle', triggerId: 'trigger-1', value: '120' }]);
  });

  it('writes how the entry loops while it has a loop', async () => {
    const { panel, commands } = await mount(entry('Key', { hasLoop: true }));
    change(panel, '[data-field="loop"]', 'Toggle');

    expect(commands).toEqual([{ kind: 'loop', triggerId: 'trigger-1', loop: 'Toggle' }]);
  });

  it('offers no loop to an entry that has none', async () => {
    const { panel } = await mount(entry('Key'));

    expect(panel.shadowRoot!.querySelector('[data-field="loop"]')).toBeNull();
  });

  it('writes once for the kinds that can fire only once', async () => {
    for (const kind of ['Key', 'Color', 'Timer', 'File', 'Process', 'Window', 'Idle']) {
      const { panel, commands } = await mount(entry(kind));
      toggle(panel, '[data-field="once"]', true);
      expect(commands).toEqual([{ kind: 'once', triggerId: 'trigger-1', once: true }]);
      panel.remove();
    }
  });

  it('offers no once switch to a hotstring, a menu or a wheel entry', async () => {
    for (const kind of ['Hotstring', 'Menu', 'Wheel']) {
      const { panel } = await mount(entry(kind));
      expect(panel.shadowRoot!.querySelector('[data-field="once"]')).toBeNull();
      panel.remove();
    }
  });

  it('says only what the entry says about a menu or a wheel entry', async () => {
    const { panel } = await mount(entry('Menu', { summary: 'the menu of this macro' }));

    expect(text(panel, '[data-field="hint"]')).toBe('the menu of this macro');
  });
});
