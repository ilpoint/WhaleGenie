import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  EditorMacroParameterSnapshot,
  GraphSettingCommand,
  GraphSettingsSnapshot,
  GraphVariableSnapshot,
  GraphVariablesSnapshot,
} from '../src/shared/bridge/generated/types.js';
import { WgInspectorDeclarations } from '../src/features/graph/inspector-declarations.js';
import { WgInspectorSettings } from '../src/features/graph/inspector-settings.js';
import { WgInspectorVariables } from '../src/features/graph/inspector-variables.js';
import { GraphBridge, GraphBridgeMethods, type GraphSnapshot } from '../src/features/graph/graph-bridge.js';
import { parseGraph, type GraphDocument } from '../src/features/graph/graph-model.js';
import { WgGraphPage } from '../src/features/graph/graph-page.js';
import { emptyGraph } from '../src/features/graph/graph-page-text.js';
import { WorkflowEditorSession } from '../src/features/graph/workflow-editor-session.js';
import { bridge } from '../src/shared/bridge/bridge.js';
import { strings } from '../src/shared/strings/strings.js';
import { FakeBridge } from './fakes/bridge.js';

// Every word a component asks for comes back as its key, apart from the two the assertions read.
strings.load({
  language: 'zh-Hans',
  entries: { 'Common.ListSeparator': ', ', 'Editor.VariablesReadable': '{0} readable' },
});

afterEach(() => {
  document.body.innerHTML = '';
});

/** Lets every update the elements asked for run, the children of a panel included. */
async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function mount<T extends HTMLElement & { updateComplete: Promise<unknown> }>(element: T): Promise<T> {
  document.body.append(element);
  await flush();
  await element.updateComplete;
  return element;
}

function find<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) {
    throw new Error('nothing matches ' + selector);
  }

  return found;
}

/** The input of one `wg-setting-text` field, wherever the field is drawn. */
function inputOf(root: ParentNode, field: string): HTMLInputElement {
  const holder = root.querySelector(`wg-setting-text[data-field="${field}"]`);
  if (!holder?.shadowRoot) {
    throw new Error('there is no field ' + field);
  }

  return find<HTMLInputElement>(holder.shadowRoot, 'input');
}

/** Leaves a field with a new value, as a person who tabs or clicks away from it does. */
function leave(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('change'));
}

function listen(element: HTMLElement): GraphSettingCommand[] {
  const commands: GraphSettingCommand[] = [];
  element.addEventListener('setting-command', (event) => {
    commands.push((event as CustomEvent<GraphSettingCommand>).detail);
  });
  return commands;
}

function variable(over: Partial<GraphVariableSnapshot> = {}): GraphVariableSnapshot {
  return {
    name: 'count',
    display: 'Counter',
    type: 'Number',
    origin: 'Global',
    source: '',
    description: '',
    persistent: true,
    uses: [{ nodeId: 'n1', label: 'Delay' }, { nodeId: 'n2', label: 'Wait' }],
    ...over,
  };
}

function variables(over: Partial<GraphVariablesSnapshot> = {}): GraphVariablesSnapshot {
  return {
    macro: 'demo',
    used: [variable()],
    declared: [variable({
      name: 'text',
      display: 'text',
      type: 'Text',
      origin: 'Parameter',
      description: 'What the call says',
      persistent: false,
      uses: [],
    })],
    readable: 3,
    ...over,
  };
}

function parameter(over: Partial<EditorMacroParameterSnapshot> = {}): EditorMacroParameterSnapshot {
  return {
    name: 'text',
    type: 'Text',
    required: false,
    default: 'hello',
    description: 'What the call says',
    fields: [],
    valueForm: 'text',
    defaultParts: [{ kind: 'text', text: 'hello', name: '' }],
    ...over,
  };
}

function settings(over: Partial<GraphSettingsSnapshot> = {}): GraphSettingsSnapshot {
  return {
    macro: 'demo',
    editable: true,
    nameEditable: true,
    isNew: false,
    name: 'demo',
    nameProblem: '',
    description: '',
    group: '',
    followInputLimit: true,
    inputLimit: 0,
    toggleKey: '',
    delayScale: 1,
    parameters: [parameter()],
    results: [{ name: 'done', type: 'Flag', description: '', fields: [] }],
    ...over,
  };
}

