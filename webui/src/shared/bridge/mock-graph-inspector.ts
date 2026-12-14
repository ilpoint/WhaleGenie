/**
 * The mock host's answers for the inspector: the variables the open workflow reads and declares,
 * and the workflow's own settings with the commands that change them. The settings of each
 * workflow are kept here, beside the graph host, filed under the workflow's name.
 */
import wordTables from './generated/strings.json';
import type {
  EditorMacroFieldSnapshot,
  EditorMacroParameterSnapshot,
  EditorMacroResultSnapshot,
  GraphSettingCommand,
  GraphSettingsSnapshot,
  GraphVariablesSnapshot,
} from './generated/types.js';
import type { MockGraphHost } from './mock-graph.js';

const word = (key: string): string => (wordTables.zh as Record<string, string>)[key] ?? key;

const refusal = (message: string): Error => Object.assign(new Error(message), { code: 'BadArgument' });

const settingsByHost = new WeakMap<MockGraphHost, Record<string, GraphSettingsSnapshot>>();

function storeOf(host: MockGraphHost): Record<string, GraphSettingsSnapshot> {
  let all = settingsByHost.get(host);
  if (!all) {
    all = {};
    settingsByHost.set(host, all);
  }

  return all;
}

function newParameter(count: number): EditorMacroParameterSnapshot {
  const value = 'hello';
  return {
    name: `${word('MacroInterface.DefaultParameterName')}${count + 1}`,
    type: 'Text',
    required: false,
    default: value,
    description: 'What the call says',
    fields: [],
    valueForm: 'text',
    defaultParts: [{ kind: 'text', text: value, name: '' }],
  };
}

function newResult(count: number): EditorMacroResultSnapshot {
  return {
    name: `${word('MacroInterface.DefaultResultName')}${count + 1}`,
    type: 'Flag',
    description: 'Whether it finished',
    fields: [],
  };
}

/** What a workflow of the project starts with: one parameter it takes and one result it hands back. */
function fresh(name: string): GraphSettingsSnapshot {
  return {
    macro: name,
    editable: true,
    nameEditable: true,
    isNew: false,
    name,
    nameProblem: '',
    description: '',
    group: '',
    followInputLimit: true,
    inputLimit: 0,
    toggleKey: '',
    delayScale: 1,
    parameters: [newParameter(0)],
    results: [newResult(0)],
  };
}

function settingsOf(host: MockGraphHost): GraphSettingsSnapshot {
  const macro = host.graphState.macro;
  if (macro.length === 0) {
    return { ...fresh(''), editable: false, nameEditable: false };
  }

  const current = storeOf(host)[macro] ?? fresh(macro);
  // A workflow opened from a package is renamed where the package is, not here.
  return { ...current, macro, nameEditable: host.graphState.packagePath.length === 0 };
}

function variables(host: MockGraphHost): GraphVariablesSnapshot {
  const node = host.graphState.graph.nodes[0];
  const uses = node ? [{ nodeId: String(node['id'] ?? ''), label: String(node['type'] ?? '') }] : [];
  return {
    macro: host.graphState.macro,
    used: [{
      name: 'count',
      display: 'Counter',
      type: 'Number',
      origin: 'Global',
      source: '',
      description: '',
      persistent: true,
      uses,
    }],
    declared: [{
      name: 'text',
      display: 'text',
      type: 'Text',
      origin: 'Parameter',
      source: '',
      description: 'What the call says',
      persistent: false,
      uses: [],
    }],
    readable: 3,
  };
}

function numberOf(command: GraphSettingCommand): number {
  const number = command.number ?? Number.NaN;
  if (!Number.isFinite(number)) {
    throw refusal(`${String(command.field)} needs a number`);
  }

  return number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

function moveKey<T>(store: Record<string, T>, from: string, to: string): void {
  const moved = store[from];
  if (moved !== undefined) {
    store[to] = moved;
    delete store[from];
  }
}

/** Gives the workflow a new name; what the project files under the old one follows it. */
function rename(host: MockGraphHost, all: Record<string, GraphSettingsSnapshot>,
  current: GraphSettingsSnapshot, value: string): void {
  if (host.graphState.packagePath.length > 0) {
    throw refusal('a workflow inside a package is renamed where the package is opened');
  }

  const name = value.trim();
  const taken = [...Object.keys(all), ...Object.keys(host.macroGraphs)]
    .some((other) => other !== current.name && other.toLowerCase() === name.toLowerCase());
  if (name.length === 0 || taken) {
    throw refusal('a workflow needs a name no other workflow of the project has');
  }

  const old = current.name;
  delete all[old];
  current.name = name;
  current.macro = name;
  moveKey(host.triggers, old, name);
  moveKey(host.macroGraphs, old, name);
  host.graphState = { ...host.graphState, macro: name, documentId: name };
}

function field(host: MockGraphHost, all: Record<string, GraphSettingsSnapshot>,
  current: GraphSettingsSnapshot, command: GraphSettingCommand): void {
  const value = command.value ?? '';
  switch (command.field) {
    case 'name':
      rename(host, all, current, value);
      break;
    case 'description':
      current.description = value;
      break;
    case 'group':
      current.group = value;
      break;
    case 'toggleKey':
      current.toggleKey = value.trim();
      break;
    case 'followInputLimit':
      current.followInputLimit = command.flag === true;
      break;
    case 'inputLimit':
      current.inputLimit = Math.round(clamp(numberOf(command), 0, 999));
      break;
    case 'delayScale':
      current.delayScale = clamp(numberOf(command), 0.1, 10);
      break;
    default:
      throw refusal(`unknown setting field ${String(command.field)}`);
  }
}

function at(index: number, count: number): number {
  if (index < 0 || index >= count) {
    throw refusal(`there is no declaration at ${index}`);
  }

  return index;
}

function need<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw refusal(`there is no ${what}`);
  }

  return value;
}

