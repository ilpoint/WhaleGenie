import { bridge } from '../../../shared/bridge/bridge.js';
import type { BridgeMethod } from '../../../shared/bridge/protocol.js';
import { describeError } from '../../../shared/errors.js';
import type {
  EditorActionCommand,
  EditorActionForm,
  EditorConditionCommand,
  EditorCatalogue,
  EditorTrialResult,
  EditorValueSnapshot,
  PopupDraft,
  PopupFeed,
} from './popup-types.js';

/** What the popup draws: the draft form, the value window, the trial picture and their errors. */
export interface PopupState {
  actionForm: EditorActionForm | null;
  actionPage: string;
  actionError: string;
  trial: EditorTrialResult | null;
  valueEditor: EditorValueSnapshot | null;
  valueError: string;
  catalogue: EditorCatalogue | null;
  /** The parameters the document's data edges fed into the node when its draft opened. */
  opened: string[];
  /** Where each parameter's value comes from in this draft: the document's links and the chosen ones. */
  feeds: PopupFeed[];
  /** The parameters the node turns an input pin on for in this draft. */
  pins: string[];
  /** The upstream results each parameter could take, by parameter name. */
  sources: Record<string, PopupFeed[]>;
  /** Simple fields the page holds until the draft is confirmed: name -> field -> value. */
  fieldDraft: Record<string, Record<string, string>>;
  /** Return rows the page holds until the draft is confirmed. */
  returnDraft: Record<string, { ticked?: boolean; name?: string }>;
  /** Window choices and rules the page holds until the draft is confirmed. */
  windowDraft: Record<string, { choice?: string; value?: string; rule?: string }>;
  /** Macro call arguments the page holds until the draft is confirmed. */
  callDraft: Record<string, { given?: boolean; value?: string }>;
  /** Step execution settings the page holds until the draft is confirmed. */
  metaDraft: Record<string, { value: string; unit: string }>;
  /** Global declaration fields the page holds until the draft is confirmed. */
  globalDraft: Record<string, string>;
  /** Generic row cells the page holds until the draft is confirmed. */
  rowDraft: Record<string, Record<number, Record<string, string>>>;
  /** Branches the page has added to a conditional draft. */
  branchDraft: number;
  /** Generic row structure changes the page holds until confirm. */
  rowOps: Array<{ kind: 'add' | 'remove' | 'move'; name: string; index: number; by?: number }>;
  /** Condition-tree changes the page holds until confirm. */
  conditionOps: EditorConditionCommand[];
}

/** A method the host has not registered yet answers nothing; that is a failed command, not a crash. */
export function isAnswer<T>(answer: T | null | undefined): answer is T {
  return answer !== null && answer !== undefined && typeof answer === 'object';
}
/* eslint-disable max-lines -- the popup state and its draft overlay are one module; the overlay helpers are kept beside the state they project. */

/** Writes one specialized-row cell, including region cells stored as { text }. */
function applyRowCell(row: unknown, column: string, value: string): void {
  const target = row as Record<string, unknown>;
  const current = target[column];
  if (current && typeof current === 'object' && 'text' in current) {
    (current as { text: string }).text = value;
  } else if (typeof current === 'boolean') {
    target[column] = value === 'true';
  } else {
    target[column] = value;
  }
}

/** Paints one execution setting into the form snapshot. */
function applyMeta(form: EditorActionForm, field: string, value: string, unit: string): void {
  const meta = form.meta;
  switch (field) {
    case 'comment':
      meta.comment = value;
      break;
    case 'enabled':
      meta.enabled = value === 'true';
      break;
    case 'onError':
      meta.onError = value;
      break;
    case 'retryBackoff':
      meta.retryBackoff = value;
      break;
    case 'retryCount':
      meta.retryCount = value.trim() === '' ? null : Number(value);
      break;
    case 'delayBeforeMs':
      meta.delayBefore = { ...meta.delayBefore, written: value, unit: unit || meta.delayBefore.unit };
      break;
    case 'delayAfterMs':
      meta.delayAfter = { ...meta.delayAfter, written: value, unit: unit || meta.delayAfter.unit };
      break;
    case 'timeoutMs':
      meta.timeout = { ...meta.timeout, written: value, unit: unit || meta.timeout.unit };
      break;
    case 'retryDelayMs':
      meta.retryDelay = { ...meta.retryDelay, written: value, unit: unit || meta.retryDelay.unit };
      break;
  }
}