function snapshot(macro: string): GraphSnapshot {
  return {
    documentId: macro,
    revision: 1,
    graph: emptyGraph(),
    macro,
    packagePath: '',
  };
}

async function settingsPanel(over: Partial<GraphSettingsSnapshot> = {}) {
  const panel = new WgInspectorSettings();
  const commands = listen(panel);
  panel.snapshot = settings(over);
  await mount(panel);
  return { panel, commands };
}

async function declarationsPanel(parameters: EditorMacroParameterSnapshot[]) {
  const panel = new WgInspectorDeclarations();
  const commands = listen(panel);
  panel.parameters = parameters;
  await mount(panel);
  return { panel, commands };
}

describe('the variable center', () => {
  it('lists what a node reads, who reads it and what the workflow declares', async () => {
    const center = await mount(new WgInspectorVariables());
    center.snapshot = variables();
    await flush();

    const used = find(center.shadowRoot!, '[data-variable="count"]');
    expect(used.querySelector('.name')?.textContent).toBe('Counter');
    expect(used.querySelector('.raw')?.textContent).toBe('count');
    expect(used.querySelector('.type')?.textContent).toBe('Number');
    expect(used.querySelector('.uses')?.textContent).toBe('VarWall.UsedBy Delay, Wait');
    expect(used.querySelector('.badge')?.textContent).toBe('VarWall.Persistent');

    const declared = find(center.shadowRoot!, '[data-variable="text"]');
    expect(declared.querySelector('.name')?.textContent).toBe('text');
    expect(declared.querySelector('.raw')).toBeNull();
    expect(declared.querySelector('.badge')?.textContent).toBe('VarWall.Parameter');
    expect(declared.querySelector('.hint')?.textContent).toBe('What the call says');
    expect(declared.querySelector('.uses')).toBeNull();
    expect(find(center.shadowRoot!, '.footer').textContent).toBe('3 readable');
  });

  it('says when no node reads a variable', async () => {
    const center = await mount(new WgInspectorVariables());
    center.snapshot = variables({ used: [] });
    await flush();

    expect(find(center.shadowRoot!, '.empty').textContent).toBe('Editor.VariablesNoneUsed');
    expect(center.shadowRoot!.querySelector('[data-variable="count"]')).toBeNull();
  });

  it('draws nothing until the host has answered', async () => {
    const center = await mount(new WgInspectorVariables());

    expect(center.shadowRoot!.querySelector('ul')).toBeNull();
    expect(center.shadowRoot!.querySelector('h3')).toBeNull();
  });
});

