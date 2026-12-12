/**
 * The mock host's graph document. It answers the same snapshot/file/macro commands the real host
 * does, so the graph page can be driven in a browser without the program. The trigger entries of
 * a macro live beside its body here, as they do in a project.
 */
import wordTables from './generated/strings.json';
import { MOCK_ACTIONS } from './mock-actions.js';
import type { GraphTriggerSnapshot, GraphTriggersSnapshot } from './generated/types.js';
import { handleInspector } from './mock-graph-inspector.js';
import { handleLibrary } from './mock-graph-library.js';

export interface MockGraphDocument {
  entry: string;
  nodes: Record<string, unknown>[];
  edges: Record<string, unknown>[];
}

export interface MockGraphSnapshot {
  documentId: string;
  revision: number;
  macro: string;
  packagePath: string;
  graph: MockGraphDocument;
}

export interface MockGraphHost {
  macroGraphs: Record<string, MockGraphDocument>;
  graphState: MockGraphSnapshot;
  triggers: Record<string, GraphTriggerSnapshot[]>;
}

/** The kinds a new entry may take, as [stored value, vocabulary key] pairs. */
const KINDS: ReadonlyArray<readonly [string, string]> = [
  ['Key', 'Trigger.Keys'],
  ['Color', 'Trigger.Color'],
  ['Interface', 'Trigger.Interface'],
  ['Hotstring', 'Trigger.Hotstring'],
  ['Menu', 'Trigger.Menu'],
  ['Timer', 'Trigger.Timer'],
  ['File', 'Trigger.File'],
  ['Process', 'Trigger.Process'],
  ['Window', 'Trigger.Window'],
  ['Idle', 'Trigger.Idle'],
  ['Wheel', 'Trigger.Wheel'],
];

const word = (key: string): string => (wordTables.zh as Record<string, string>)[key] ?? key;

const refusal = (message: string): Error => Object.assign(new Error(message), { code: 'BadArgument' });

/** One entry of the given kind with every field at what a new entry starts with. */
function entry(id: string, kind: string, over: Partial<GraphTriggerSnapshot> = {}): GraphTriggerSnapshot {
  return {
    id,
    kind,
    kindLabel: word(KINDS.find(([value]) => value === kind)?.[1] ?? kind),
    summary: '',
    enabled: true,
    binding: '',
    loop: '',
    once: false,
    timerMode: '',
    time: '',
    interval: '',
    unit: '',
    filePath: '',
    fileChange: '',
    fileFilter: '',
    fileSubfolders: false,
    processName: '',
    processChange: '',
    hotstringText: '',
    colorMatch: '',
    colorHex: '',
    colorTolerance: '',
    colorX: '',
    colorY: '',
    followCursor: false,
    idleSeconds: '',
    windowTitle: '',
    windowProcess: '',
    windowClass: '',
    windowHow: '',
    windowChange: '',
    interfaceTitle: '',
    interfaceProcess: '',
    interfaceHow: '',
    windowCaseSensitive: false,
    windowTrim: false,
    windowMultiline: false,
    hotstringEndChars: '',
    hotstringCaseSensitive: false,
    hotstringInsideWord: false,
    hotstringRequireEnd: false,
    hotstringEraseTyped: false,
    hotstringKeepEnd: false,
    hotstringMaximumLength: 40,
    hotstringEndKeys: [],
    hotstringEndCaptureProblem: '',
    interfaceHotkey: '',
    interfaceHotkeyProblem: '',
    interfaceGroupMembers: [],
    hasLoop: ['Key', 'Color', 'Window'].includes(kind),
    ...over,
  };
}

/** What a new entry of a kind says about itself before anything is set. */
function fresh(kind: string): Partial<GraphTriggerSnapshot> {
  if (kind === 'Menu') {
    return { summary: word('Trigger.MenuMember') };
  }
  if (kind === 'Wheel') {
    return { summary: word('Trigger.WheelMember').replace('{0}', word('Wheel.RingInner')).replace('{1}', '1') };
  }
  if (kind === 'Timer') {
    return { timerMode: 'Interval', time: '08:00', interval: '5', unit: 'Seconds' };
  }
  if (kind === 'Idle') {
    return { idleSeconds: '60' };
  }
  if (kind === 'Color') {
    return { colorMatch: 'ColorMatches', colorHex: '#000000', colorTolerance: '5', colorX: '0', colorY: '0' };
  }
  return {};
}

/** Writes one text field, or one field that holds a flag, onto an entry. */
type Writer = (entry: GraphTriggerSnapshot, value: string) => GraphTriggerSnapshot;