/* eslint-disable max-lines-per-function, complexity -- the snapshot overlay is one switchboard; splitting it would spread field-name knowledge. */
/** Paints the page's text draft over the snapshot the host just answered with. */
function withFieldDraft(form: EditorActionForm,
  draft: Record<string, Record<string, string>>,
  returns: Record<string, { ticked?: boolean; name?: string }>,
  windows: Record<string, { choice?: string; value?: string; rule?: string }>,
  calls: Record<string, { given?: boolean; value?: string }>,
  meta: Record<string, { value: string; unit: string }>,
  global: Record<string, string>,
  rows: Record<string, Record<number, Record<string, string>>>): EditorActionForm {
  if (Object.keys(draft).length === 0 && Object.keys(returns).length === 0
      && Object.keys(windows).length === 0 && Object.keys(calls).length === 0
      && Object.keys(meta).length === 0 && Object.keys(global).length === 0
      && Object.keys(rows).length === 0) {
    return form;
  }

  const next = structuredClone(form);
  /* eslint-disable max-depth -- a row cell may carry a generic table and six specialized row shapes. */
  const paintCell = (cell: EditorActionForm['rows'][number]['cells'][number]): void => {
    const fields = draft[cell.name];
    if (fields) {
      for (const [field, value] of Object.entries(fields)) {
        if (field === 'unit') {
          cell.unit = value;
        } else {
          cell.value = value;
          cell.display = value;
          cell.isDefault = false;
        }
      }
    }

    const window = windows[cell.name];
    if (window?.choice !== undefined) {
      cell.value = window.choice;
      cell.display = window.value ?? window.choice;
    }

    if (window?.rule !== undefined) {
      cell.windowRuleSummary = window.rule;
    }

    const rowValues = rows[cell.name];
    if (rowValues) {
      if (cell.columns.length > 0) {
        for (const [index, values] of Object.entries(rowValues)) {
          const row = cell.rows[Number(index)];
          if (!row) {
            continue;
          }

          for (const [column, value] of Object.entries(values)) {
            const columnIndex = cell.columns.findIndex((candidate) => candidate.name === column);
            if (columnIndex >= 0) {
              row.cells[columnIndex] = value;
            }
          }
        }
      }

      const specialized = cell as unknown as Record<string, unknown[]>;
      for (const key of ['regions', 'images', 'colours', 'colourPoints', 'keys', 'narrowRows']) {
        const list = specialized[key];
        if (!Array.isArray(list)) {
          continue;
        }

        for (const [index, values] of Object.entries(rowValues)) {
          const row = list[Number(index)];
          if (!row) {
            continue;
          }

          for (const [column, value] of Object.entries(values)) {
            applyRowCell(row, column, value);
          }
        }
      }
    }
  };
  /* eslint-enable max-depth */
  const paint = (rows: EditorActionForm['rows']): void => {
    for (const row of rows) {
      for (const cell of row.cells) {
        paintCell(cell);
      }
    }
  };

  paint(next.rows);
  paint(next.advancedRows);
  for (const row of next.returns) {
    const change = returns[row.key];
    if (!change) {
      continue;
    }

    if (change.ticked !== undefined) {
      row.ticked = change.ticked;
    }

    if (change.name !== undefined) {
      row.name = change.name;
    }
  }

  for (const argument of next.callArguments) {
    const change = calls[argument.name];
    if (!change) {
      continue;
    }

    if (change.given !== undefined) {
      argument.given = change.given;
    }

    if (change.value !== undefined) {
      argument.value = change.value;
    }
  }

  for (const [field, change] of Object.entries(meta)) {
    applyMeta(next, field, change.value, change.unit);
  }

  if (next.globalDraft) {
    for (const [field, value] of Object.entries(global)) {
      if (field === 'persist') {
        next.globalDraft.persistValue = value === 'true';
      } else if (field === 'name') {
        next.globalDraft.name = value;
      } else if (field === 'type') {
        next.globalDraft.type = value;
      } else if (field === 'description') {
        next.globalDraft.description = value;
      }
    }
  }

  return next;
}
/* eslint-enable max-lines-per-function, complexity */