describe('the workflow settings', () => {
  it('sends the name, the description and the group as each field is left', async () => {
    const { panel, commands } = await settingsPanel();

    leave(inputOf(panel.shadowRoot!, 'name'), 'Renamed');
    leave(inputOf(panel.shadowRoot!, 'description'), 'Words');
    leave(inputOf(panel.shadowRoot!, 'group'), 'Folder');

    expect(commands).toEqual([
      expect.objectContaining({ kind: 'field', field: 'name', value: 'Renamed' }),
      expect.objectContaining({ kind: 'field', field: 'description', value: 'Words' }),
      expect.objectContaining({ kind: 'field', field: 'group', value: 'Folder' }),
    ]);
  });

  it('sends nothing when a field is left as the host answered, and once when Enter is pressed', async () => {
    const { panel, commands } = await settingsPanel();
    const name = inputOf(panel.shadowRoot!, 'name');

    leave(name, 'demo');
    name.value = 'Renamed';
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    name.dispatchEvent(new Event('change'));

    expect(commands).toEqual([expect.objectContaining({ field: 'name', value: 'Renamed' })]);
    expect(name.value).toBe('Renamed');
  });

  it('sends a number kept inside its range, and the switch as a flag', async () => {
    const { panel, commands } = await settingsPanel();
    find<HTMLButtonElement>(panel.shadowRoot!, '[role="tab"]:nth-child(2)').click();
    await flush();

    leave(inputOf(panel.shadowRoot!, 'inputLimit'), '1500');
    leave(inputOf(panel.shadowRoot!, 'delayScale'), '0.05');
    const follow = find<HTMLInputElement>(panel.shadowRoot!, '.switch input');
    follow.checked = false;
    follow.dispatchEvent(new Event('change'));

    expect(commands).toEqual([
      expect.objectContaining({ kind: 'field', field: 'inputLimit', number: 999 }),
      expect.objectContaining({ kind: 'field', field: 'delayScale', number: 0.1 }),
      expect.objectContaining({ kind: 'field', field: 'followInputLimit', flag: false }),
    ]);
  });

  it('shows the problem with the name and will not rename a workflow of a package', async () => {
    const { panel } = await settingsPanel({ nameEditable: false, nameProblem: 'taken' });

    expect(inputOf(panel.shadowRoot!, 'name').disabled).toBe(true);
    expect(find(find(panel.shadowRoot!, '[data-field="name"]').shadowRoot!, '.problem').textContent).toBe('taken');
    expect(find(find(panel.shadowRoot!, '[data-field="name"]').shadowRoot!, '.hint').textContent).toBe('Editor.NameReadOnlyPackaged');
  });

  it('has no fields for a loose graph file', async () => {
    const { panel } = await settingsPanel({ editable: false, nameEditable: false, macro: '' });

    expect(find(panel.shadowRoot!, '.empty').textContent).toBe('Editor.SettingsNoWorkflow');
    expect(panel.shadowRoot!.querySelector('[role="tab"]')).toBeNull();
  });

  it('puts a field back to the answered value when the host refused', async () => {
    const { panel, commands } = await settingsPanel();
    const name = inputOf(panel.shadowRoot!, 'name');
    leave(name, 'Renamed');
    expect(commands).toHaveLength(1);

    panel.resets = 1;
    await flush();

    expect(name.value).toBe('demo');
  });
});

