/**
 * 节点表单的假宿主：图页浮窗（`wg-action-editor`）用到的 `editor.*` 方法。
 *
 * 真宿主把整份图 JSON 转成临时文档再开一个编辑会话；这里只做最小的一套：打开一个节点的表单
 * （一页、一行、一个文本字段）、改这一个字段、确定后把节点补丁交回页面。表单放在模块状态里，
 * 一次只开一个，打开另一个节点就顶掉前一个。
 */
import type {
  EditorActionFieldSnapshot,
  EditorActionFormSnapshot,
  EditorActionRowSnapshot,
  EditorCatalogue,
  EditorDurationSnapshot,
} from './generated/types.js';
import { handleValue } from './mock-editor-value.js';

/** 图 JSON 里的一个节点；`meta` 与 `lists` 只有节点自己带的时候才有。 */
interface FormNode {
  id: string;
  type: string;
  params: Record<string, unknown>;
  meta?: Record<string, unknown>;
  lists?: Record<string, unknown>;
}

/** 表单里那一个字段：参数名、标签，以及它的值是不是数字。 */
interface FieldKey {
  name: string;
  label: string;
  numeric: boolean;
}

/** 规格里用到的动作各露出第一个标量参数；表里没有的动作给一个空行列表。 */
const FIELDS: Record<string, FieldKey> = {
  'control.delay': { name: 'ms', label: '延时（毫秒）', numeric: true },
  'control.note': { name: 'note', label: '备注', numeric: false },
  'control.if': { name: 'condition', label: '条件', numeric: false },
  'control.runMacro': { name: 'macro', label: '工作流', numeric: false },
};

const COMMIT_LABEL = '保存步骤';

/** 此刻开着的表单：它是为哪个节点开的、哪个字段、字段里现在写着什么。 */
interface OpenForm {
  node: FormNode;
  field: FieldKey | null;
  value: string;
}

let open: OpenForm | null = null;

const refusal = (message: string, code = 'BadArgument'): Error =>
  Object.assign(new Error(message), { code });

/** `editor.*` 的入口；没有登记的方法照旧回 NoSuchMethod。 */
export function handleEditorForm(method: string, params: Record<string, unknown>): unknown {
  switch (method) {
    case 'editor.actionOpen':
      return openForm(params);
    case 'editor.action':
      return editForm(params);
    case 'editor.actionConfirm':
      return confirmForm();
    case 'editor.actionCancel':
      open = null;
      return null;
    case 'editor.sessionActions':
      return catalogue();
    case 'editor.value':
      return handleValue(params);
    case 'editor.condition':
      return form();
    default:
      throw refusal(method, 'NoSuchMethod');
  }
}

/** Opens the draft of one node: the page sends the whole graph, the host finds the node in it. */
function openForm(params: Record<string, unknown>): EditorActionFormSnapshot {
  const nodeId = String(params['nodeId'] ?? '');
  const node = findNode(params['graph'], nodeId);
  if (!node) {
    throw refusal(`the graph has no node ${nodeId}`);
  }

  const field = FIELDS[node.type] ?? null;
  open = { node, field, value: field ? text(node.params[field.name]) : '' };
  return form();
}

/** One edit of the draft; only the one field this form shows is written. */
function editForm(params: Record<string, unknown>): EditorActionFormSnapshot {
  const current = open;
  if (current?.field && params['kind'] === 'field'
      && String(params['name'] ?? '') === current.field.name) {
    current.value = String(params['value'] ?? '');
  }

  return form();
}

/** Hands the edited node back as a patch; the page owns the document and writes it as one step. */
function confirmForm(): unknown {
  const current = open;
  if (!current) {
    throw refusal('no node form is open');
  }

  open = null;
  const params = { ...current.node.params };
  if (current.field) {
    params[current.field.name] = typed(current.field, current.value, current.node.params[current.field.name]);
  }

  return {
    isNew: false,
    node: {
      id: current.node.id,
      type: current.node.type,
      params,
      meta: current.node.meta ?? {},
      lists: current.node.lists ?? {},
    },
    feeds: [],
  };
}

/** Looks for the node at the top level first, then inside every child list of every node. */
function findNode(graph: unknown, id: string): FormNode | null {
  const nodes = (graph as { nodes?: unknown } | null | undefined)?.nodes;
  if (!Array.isArray(nodes)) {
    return null;
  }

  const list = nodes as Record<string, unknown>[];
  const top = list.find((candidate) => candidate['id'] === id);
  if (top) {
    return formNode(top);
  }

  for (const candidate of list) {
    const lists = candidate['lists'];
    if (!lists || typeof lists !== 'object') {
      continue;
    }

    for (const child of Object.values(lists as Record<string, unknown>)) {
      const found = findNode(child, id);
      if (found) {
        return found;
      }
    }
  }

  return null;
}

/** The node as the form reads it: the graph JSON leaves out what the node does not hold. */
function formNode(raw: Record<string, unknown>): FormNode {
  const params = raw['params'];
  const meta = raw['meta'];
  const lists = raw['lists'];
  return {
    id: String(raw['id'] ?? ''),
    type: String(raw['type'] ?? ''),
    params: params && typeof params === 'object' ? params as Record<string, unknown> : {},
    ...(meta && typeof meta === 'object' ? { meta: meta as Record<string, unknown> } : {}),
    ...(lists && typeof lists === 'object' ? { lists: lists as Record<string, unknown> } : {}),
  };
}