const text = (key: keyof GraphTriggerSnapshot): Writer => (current, value) => ({ ...current, [key]: value });
const flag = (key: keyof GraphTriggerSnapshot): Writer =>
  (current, value) => ({ ...current, [key]: value === 'true' });

/** The fields of each family the page writes, by the name the command carries. */
const FAMILIES: Record<string, Record<string, Writer>> = {
  timer: { mode: text('timerMode'), time: text('time'), interval: text('interval'), unit: text('unit') },
  file: {
    path: text('filePath'),
    change: text('fileChange'),
    filter: text('fileFilter'),
    subfolders: flag('fileSubfolders'),
  },
  process: { name: text('processName'), change: text('processChange') },
  color: {
    match: text('colorMatch'),
    hex: text('colorHex'),
    tolerance: text('colorTolerance'),
    follow: flag('followCursor'),
    x: text('colorX'),
    y: text('colorY'),
  },
  window: {
    title: text('windowTitle'),
    process: text('windowProcess'),
    class: text('windowClass'),
    how: text('windowHow'),
    change: text('windowChange'),
    caseSensitive: flag('windowCaseSensitive'),
    trim: flag('windowTrim'),
    multiline: flag('windowMultiline'),
  },
  interface: {
    title: text('interfaceTitle'),
    process: text('interfaceProcess'),
    class: text('windowClass'),
    how: text('interfaceHow'),
    caseSensitive: flag('windowCaseSensitive'),
    trim: flag('windowTrim'),
    multiline: flag('windowMultiline'),
  },
  hotstringOption: {
    endChars: text('hotstringEndChars'),
    caseSensitive: flag('hotstringCaseSensitive'),
    insideWord: flag('hotstringInsideWord'),
    requireEnd: flag('hotstringRequireEnd'),
    eraseTyped: flag('hotstringEraseTyped'),
    keepEnd: flag('hotstringKeepEnd'),
  },
};

/** What one command works on: the entries of the macro, the place the named one has, the command. */
interface Edit {
  entries: GraphTriggerSnapshot[];
  at: number;
  params: Record<string, unknown>;
}

const named = (edit: Edit): GraphTriggerSnapshot =>
  edit.entries[edit.at] ?? (() => { throw refusal(`the macro has no trigger ${String(edit.params['triggerId'])}`); })();

const put = (edit: Edit, next: GraphTriggerSnapshot): void => {
  edit.entries[edit.at] = next;
};

/** One handler per command the page sends. */
const EDITS: Record<string, (edit: Edit) => void> = {
  add: (edit) => {
    const kind = String(edit.params['triggerKind'] ?? 'Key');
    if (!KINDS.some(([value]) => value === kind)) {
      throw refusal(`unknown trigger kind ${kind}`);
    }
    edit.entries.push(entry(`t${edit.entries.length + 1}-${Date.now()}`, kind, fresh(kind)));
  },
  remove: (edit) => {
    named(edit);
    edit.entries.splice(edit.at, 1);
  },
  enabled: (edit) => put(edit, { ...named(edit), enabled: edit.params['enabled'] === true }),
  binding: (edit) => {
    const binding = String(edit.params['binding'] ?? '');
    put(edit, { ...named(edit), binding, summary: binding });
  },
  loop: (edit) => put(edit, { ...named(edit), loop: String(edit.params['loop'] ?? '') }),
  once: (edit) => put(edit, { ...named(edit), once: edit.params['once'] === true }),
  field: (edit) => {
    const family = String(edit.params['family'] ?? '');
    const field = String(edit.params['field'] ?? '');
    const write = FAMILIES[family]?.[field];
    if (!write) {
      throw refusal(`unknown trigger field ${family}.${field}`);
    }
    put(edit, write(named(edit), String(edit.params['value'] ?? '')));
  },
  idle: (edit) => put(edit, { ...named(edit), idleSeconds: String(edit.params['value'] ?? '') }),
  hotstring: (edit) => {
    const value = String(edit.params['value'] ?? '');
    put(edit, { ...named(edit), hotstringText: value, summary: value });
  },
  hotstringEndKey: (edit) => {
    const value = String(edit.params['value'] ?? '');
    const keys = named(edit).hotstringEndKeys
      .map((key) => (key.value === value ? { ...key, checked: edit.params['checked'] === true } : key));
    put(edit, { ...named(edit), hotstringEndKeys: keys });
  },
  hotstringEndReset: (edit) => put(edit, { ...named(edit), hotstringEndKeys: [] }),
  interfaceHotkey: (edit) => put(edit, { ...named(edit), interfaceHotkey: String(edit.params['binding'] ?? '') }),
  interfaceHotkeyClear: (edit) => put(edit, { ...named(edit), interfaceHotkey: '' }),
  colorPick: (edit) => put(edit, { ...named(edit), colorHex: '#FFFFFF', summary: '#FFFFFF' }),
};