describe('the interface declarations', () => {
  it('adds, patches, moves and removes a parameter', async () => {
    const { panel, commands } = await declarationsPanel([parameter(), parameter({ name: 'second' })]);
    const row = find(panel.shadowRoot!, '.row');

    find<HTMLButtonElement>(panel.shadowRoot!, '[data-action="add-parameter"]').click();
    leave(inputOf(row, 'name'), 'amount');
    leave(inputOf(row, 'description'), 'How much');
    leave(inputOf(row, 'default'), '5');
    find<HTMLSelectElement>(row, 'select').value = 'Number';
    find<HTMLSelectElement>(row, 'select').dispatchEvent(new Event('change'));
    const required = find<HTMLInputElement>(row, 'input[type="checkbox"]');
    required.checked = true;
    required.dispatchEvent(new Event('change'));
    find<HTMLButtonElement>(row, '.actions button:nth-child(2)').click();
    find<HTMLButtonElement>(row, '[data-action="remove"]').click();

    expect(commands).toEqual([
      expect.objectContaining({ kind: 'declaration', family: 'parameter', action: 'add' }),
      expect.objectContaining({ action: 'patch', index: 0, field: 'name', value: 'amount' }),
      expect.objectContaining({ action: 'patch', index: 0, field: 'description', value: 'How much' }),
      expect.objectContaining({
        action: 'patch',
        index: 0,
        field: 'default',
        value: '5',
        parts: [{ kind: 'text', text: '5', name: '' }],
      }),
      expect.objectContaining({ action: 'patch', index: 0, field: 'type', value: 'Number' }),
      expect.objectContaining({ action: 'patch', index: 0, field: 'required', value: 'true' }),
      expect.objectContaining({ action: 'move', index: 0, offset: 1 }),
      expect.objectContaining({ action: 'remove', index: 0 }),
    ]);
  });

  it('shows a default that is not plain text read-only', async () => {
    const { panel } = await declarationsPanel([parameter({ valueForm: 'value', default: '%name%' })]);

    const shown = find<HTMLInputElement>(panel.shadowRoot!, '.row input.readonly');
    expect(shown.readOnly).toBe(true);
    expect(shown.value).toBe('%name%');
    expect(panel.shadowRoot!.querySelector('wg-setting-text[data-field="default"]')).toBeNull();
  });

  it('adds, patches and removes the fields of a record', async () => {
    const { panel, commands } = await declarationsPanel([
      parameter({ type: 'Record', fields: [{ name: 'id', type: 'Number' }] }),
    ]);
    const fields = find(panel.shadowRoot!, '.fields');

    find<HTMLButtonElement>(fields, '[data-action="field-add"]').click();
    leave(inputOf(fields, 'field-name'), 'key');
    find<HTMLSelectElement>(fields, 'select').value = 'Text';
    find<HTMLSelectElement>(fields, 'select').dispatchEvent(new Event('change'));
    find<HTMLButtonElement>(fields, '[data-action="field-remove"]').click();

    expect(commands).toEqual([
      expect.objectContaining({ family: 'parameter', action: 'fieldAdd', index: 0 }),
      expect.objectContaining({ action: 'fieldPatch', index: 0, fieldIndex: 0, field: 'name', value: 'key' }),
      expect.objectContaining({ action: 'fieldPatch', index: 0, fieldIndex: 0, field: 'type', value: 'Text' }),
      expect.objectContaining({ action: 'fieldRemove', index: 0, fieldIndex: 0 }),
    ]);
  });

  it('will not move the only row in either direction', async () => {
    const { panel } = await declarationsPanel([parameter()]);

    expect(find<HTMLButtonElement>(panel.shadowRoot!, '.actions button:nth-child(1)').disabled).toBe(true);
    expect(find<HTMLButtonElement>(panel.shadowRoot!, '.actions button:nth-child(2)').disabled).toBe(true);
  });

  it('disables every control when this page may not change the declarations', async () => {
    const { panel } = await declarationsPanel([parameter()]);
    panel.disabled = true;
    await flush();

    expect(find<HTMLButtonElement>(panel.shadowRoot!, '[data-action="add-parameter"]').disabled).toBe(true);
    expect(inputOf(find(panel.shadowRoot!, '.row'), 'name').disabled).toBe(true);
  });

  it('draws a parameter in three lines and a result in two, each row marked with its index', async () => {
    const { panel } = await declarationsPanel([parameter()]);
    panel.results = [{ name: 'done', type: 'Flag', description: '', fields: [] }];
    await flush();

    const root = panel.shadowRoot!;
    expect(root.querySelector('table')).toBeNull();
    const first = find(root, '.list[data-family="parameter"] .row');
    const second = find(root, '.list[data-family="result"] .row');
    expect([first, second].map((row) => row.getAttribute('data-index'))).toEqual(['0', '0']);

    // What a line holds: its text field, a kind, the required mark and the row's buttons.
    const lines = (row: Element) => [...row.querySelectorAll(':scope > .line')].map((line) => [
      line.querySelector('wg-setting-text')?.getAttribute('data-field'),
      line.querySelector('select') !== null,
      line.querySelector('input[type="checkbox"]') !== null,
      line.querySelector('.actions') !== null,
    ]);
    expect(lines(first)).toEqual([
      ['name', true, false, true],
      ['default', false, true, false],
      ['description', false, false, false],
    ]);
    expect(lines(second)).toEqual([
      ['name', true, false, true],
      ['description', false, false, false],
    ]);
  });
});