/** The form as the popup draws it: one page, one row, one field. */
function form(): EditorActionFormSnapshot {
  const current = open;
  const field = current?.field ?? null;
  return {
    open: current !== null,
    isEditing: true,
    canConfirm: true,
    canRun: false,
    running: false,
    runLabel: '',
    validationMessage: '',
    validationIsProblem: false,
    actionKey: current?.node.type ?? '',
    name: current?.node.type ?? '',
    description: '',
    stepId: current?.node.id ?? '',
    commitLabel: COMMIT_LABEL,
    page: 'base',
    pages: [{ key: 'base', label: '基础', present: true, hasDot: false }],
    rows: field && current ? [row(field, current.value)] : [],
    advancedRows: [],
    returns: [],
    callArguments: [],
    meta: steppingMeta(),
    globalDraft: null,
    windowRules: [],
    windowAbove: '',
    branchSummary: '',
    attemptSummary: '',
    isBlock: false,
    showsBranches: false,
    showsAttempt: false,
    json: JSON.stringify(current?.node ?? null, null, 2),
    notice: '',
    noticeIsWarning: false,
    clipboardPreview: { shown: false, note: '' },
  };
}

function row(field: FieldKey, value: string): EditorActionRowSnapshot {
  return {
    groupKey: '',
    groupTitle: '',
    groupHint: '',
    groupIndex: 0,
    isGroupStart: true,
    isQuad: false,
    cells: [textField(field, value)],
    picker: null,
  };
}

/**
 * A field with nothing set. The draft's one field fills in what it is: a number is typed into a
 * number box, anything else is plain text. Neither offers the value window: the mock answers no
 * `editor.value` editing, so the chip would only open a window that cannot change anything.
 */
const EMPTY_FIELD: EditorActionFieldSnapshot = {
  name: '',
  label: '',
  hint: '',
  kind: 'Text',
  valueForm: 'Value',
  value: '',
  display: '',
  parts: [],
  options: [],
  columns: [],
  condition: null,
  isApplicable: true,
  isDefault: false,
  isMissing: false,
  required: false,
  advanced: false,
  group: '',
  groupLabel: '',
  offersValue: false,
  takesFormula: false,
  showsNameMark: false,
  allowsNewName: false,
  isNumber: false,
  isNumberFormula: false,
  isDuration: false,
  unit: '',
  unitLabel: '',
  durationUnits: [],
  isPercent: false,
  percentValue: 0,
  channelNote: '',
  jitterRange: '',
  isMultiline: false,
  isCode: false,
  isColor: false,
  colour: '',
  isPath: false,
  pathIntent: '',
  pathFilter: '',
  isKey: false,
  isKeys: false,
  isSelector: false,
  isBrowserTarget: false,
  isImage: false,
  isImageList: false,
  isRegion: false,
  isRegionList: false,
  isColourPoints: false,
  isColourRows: false,
  isKeySequence: false,
  isNarrow: false,
  isWindow: false,
  isWindowRule: false,
  isMacro: false,
  isStepChoice: false,
  isRecord: false,
  isPoint: false,
  isRect: false,
  placeholder: '',
  hasToBeAnswered: false,
  isFollowingWindow: false,
  windowRuleSummary: '',
  regions: [],
  images: [],
  colours: [],
  colourPoints: [],
  keys: [],
  narrowRows: [],
  rows: [],
  macros: [],
  steps: [],
  candidates: [],
  windowPreview: null,
  imagePreview: null,
  minimum: null,
  maximum: null,
  increment: 1,
  jitterPercent: null,
  emptyMeans: 'Zero',
  suggestions: [],
};

function textField(field: FieldKey, value: string): EditorActionFieldSnapshot {
  return {
    ...EMPTY_FIELD,
    name: field.name,
    label: field.label,
    value,
    display: value,
    isNumber: field.numeric,
    isCode: !field.numeric,
  };
}

function duration(): EditorDurationSnapshot {
  return { milliseconds: 0, written: '', unit: 'ms', units: [] };
}

function steppingMeta(): EditorActionFormSnapshot['meta'] {
  return {
    enabled: true,
    comment: '',
    timeout: duration(),
    retryCount: null,
    retryDelay: duration(),
    delayBefore: duration(),
    delayAfter: duration(),
    retryBackoff: 'fixed',
    onError: 'Stop',
    retryPlan: '',
    tuned: false,
    timeoutRequired: false,
    timeoutFallbackMs: 0,
  };
}

/** The shared tables the condition editor lists; the mock has nothing to put in them. */
function catalogue(): EditorCatalogue {
  return {
    count: 0,
    actions: [],
    categories: [],
    publicMacros: [],
    valueFunctions: [],
    variableTypes: [],
    conditionCompares: [],
    triggerKinds: [],
    systemValueChoices: [],
  };
}
/** What the form shows for a parameter the node holds. */
function text(value: unknown): string {
  if (value === undefined || value === null) {
    return '';
  }

  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** What the node gets back: a number stays a number, anything else is the text as typed. */
function typed(field: FieldKey, value: string, before: unknown): unknown {
  if (!field.numeric && typeof before !== 'number') {
    return value;
  }

  const trimmed = value.trim();
  const number = Number(trimmed);
  return trimmed.length > 0 && Number.isFinite(number) ? number : value;
}