/** What a row of either table has, whichever table it is in. */
interface Declaration {
  name: string;
  type: string;
  description: string;
  fields: EditorMacroFieldSnapshot[];
}

function patch(list: readonly Declaration[], target: EditorMacroParameterSnapshot | EditorMacroResultSnapshot,
  command: GraphSettingCommand): void {
  const value = command.value ?? '';
  switch (command.field) {
    case 'name': {
      const name = value.trim();
      const taken = list.some((other) => other !== target && other.name.toLowerCase() === name.toLowerCase());
      if (name.length === 0 || taken) {
        throw refusal('a declaration needs a name no other one of its table has');
      }
      target.name = name;
      break;
    }
    case 'type':
      target.type = value;
      break;
    case 'description':
      target.description = value;
      break;
    case 'required':
      if ('required' in target) {
        target.required = command.flag ?? value === 'true';
      }
      break;
    case 'default':
      if ('default' in target) {
        target.default = value;
        target.defaultParts = [{ kind: 'text', text: value, name: '' }];
      }
      break;
    default:
      throw refusal(`unknown declaration field ${String(command.field)}`);
  }
}

function patchField(fields: EditorMacroFieldSnapshot[], command: GraphSettingCommand): void {
  const field = need(fields[at(command.fieldIndex, fields.length)], 'field');
  const value = (command.value ?? '').trim();
  if (command.field === 'type') {
    field.type = value;
  } else if (command.field === 'name' && value.length > 0) {
    field.name = value;
  } else {
    throw refusal('a field needs a name and a kind');
  }
}

function move<T>(list: T[], command: GraphSettingCommand): void {
  const target = command.index + command.offset;
  if (target < 0 || target >= list.length) {
    throw refusal('a declaration cannot move outside its table');
  }

  const moved = list.splice(command.index, 1)[0];
  list.splice(target, 0, need(moved, 'declaration'));
}

/** One change to the parameters or the results; the host's rules are its own, and so are its refusals. */
function declare(current: GraphSettingsSnapshot, command: GraphSettingCommand): void {
  if (command.family !== 'parameter' && command.family !== 'result') {
    throw refusal(`unknown declaration family ${String(command.family)}`);
  }

  const list: (EditorMacroParameterSnapshot | EditorMacroResultSnapshot)[] = command.family === 'parameter'
    ? current.parameters
    : current.results;
  const index = command.index;
  const row = (): EditorMacroParameterSnapshot | EditorMacroResultSnapshot =>
    need(list[at(index, list.length)], 'declaration');
  switch (command.action) {
    case 'add':
      list.push(command.family === 'parameter' ? newParameter(list.length) : newResult(list.length));
      break;
    case 'patch':
      patch(list, row(), command);
      break;
    case 'remove':
      list.splice(at(index, list.length), 1);
      break;
    case 'move':
      move(list, command);
      break;
    case 'fieldAdd':
      row().fields.push({ name: `${word('MacroInterface.DefaultFieldName')}${row().fields.length + 1}`, type: 'Text' });
      break;
    case 'fieldPatch':
      patchField(row().fields, command);
      break;
    case 'fieldRemove': {
      const fields = row().fields;
      fields.splice(at(command.fieldIndex, fields.length), 1);
      break;
    }
    default:
      throw refusal(`unknown declaration action ${String(command.action)}`);
  }
}

function setting(host: MockGraphHost, params: Record<string, unknown>): GraphSettingsSnapshot {
  if (host.graphState.macro.length === 0) {
    throw refusal('the document is not a macro of the project');
  }

  const all = storeOf(host);
  const current = { ...settingsOf(host) };
  const command = params as unknown as GraphSettingCommand;
  if (command.kind === 'field') {
    field(host, all, current, command);
  } else if (command.kind === 'declaration') {
    declare(current, command);
  } else {
    throw refusal(`unknown setting command ${String(command.kind)}`);
  }

  all[current.name] = current;
  return current;
}

export function handleInspector(host: MockGraphHost, method: string, params: Record<string, unknown>): unknown {
  switch (method) {
    case 'graph.variables':
      return variables(host);
    case 'graph.settings':
      return settingsOf(host);
    case 'graph.setting':
      return setting(host, params);
    default:
      throw Object.assign(new Error(method), { code: 'NoSuchMethod' });
  }
}