describe('the page', () => {
  /** What the page keeps to itself, as a test reads it. */
  interface PageInternals {
    path: string;
    problem: string;
    settingResets: number;
    document: GraphDocument;
    variables: GraphVariablesSnapshot | null;
    settings: GraphSettingsSnapshot | null;
    session: WorkflowEditorSession;
    onSetting: (event: CustomEvent<GraphSettingCommand>) => void;
    onChanged: (event: CustomEvent<GraphDocument>) => void;
    loadSnapshot: () => Promise<void>;
  }

  const rename: GraphSettingCommand = {
    kind: 'field',
    field: 'name',
    value: 'renamed',
    flag: null,
    number: null,
    family: null,
    action: null,
    index: -1,
    fieldIndex: -1,
    offset: 0,
    parts: null,
  };

  function page(): PageInternals {
    // Never put into the page: the canvas is not mounted, and the test speaks to the page itself.
    return new WgGraphPage() as unknown as PageInternals;
  }

  function ask(command: GraphSettingCommand): CustomEvent<GraphSettingCommand> {
    return new CustomEvent<GraphSettingCommand>('setting-command', { detail: command });
  }

  it('adopts the answered settings, marks the page unsaved and follows a rename', async () => {
    const fake = new FakeBridge();
    fake.reply('graph.setting', settings({ name: 'renamed', macro: 'renamed' }));
    bridge.connect(fake);
    const open = page();
    open.session.adopt(snapshot('demo'));
    open.path = 'demo';

    open.onSetting(ask(rename));
    await flush();

    // The setting itself, and the workflows a call node may name, which a rename changes: no graph
    // document was pushed to the host.
    expect(fake.calls).toEqual([
      { method: 'graph.setting', params: rename },
      { method: 'graph.subflows', params: undefined },
    ]);
    expect(open.settings?.name).toBe('renamed');
    expect(open.session.dirty).toBe(true);
    expect(open.session.macroName).toBe('renamed');
    expect(open.path).toBe('renamed');
  });

  it('says what the host said when it refused, and leaves the settings as they were', async () => {
    const fake = new FakeBridge();
    fake.fail('graph.setting', { code: 'BadArgument', message: 'A workflow with that name already exists.' });
    bridge.connect(fake);
    const open = page();
    open.session.adopt(snapshot('demo'));

    open.onSetting(ask(rename));
    await flush();

    expect(open.problem).toBe('A workflow with that name already exists.');
    expect(open.settingResets).toBe(1);
    expect(open.settings).toBeNull();
    expect(open.session.dirty).toBe(false);
    expect(open.session.macroName).toBe('demo');
  });

  it('reads both snapshots when a document is adopted', async () => {
    const fake = new FakeBridge();
    fake.reply('graph.snapshot', snapshot('demo'));
    fake.reply('graph.variables', variables());
    fake.reply('graph.settings', settings());
    bridge.connect(fake);
    const open = page();
    // A document the page already holds is not put on the canvas again.
    open.document = parseGraph({ entry: 'n1', nodes: [{ id: 'n1', type: 'control.delay' }], edges: [] });

    await open.loadSnapshot();
    await flush();

    expect(open.variables).toEqual(variables());
    expect(open.settings).toEqual(settings());
    expect(open.session.macroName).toBe('demo');
  });

  it('reads the variables again a moment after the graph changed', async () => {
    const fake = new FakeBridge();
    fake.reply('graph.variables', variables());
    bridge.connect(fake);
    const open = page();

    vi.useFakeTimers();
    try {
      open.onChanged(new CustomEvent<GraphDocument>('graph-change', { detail: emptyGraph() }));
      expect(fake.calls).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(400);
    } finally {
      vi.useRealTimers();
    }
    await flush();

    expect(fake.calls.map((call) => call.method)).toEqual(['graph.current', 'graph.variables']);
  });
});

describe('the session and the bridge', () => {
  it('is unsaved after a setting change without pushing a document', () => {
    const calls: string[] = [];
    const session = new WorkflowEditorSession(emptyGraph(),
      new GraphBridge(async (method) => {
        calls.push(method);
        return {};
      }),
      async () => null,
    );
    session.adopt(snapshot('demo'));

    session.markEdited();
    expect(session.dirty).toBe(true);
    expect(calls).toEqual([]);

    session.markSaved();
    expect(session.dirty).toBe(false);
    session.rename('renamed');
    expect(session.macroName).toBe('renamed');
    expect(session.locator).toBe('renamed');
  });

  it('reads the variables, the settings and the answer to one setting command', async () => {
    const calls: { method: string; params?: unknown }[] = [];
    const graphs = new GraphBridge(async (method, params) => {
      calls.push({ method, params });
      return method === GraphBridgeMethods.Variables ? variables() : settings();
    });

    expect(await graphs.variables()).toEqual(variables());
    expect(await graphs.settings()).toEqual(settings());
    expect(await graphs.setting({
      kind: 'field',
      field: 'group',
      value: 'Folder',
      flag: null,
      number: null,
      family: null,
      action: null,
      index: -1,
      fieldIndex: -1,
      offset: 0,
      parts: null,
    })).toEqual(settings());

    expect(calls).toEqual([
      { method: 'graph.variables', params: undefined },
      { method: 'graph.settings', params: undefined },
      { method: 'graph.setting', params: expect.objectContaining({ kind: 'field', field: 'group', value: 'Folder' }) },
    ]);
  });
});
