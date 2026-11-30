import type {
  EditorConditionCompareSnapshot,
  EditorSnapshot,
  EditorTrigger,
  EditorTriggerKindSnapshot,
  EditorValueChoiceSnapshot,
  EditorValueFunctionSnapshot,
  EditorVariableTypeSnapshot,
} from './protocol.js';
import { presentDocument } from './mock-editor-steps.js';
import raw from './data/editor-fixtures.json';

/**
 * 编辑器 mock 的固定样例：触发器默认值、取值墙的起始条目与空白文档的骨架都在
 * data/editor-fixtures.json；这里只负责按种类拼出它们，并与页面的命令对接。
 */

type TriggerDefaults = Omit<EditorTrigger, 'id' | 'kind' | 'kindLabel' | 'hotstringEndKeys'>;
type DocumentBase = Omit<EditorSnapshot, 'name' | 'documentId'>;

interface EditorFixtures {
  triggerKinds: Record<string, string>;
  triggerDefaults: TriggerDefaults;
  hotstringEndKeys: EditorTrigger['hotstringEndKeys'];
  valueChoices: EditorValueChoiceSnapshot[];
  valueFunctions: EditorValueFunctionSnapshot[];
  conditionCompares: EditorConditionCompareSnapshot[];
  variableTypes: EditorVariableTypeSnapshot[];
  document: DocumentBase;
}

const DATA = raw as unknown as EditorFixtures;

function text(params: Record<string, unknown>, name: string): string {
  const value = params[name];
  return value === undefined || value === null ? '' : String(value);
}

export function newTrigger(id: string, kind: string): EditorTrigger {
  return {
    id,
    kind,
    kindLabel: DATA.triggerKinds[kind] ?? kind,
    ...structuredClone(DATA.triggerDefaults),
    hasLoop: kind === 'Key' || kind === 'Color' || kind === 'Window',
    hotstringEndKeys: kind === 'Hotstring' ? structuredClone(DATA.hotstringEndKeys) : [],
  };
}

export function changeTrigger(
  document: EditorSnapshot,
  triggerId: string,
  change: (trigger: EditorTrigger) => EditorTrigger,
): EditorSnapshot {
  return {
    ...document,
    dirty: true,
    triggers: document.triggers.map((trigger) => trigger.id === triggerId
      ? change(trigger)
      : trigger),
  };
}

export function defaultValueChoices(): EditorValueChoiceSnapshot[] {
  return structuredClone(DATA.valueChoices);
}

export function systemValueChoices(): EditorValueChoiceSnapshot[] {
  return structuredClone(DATA.valueChoices);
}

export function defaultValueFunctions(): EditorValueFunctionSnapshot[] {
  return structuredClone(DATA.valueFunctions);
}

export function defaultConditionCompares(): EditorConditionCompareSnapshot[] {
  return structuredClone(DATA.conditionCompares);
}

export function defaultVariableTypes(): EditorVariableTypeSnapshot[] {
  return structuredClone(DATA.variableTypes);
}

export function defaultTriggerKinds(): EditorTriggerKindSnapshot[] {
  return Object.entries(DATA.triggerKinds).map(([value, label]) => ({ value, label }));
}

export function timerTrigger(
  trigger: EditorTrigger,
  params: Record<string, unknown>,
): EditorTrigger {
  const field = text(params, 'field');
  const value = text(params, 'value');
  return {
    ...trigger,
    timerMode: field === 'mode' ? value : trigger.timerMode,
    time: field === 'time' ? value : trigger.time,
    interval: field === 'interval' ? value : trigger.interval,
    unit: field === 'unit' ? value : trigger.unit,
  };
}

export function fileTrigger(
  trigger: EditorTrigger,
  params: Record<string, unknown>,
): EditorTrigger {
  const field = text(params, 'field');
  const value = text(params, 'value');
  return {
    ...trigger,
    filePath: field === 'path' ? value : trigger.filePath,
    fileChange: field === 'change' ? value : trigger.fileChange,
    fileFilter: field === 'filter' ? value : trigger.fileFilter,
    fileSubfolders: field === 'subfolders' ? value === 'true' : trigger.fileSubfolders,
  };
}