/**
 * The popup's one mutable state box plus the bridge helpers every command family shares.
 *
 * Draft edits run through one serial queue: answers then arrive in the order the person made the
 * edits, so a slow earlier answer cannot overwrite a later form; a failed command settles and
 * lets the ones behind it run. A picker that keeps a modal open stays out of the queue, because
 * the value editor behind the same modal has to edit the draft while the picker is waiting.
 */
export class PopupCore {
  readonly state: PopupState = {
    actionForm: null,
    actionPage: '',
    actionError: '',
    trial: null,
    valueEditor: null,
    valueError: '',
    catalogue: null,
    opened: [],
    feeds: [],
    pins: [],
    sources: {},
    fieldDraft: {},
    returnDraft: {},
    windowDraft: {},
    callDraft: {},
    metaDraft: {},
    globalDraft: {},
    rowDraft: {},
    branchDraft: 0,
    rowOps: [],
    conditionOps: [],
  };

  private readonly listeners = new Set<() => void>();

  private tail: Promise<void> = Promise.resolve();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    listener();
    return () => this.listeners.delete(listener);
  }

  notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** A draft starts from what the graph says about the node: its links, its pins, its choices. */
  beginDraft(draft: PopupDraft): void {
    this.state.opened = draft.feeds.map((feed) => feed.param);
    this.state.feeds = [...draft.feeds];
    this.state.pins = [...draft.pins];
    this.state.sources = { ...draft.sources };
    this.state.fieldDraft = {};
    this.state.returnDraft = {};
    this.state.windowDraft = {};
    this.state.callDraft = {};
    this.state.metaDraft = {};
    this.state.globalDraft = {};
    this.state.rowDraft = {};
    this.state.branchDraft = 0;
    this.state.rowOps = [];
    this.state.conditionOps = [];
  }

  /** Holds one simple field in the page until confirm; the host sees it in the confirm batch. */
  setField(name: string, field: string, value: string): void {
    this.state.fieldDraft = {
      ...this.state.fieldDraft,
      [name]: { ...this.state.fieldDraft[name], [field]: value },
    };
    if (this.state.actionForm) {
      this.state.actionForm = withFieldDraft(
        this.state.actionForm, this.state.fieldDraft, this.state.returnDraft,
        this.state.windowDraft, this.state.callDraft, this.state.metaDraft,
        this.state.globalDraft, this.state.rowDraft);
    }

    this.notify();
  }

  /** Whether the field is a generic table whose cells the page can hold. */
  canEditRow(name: string): boolean {
    const cell = this.cellFor(name);
    return cell ? cell.columns.length > 0
      || cell.regions.length > 0 || cell.images.length > 0 || cell.colours.length > 0
      || cell.colourPoints.length > 0 || cell.keys.length > 0 || cell.narrowRows.length > 0
      : false;
  }

  /** Whether the field's row structure can be changed entirely in the page. */
  canEditStructure(name: string): boolean {
    return this.rowListFor(name) !== undefined;
  }

  private conditionField(name: string): EditorActionForm['rows'][number]['cells'][number] | undefined {
    const form = this.state.actionForm;
    if (!form) {
      return undefined;
    }

    for (const row of [...form.rows, ...form.advancedRows]) {
      const cell = row.cells.find((candidate) => candidate.name === name);
      if (cell?.condition) {
        return cell;
      }
    }

    return undefined;
  }

  addCondition(kind: 'row' | 'group', stepId: string, name: string, path: number[]): void {
    const field = this.conditionField(name);
    if (!field?.condition) {
      return;
    }

    const node = { kind, join: 'All', left: '', compare: '', right: '', children: [] };
    const parent = path.length === 0
      ? field.condition
      : this.nodeAt(field.condition.nodes, path) as { children: unknown[] };
    if (parent && 'children' in parent) {
      (parent.children as unknown[]).push(node);
    } else {
      field.condition.nodes.push(node as never);
    }

    this.state.conditionOps.push({ kind: kind === 'row' ? 'rowAdd' : 'groupAdd', stepId, name, path });
    this.notify();
  }

  removeCondition(stepId: string, name: string, path: number[]): void {
    const field = this.conditionField(name);
    if (!field?.condition || path.length === 0) {
      return;
    }

    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1]!;
    const parent = parentPath.length === 0
      ? { children: field.condition.nodes }
      : this.nodeAt(field.condition.nodes, parentPath) as { children: unknown[] };
    parent.children.splice(index, 1);
    this.state.conditionOps.push({ kind: 'rowRemove', stepId, name, path });
    this.notify();
  }

  setConditionRow(stepId: string, name: string, path: number[], field: string, value: string): void {
    const target = this.nodeAt(this.conditionField(name)?.condition?.nodes ?? [], path);
    if (!target) {
      return;
    }

    target[field] = value;
    this.state.conditionOps.push({ kind: 'row', stepId, name, path, field, value });
    this.notify();
  }

  setConditionJoin(stepId: string, name: string, path: number[], join: string): void {
    const condition = this.conditionField(name)?.condition;
    if (!condition) {
      return;
    }

    if (path.length === 0) {
      condition.join = join;
    } else {
      const target = this.nodeAt(condition.nodes, path);
      if (target) {
        target['join'] = join;
      }
    }

    this.state.conditionOps.push({ kind: 'join', stepId, name, path, join });
    this.notify();
  }

  private nodeAt(nodes: unknown[], path: number[]): Record<string, unknown> | undefined {
    let current: unknown = { children: nodes };
    for (const index of path) {
      const children = (current as { children?: unknown[] }).children;
      current = children?.[index];
      if (!current) {
        return undefined;
      }
    }

    return current as Record<string, unknown>;
  }

  private rowListFor(name: string): unknown[] | undefined {
    const cell = this.cellFor(name);
    if (!cell) {
      return undefined;
    }

    if (cell.columns.length > 0) {
      return cell.rows;
    }

    const specialized = cell as unknown as Record<string, unknown[]>;
    for (const key of ['regions', 'images', 'colours', 'colourPoints', 'keys', 'narrowRows']) {
      if (Array.isArray(specialized[key]) && specialized[key].length > 0) {
        return specialized[key];
      }
    }

    return undefined;
  }

  private blankRow(cell: EditorActionForm['rows'][number]['cells'][number]): unknown {
    if (cell.columns.length > 0) {
      return { cells: cell.columns.map(() => '') };
    }

    if (cell.regions.length > 0) {
      const empty = (): { text: string; parts: [] } => ({ text: '', parts: [] });
      return { x: empty(), y: empty(), width: empty(), height: empty(), variable: empty() };
    }

    if (cell.images.length > 0) {
      return { text: '', canMoveUp: false, canMoveDown: false, preview: null, parts: [], suggestions: [] };
    }

    if (cell.colours.length > 0) {
      return { colour: '', tolerance: '' };
    }

    if (cell.colourPoints.length > 0) {
      return { dx: '', dy: '', colour: '', mustNot: false, tolerance: '' };
    }

    if (cell.keys.length > 0) {
      return { number: cell.keys.length + 1, keys: '', hold: '', gap: '' };
    }

    const narrow = cell.narrowRows[0];
    return { how: narrow?.ways[0]?.value ?? '', value: '', count: '', needsValue: false, wantsWords: false, onPage: false, ways: narrow?.ways ?? [] };
  }

  private cellFor(name: string): EditorActionForm['rows'][number]['cells'][number] | undefined {
    const form = this.state.actionForm;
    if (!form) {
      return undefined;
    }

    for (const row of [...form.rows, ...form.advancedRows]) {
      const cell = row.cells.find((candidate) => candidate.name === name);
      if (cell) {
        return cell;
      }
    }

    return undefined;
  }

  /** Adds one blank generic row in the page; the host applies the same operation at confirm. */
  addGenericRow(name: string): void {
    const cell = this.cellFor(name);
    const list = this.rowListFor(name);
    if (!cell || !list) {
      return;
    }

    list.push(this.blankRow(cell));
    this.state.rowOps.push({ kind: 'add', name, index: list.length - 1 });
    this.remapRows(name, list.length);
    this.notify();
  }

  removeGenericRow(name: string, index: number): void {
    const list = this.rowListFor(name);
    if (!list || index < 0 || index >= list.length) {
      return;
    }

    list.splice(index, 1);
    this.state.rowOps.push({ kind: 'remove', name, index });
    this.remapRows(name, list.length);
    this.notify();
  }

  moveGenericRow(name: string, index: number, by: number): void {
    const list = this.rowListFor(name);
    if (!list || index < 0 || index >= list.length) {
      return;
    }

    const target = index + by;
    if (target < 0 || target >= list.length) {
      return;
    }

    const [row] = list.splice(index, 1);
    if (!row) {
      return;
    }

    list.splice(target, 0, row);
    this.state.rowOps.push({ kind: 'move', name, index, by });
    this.remapRows(name, list.length);
    this.notify();
  }

  private remapRows(name: string, count: number): void {
    const rows = this.state.rowDraft[name];
    if (!rows) {
      return;
    }

    this.state.rowDraft = {
      ...this.state.rowDraft,
      [name]: Object.fromEntries(Object.entries(rows)
        .filter(([index]) => Number(index) < count)
        .map(([index, values]) => [index, values])),
    };
  }

  /** Adds one branch to the page's draft; the host applies it at confirm. */
  addBranch(): void {
    this.state.branchDraft += 1;
    this.notify();
  }

  /** Holds one generic-row cell in the page until confirm. */
  setRow(name: string, index: number, column: string, value: string): void {
    this.state.rowDraft = {
      ...this.state.rowDraft,
      [name]: {
        ...this.state.rowDraft[name],
        [index]: { ...this.state.rowDraft[name]?.[index], [column]: value },
      },
    };
    if (this.state.actionForm) {
      this.state.actionForm = withFieldDraft(
        this.state.actionForm, this.state.fieldDraft, this.state.returnDraft,
        this.state.windowDraft, this.state.callDraft, this.state.metaDraft,
        this.state.globalDraft, this.state.rowDraft);
    }

    this.notify();
  }

  /** Holds one global declaration field in the page until confirm. */
  setGlobal(field: string, value: string): void {
    this.state.globalDraft = { ...this.state.globalDraft, [field]: value };
    if (this.state.actionForm) {
      this.state.actionForm = withFieldDraft(
        this.state.actionForm, this.state.fieldDraft, this.state.returnDraft,
        this.state.windowDraft, this.state.callDraft, this.state.metaDraft,
        this.state.globalDraft, this.state.rowDraft);
    }

    this.notify();
  }

  /** Holds one execution setting in the page until confirm. */
  setMeta(field: string, value: string, unit = ''): void {
    this.state.metaDraft = {
      ...this.state.metaDraft,
      [field]: { value, unit },
    };
    if (this.state.actionForm) {
      this.state.actionForm = withFieldDraft(
        this.state.actionForm, this.state.fieldDraft, this.state.returnDraft,
        this.state.windowDraft, this.state.callDraft, this.state.metaDraft,
        this.state.globalDraft, this.state.rowDraft);
    }

    this.notify();
  }

  /** Holds one window choice or rule in the page until confirm. */
  setWindow(name: string, change: { choice?: string; value?: string; rule?: string }): void {
    this.state.windowDraft = {
      ...this.state.windowDraft,
      [name]: { ...this.state.windowDraft[name], ...change },
    };
    if (this.state.actionForm) {
      this.state.actionForm = withFieldDraft(
        this.state.actionForm, this.state.fieldDraft, this.state.returnDraft,
        this.state.windowDraft, this.state.callDraft, this.state.metaDraft,
        this.state.globalDraft, this.state.rowDraft);
    }

    this.notify();
  }

  /** Holds one macro call argument in the page until confirm. */
  setCall(name: string, change: { given?: boolean; value?: string }): void {
    this.state.callDraft = {
      ...this.state.callDraft,
      [name]: { ...this.state.callDraft[name], ...change },
    };
    if (this.state.actionForm) {
      this.state.actionForm = withFieldDraft(
        this.state.actionForm, this.state.fieldDraft, this.state.returnDraft,
        this.state.windowDraft, this.state.callDraft, this.state.metaDraft,
        this.state.globalDraft, this.state.rowDraft);
    }

    this.notify();
  }

  /** Holds one return row in the page until confirm. */
  setReturn(key: string, change: { ticked?: boolean; name?: string }): void {
    this.state.returnDraft = {
      ...this.state.returnDraft,
      [key]: { ...this.state.returnDraft[key], ...change },
    };
    if (this.state.actionForm) {
      this.state.actionForm = withFieldDraft(
        this.state.actionForm, this.state.fieldDraft, this.state.returnDraft,
        this.state.windowDraft, this.state.callDraft, this.state.metaDraft,
        this.state.globalDraft, this.state.rowDraft);
    }

    this.notify();
  }

  /** A draft is over, confirmed or dropped: none of its links may colour the next one. */
  endDraft(): void {
    this.state.opened = [];
    this.state.feeds = [];
    this.state.pins = [];
    this.state.sources = {};
    this.state.fieldDraft = {};
    this.state.returnDraft = {};
    this.state.windowDraft = {};
    this.state.callDraft = {};
    this.state.metaDraft = {};
    this.state.globalDraft = {};
    this.state.rowDraft = {};
    this.state.branchDraft = 0;
    this.state.rowOps = [];
    this.state.conditionOps = [];
  }

  /** Appends one bridge request to the queue and returns its answer. */
  request<T>(method: string, params?: unknown): Promise<T> {
    return this.serial(() => bridge.value.call<T>(method as BridgeMethod, params));
  }

  /** One draft edit answered with the whole form; queued with every other edit. */
  formCall(method: string, params?: unknown): Promise<boolean> {
    return this.serial(async () => {
      try {
        const form = await bridge.value.call<EditorActionForm>(method as BridgeMethod, params);
        return this.applyForm(method, form);
      } catch (error) {
        return this.failAction(error);
      }
    });
  }

  /** The same form answer for a command that must not hold the edit queue. */
  async formCallNow(method: string, params?: unknown): Promise<boolean> {
    try {
      const form = await bridge.value.call<EditorActionForm>(method as BridgeMethod, params);
      return this.applyForm(method, form);
    } catch (error) {
      return this.failAction(error);
    }
  }

  /** One edit through the action command union. */
  actionEdit(command: EditorActionCommand): Promise<boolean> {
    return this.formCall('editor.action', command);
  }

  /** A queued command whose answer the popup does not read; a failure still lands in the banner. */
  plainCall(method: string, params?: unknown): Promise<boolean> {
    return this.serial(async () => {
      try {
        await bridge.value.call(method as BridgeMethod, params);
        this.notify();
        return true;
      } catch (error) {
        return this.failAction(error);
      }
    });
  }

  failAction(error: unknown): boolean {
    this.state.actionError = describeError(error);
    this.notify();
    return false;
  }

  failValue(error: unknown): boolean {
    this.state.valueError = describeError(error);
    this.notify();
    return false;
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const result = this.tail.then(work, work);
    this.tail = result.then(() => undefined, () => undefined);
    return result;
  }

  private applyForm(method: string, form: EditorActionForm | null | undefined): boolean {
    if (!isAnswer(form)) {
      return this.failAction(new Error(`${method} answered nothing`));
    }

    const shown = withFieldDraft(form, this.state.fieldDraft, this.state.returnDraft,
      this.state.windowDraft, this.state.callDraft, this.state.metaDraft,
      this.state.globalDraft, this.state.rowDraft);
    this.state.actionForm = shown.open ? shown : null;
    this.state.actionPage = shown.page;
    this.state.actionError = '';
    this.notify();
    return true;
  }
}