/** Applies one edit to the entries of the open macro; the host answers with the entries as they stand. */
function trigger(host: MockGraphHost, params: Record<string, unknown>): GraphTriggersSnapshot {
  const macro = host.graphState.macro;
  if (macro.length === 0) {
    throw refusal('the document is not a macro of the project');
  }

  const entries = host.triggers[macro] ?? [];
  const id = String(params['triggerId'] ?? '');
  const edit: Edit = { entries, at: entries.findIndex((candidate) => candidate.id === id), params };
  const apply = EDITS[String(params['kind'])];
  if (!apply) {
    throw refusal(`unknown trigger command ${String(params['kind'])}`);
  }

  apply(edit);
  host.triggers[macro] = entries;
  return snapshot(host);
}

function snapshot(host: MockGraphHost): GraphTriggersSnapshot {
  const macro = host.graphState.macro;
  return {
    macro,
    editable: macro.length > 0,
    kinds: KINDS.map(([value, key]) => ({ value, label: word(key) })),
    entries: host.triggers[macro] ?? [],
  };
}

export function handleGraph(
  host: MockGraphHost,
  method: string,
  params: Record<string, unknown>,
): unknown {
  switch (method) {
    case 'graph.snapshot':
      return host.graphState;
    case 'graph.actions':
      return { actions: MOCK_ACTIONS };
    case 'graph.open':
      return open(host, params);
    case 'graph.openMacro':
      return openMacro(host, params);
    case 'graph.saveMacro':
      return saveMacro(host, params);
    case 'graph.save':
      return save(host, params);
    case 'graph.apply':
      return apply(host, params);
    case 'graph.triggers':
      return snapshot(host);
    case 'graph.trigger':
      return trigger(host, params);
    case 'graph.variables':
    case 'graph.settings':
    case 'graph.setting':
      return handleInspector(host, method, params);
    // The action library's methods; it refuses any method it does not answer.
    default:
      return handleLibrary(host, method, params);
  }
}

function open(host: MockGraphHost, params: Record<string, unknown>): MockGraphSnapshot {
  host.graphState = {
    ...host.graphState,
    documentId: String(params['path'] ?? params['name'] ?? 'graph'),
    revision: host.graphState.revision + 1,
    macro: '',
    packagePath: String(params['path'] ?? ''),
  };
  return host.graphState;
}

function openMacro(host: MockGraphHost, params: Record<string, unknown>): MockGraphSnapshot {
  const key = macroKey(params);
  const body = structuredClone(host.macroGraphs[key] ?? empty());
  host.graphState = {
    documentId: key,
    revision: host.graphState.revision + 1,
    macro: key,
    packagePath: String(params['path'] ?? ''),
    graph: body,
  };
  return host.graphState;
}

function saveMacro(host: MockGraphHost, params: Record<string, unknown>): unknown {
  const key = macroKey(params);
  const body = structuredClone(graphOf(host, params));
  host.macroGraphs[key] = body;
  host.graphState = {
    documentId: key,
    revision: host.graphState.revision + 1,
    macro: key,
    packagePath: String(params['path'] ?? host.graphState.packagePath),
    graph: body,
  };
  return { revision: host.graphState.revision, macro: key };
}

function save(host: MockGraphHost, params: Record<string, unknown>): unknown {
  replace(host, graphOf(host, params));
  return { revision: host.graphState.revision };
}

function apply(host: MockGraphHost, params: Record<string, unknown>): unknown {
  replace(host, graphOf(host, params));
  return { status: 'applied', revision: host.graphState.revision };
}

function replace(host: MockGraphHost, graph: MockGraphDocument): void {
  host.graphState = {
    ...host.graphState,
    revision: host.graphState.revision + 1,
    graph: structuredClone(graph),
  };
}

function graphOf(host: MockGraphHost, params: Record<string, unknown>): MockGraphDocument {
  return params['graph'] as MockGraphDocument | undefined ?? host.graphState.graph;
}

function macroKey(params: Record<string, unknown>): string {
  const path = String(params['path'] ?? '');
  if (path.length > 0 && path.endsWith('.wgmacro')) {
    return path.split(/[\\/]/).pop()?.replace(/\.wgmacro$/, '') ?? path;
  }

  return String(params['macro'] ?? params['name'] ?? path ?? 'graph');
}

function empty(): MockGraphDocument {
  return { entry: '', nodes: [], edges: [] };
}