export function processTrigger(
  trigger: EditorTrigger,
  params: Record<string, unknown>,
): EditorTrigger {
  const field = text(params, 'field');
  const value = text(params, 'value');
  return {
    ...trigger,
    processName: field === 'name' ? value : trigger.processName,
    processChange: field === 'change' ? value : trigger.processChange,
  };
}

export function colorTrigger(
  trigger: EditorTrigger,
  params: Record<string, unknown>,
): EditorTrigger {
  const field = text(params, 'field');
  const value = text(params, 'value');
  return {
    ...trigger,
    colorMatch: field === 'match' ? value : trigger.colorMatch,
    colorHex: field === 'hex' ? value : trigger.colorHex,
    colorTolerance: field === 'tolerance' ? value : trigger.colorTolerance,
    colorX: field === 'x' ? value : trigger.colorX,
    colorY: field === 'y' ? value : trigger.colorY,
    followCursor: field === 'follow' ? value === 'true' : trigger.followCursor,
  };
}

/** What a rule comes to, the way the entry's one-line summary reads it. */
function ruleSummary(rule: { title: string; process: string; className: string; how: string }): string {
  switch (rule.how) {
    case 'process':
    case 'processEquals':
      return rule.process;
    case 'class':
    case 'classEquals':
      return rule.className;
    case 'handle':
      return '';
    default:
      return rule.title;
  }
}

export function windowTrigger(
  trigger: EditorTrigger,
  params: Record<string, unknown>,
): EditorTrigger {
  const field = text(params, 'field');
  const value = text(params, 'value');
  const patched: EditorTrigger = {
    ...trigger,
    windowTitle: field === 'title' ? value : trigger.windowTitle,
    windowProcess: field === 'process' ? value : trigger.windowProcess,
    windowClass: field === 'class' ? value : trigger.windowClass,
    windowHow: field === 'how' ? value : trigger.windowHow,
    windowChange: field === 'change' ? value : trigger.windowChange,
    windowCaseSensitive: field === 'caseSensitive' ? value === 'true' : trigger.windowCaseSensitive,
    windowTrim: field === 'trim' ? value === 'true' : trigger.windowTrim,
    windowMultiline: field === 'multiline' ? value === 'true' : trigger.windowMultiline,
  };
  return {
    ...patched,
    summary: ruleSummary({
      title: patched.windowTitle, process: patched.windowProcess,
      className: patched.windowClass, how: patched.windowHow,
    }),
  };
}

export function interfaceTrigger(
  trigger: EditorTrigger,
  params: Record<string, unknown>,
): EditorTrigger {
  const field = text(params, 'field');
  const value = text(params, 'value');
  const patched: EditorTrigger = {
    ...trigger,
    interfaceTitle: field === 'title' ? value : trigger.interfaceTitle,
    interfaceProcess: field === 'process' ? value : trigger.interfaceProcess,
    interfaceHow: field === 'how' ? value : trigger.interfaceHow,
    // The class of an interface rule shares the window entry's slot: one field in the form shows
    // whichever kind the selected entry is. The three switches are shared the same way.
    windowClass: field === 'class' ? value : trigger.windowClass,
    windowCaseSensitive: field === 'caseSensitive' ? value === 'true' : trigger.windowCaseSensitive,
    windowTrim: field === 'trim' ? value === 'true' : trigger.windowTrim,
    windowMultiline: field === 'multiline' ? value === 'true' : trigger.windowMultiline,
  };
  return {
    ...patched,
    summary: ruleSummary({
      title: patched.interfaceTitle, process: patched.interfaceProcess,
      className: patched.windowClass, how: patched.interfaceHow,
    }),
  };
}

export function createDocumentSnapshot(
  documentId: string,
  name: string,
  overrides: Partial<EditorSnapshot>,
): EditorSnapshot {
  return presentDocument({
    ...structuredClone(DATA.document),
    documentId,
    name,
    valueChoices: defaultValueChoices(),
    tabs: [],
    activeDocumentId: null,
    ...overrides,
  });
}
