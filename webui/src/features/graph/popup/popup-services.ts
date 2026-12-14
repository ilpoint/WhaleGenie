/* eslint-disable max-lines -- the action service is one bridge-facing facade; its draft helpers are split by concern at the method level. */
import { describeError } from '../../../shared/errors.js';

/** Field kinds whose value the page can hold without asking the host on every keystroke. */
const SIMPLE_FIELDS = new Set(['text', 'name', 'number', 'unit', 'bool', 'choice']);
import { isAnswer } from './popup-core.js';
import type { PopupCore } from './popup-core.js';
import type {
  EditorActionCommand,
  EditorKeyPad,
  EditorTrialReply,
  EditorValueCommand,
  EditorValueKeyCommand,
  EditorValueOpenCommand,
  EditorValueOutcome,
  EditorValueSnapshot,
  EditorWindowPreview,
  GraphNodeFormResult,
  PopupDraft,
  PopupFeed,
} from './popup-types.js';

/** A new step has no links, no pins and nothing upstream of it yet. */
const EMPTY_DRAFT: PopupDraft = { feeds: [], pins: [], sources: {} };

/**
 * The action command family of the node form. The host owns the draft; every edit comes back as
 * the whole form, and an answer the host does not give becomes the popup's own error text.
 */
export class PopupActionService {
  constructor(private readonly core: PopupCore) {}

  /**
   * Opens one node's draft; the graph JSON is what the host turns into a temporary document.
   * `draft` is what the graph says about where the node's values come from: the links it has, the
   * pins it turned on and the upstream results each parameter could take.
   */
  openNode(graph: unknown, nodeId: string, macro?: string, draft: PopupDraft = EMPTY_DRAFT): Promise<boolean> {
    this.core.beginDraft(draft);
    return this.core.formCall('editor.actionOpen', { graph, nodeId, macro });
  }

  /** Opens a draft for a new node inside a subgraph. */
  openAction(type: string, target: { parentId?: string; list?: string } = {}): Promise<boolean> {
    this.core.beginDraft(EMPTY_DRAFT);
    return this.core.formCall('editor.actionOpen', { type, ...target });
  }

  /**
   * Drops the link that feeds one parameter: the form's own field for it takes over, and
   * confirming writes what the person types there instead of the upstream result.
   */
  cutFeed(param: string): void {
    this.setSource(param, null);
  }

  /** Chooses where a parameter's value comes from: an upstream result, or nothing for typing it here. */
  setSource(param: string, feed: PopupFeed | null): void {
    const state = this.core.state;
    const at = state.feeds.findIndex((item) => item.param === param);
    const feeds = state.feeds.filter((item) => item.param !== param);
    if (feed) {
      // A parameter keeps its place among the links: another source replaces the one it had.
      feeds.splice(at < 0 ? feeds.length : at, 0, feed);
    }

    state.feeds = feeds;
    this.core.notify();
  }

  /** Turns the input pin of a parameter on or off; a pin turned off takes its link with it. */
  setPin(param: string, on: boolean): void {
    const state = this.core.state;
    const pins = new Set(state.pins);
    if (on) {
      pins.add(param);
    } else {
      pins.delete(param);
      state.feeds = state.feeds.filter((feed) => feed.param !== param);
    }

    state.pins = [...pins];
    this.core.notify();
  }

  async setActionPage(page: string): Promise<void> {
    await this.core.actionEdit({ kind: 'page', page });
  }

  /** Confirms the draft and hands the node patch back; no document is touched here. */
  async confirmAction(): Promise<GraphNodeFormResult | null> {
    const result = await this.draftResult();
    if (!result) {
      return null;
    }

    this.core.state.actionForm = null;
    this.core.state.actionError = '';
    this.core.endDraft();
    this.core.notify();
    return result;
  }

  /** Saves the current draft without closing the floating editor. */
  async saveActionDraft(): Promise<GraphNodeFormResult | null> {
    return this.draftResult();
  }

  private async draftResult(): Promise<GraphNodeFormResult | null> {
    if (!this.core.state.actionForm?.canConfirm) {
      return null;
    }

    try {
      const fields = this.core.state.fieldDraft;
      const returns = this.core.state.returnDraft;
      const windows = this.core.state.windowDraft;
      const calls = this.core.state.callDraft;
      const meta = this.core.state.metaDraft;
      const global = this.core.state.globalDraft;
      const rows = this.core.state.rowDraft;
      const rowOps = this.core.state.rowOps;
      const branches = this.core.state.branchDraft;
      const conditions = this.core.state.conditionOps;
      const answer = await this.core.request<Omit<GraphNodeFormResult, 'cut' | 'pins'>>(
        'editor.actionConfirm', { fields, returns, windows, calls, meta, global, rows, rowOps, branches, conditions });
      if (!isAnswer(answer)) {
        return this.fail(new Error('editor.actionConfirm answered nothing'));
      }

      // The host's step holds no edges and no pins, so the page says which survived the draft.
      const { opened, feeds, pins } = this.core.state;
      return {
        ...answer,
        feeds: feeds.map(({ param, from }) => ({ param, from })),
        cut: opened.filter((param) => !feeds.some((feed) => feed.param === param)),
        pins: [...pins],
      };
    } catch (error) {
      return this.fail(error);
    }
  }

  async cancelAction(): Promise<void> {
    if (!this.core.state.actionForm) {
      return;
    }

    try {
      await this.core.request('editor.actionCancel');
    } catch {
      // The form is popup state; closing it must not be blocked by a failed discard.
    }

    this.core.state.actionForm = null;
    this.core.state.actionError = '';
    this.core.endDraft();
    this.core.notify();
  }

  patchActionField(name: string, field: string, value: string): Promise<boolean> {
    // The simple field kinds belong to the page; the host applies the batch when the draft is
    // confirmed. Rows, conditions, calls and metadata still edit the host's draft directly.
    if (SIMPLE_FIELDS.has(field)) {
      this.core.setField(name, field, value);
      return Promise.resolve(true);
    }

    return this.core.actionEdit({ kind: 'field', name, field, value });
  }

  addActionRow(name: string): Promise<boolean> {
    if (this.core.canEditStructure(name)) {
      this.core.addGenericRow(name);
      return Promise.resolve(true);
    }

    return this.core.actionEdit({ kind: 'rowAdd', name });
  }

  removeActionRow(name: string, index: number): Promise<boolean> {
    if (this.core.canEditStructure(name)) {
      this.core.removeGenericRow(name, index);
      return Promise.resolve(true);
    }

    return this.core.actionEdit({ kind: 'rowRemove', name, index });
  }

  moveActionRow(name: string, index: number, by: number): Promise<boolean> {
    if (this.core.canEditStructure(name)) {
      this.core.moveGenericRow(name, index, by);
      return Promise.resolve(true);
    }

    return this.core.actionEdit({ kind: 'rowMove', name, index, by });
  }

  patchActionRow(name: string, index: number, column: string, value: string): Promise<boolean> {
    if (this.core.canEditRow(name)) {
      this.core.setRow(name, index, column, value);
      return Promise.resolve(true);
    }

    return this.core.actionEdit({ kind: 'rowCell', name, index, column, value });
  }

  patchActionReturn(key: string, change: { ticked?: boolean; name?: string }): Promise<boolean> {
    this.core.setReturn(key, change);
    return Promise.resolve(true);
  }

  fixActionReturnName(key: string): Promise<boolean> {
    return this.core.actionEdit({ kind: 'returnsFixName', key });
  }

  patchActionCallArgument(name: string, change: { given?: boolean; value?: string }): Promise<boolean> {
    this.core.setCall(name, change);
    return Promise.resolve(true);
  }

  patchActionMeta(field: string, value: string, unit = ''): Promise<boolean> {
    this.core.setMeta(field, value, unit);
    return Promise.resolve(true);
  }

  patchActionGlobal(field: string, value: string): Promise<boolean> {
    this.core.setGlobal(field, value);
    return Promise.resolve(true);
  }

  addActionBranch(): Promise<boolean> {
    this.core.addBranch();
    return Promise.resolve(true);
  }

  applyActionWindow(name: string, choice: string, value = ''): Promise<boolean> {
    this.core.setWindow(name, { choice, value });
    return Promise.resolve(true);
  }

  applyActionWindowRule(name: string, rule: string): Promise<boolean> {
    this.core.setWindow(name, { rule });
    return Promise.resolve(true);
  }

  testActionBrowser(name: string): Promise<boolean> {
    return this.core.formCall('editor.actionTestBrowser', { name });
  }

  testActionElement(name: string): Promise<boolean> {
    return this.core.formCall('editor.actionTestElement', { name });
  }

  testNarrow(name: string, index: number): Promise<boolean> {
    return this.core.formCall('editor.actionTestNarrow', { name, index });
  }

  async previewActionWindow(name: string, rule: string): Promise<EditorWindowPreview | null> {
    try {
      const preview = await this.core.request<EditorWindowPreview | null>(
        'editor.actionWindowPreview', { name, rule });
      return preview ?? null;
    } catch (error) {
      return this.fail(error);
    }
  }

  async runAction(confirmed = false): Promise<EditorTrialReply | null> {
    try {
      if (!await this.flushSimple()) {
        return null;
      }

      const reply = await this.core.request<EditorTrialReply>('editor.actionRun', { confirmed });
      if (reply?.result) {
        this.core.state.trial = reply.result;
        this.core.notify();
      }

      return reply ?? null;
    } catch (error) {
      return this.fail(error);
    }
  }

  closeTrial(): void {
    this.core.state.trial = null;
    this.core.notify();
  }

  async keyPad(mode = 'key'): Promise<EditorKeyPad | null> {
    try {
      const pad = await this.core.request<EditorKeyPad>('editor.actionKeyPad', { mode });
      return isAnswer(pad) ? pad : null;
    } catch (error) {
      return this.fail(error);
    }
  }

  padKey(name: string, key: string, index = -1, mode = 'key'): Promise<boolean> {
    return this.core.actionEdit({ kind: 'padKey', name, key, index, mode });
  }

  /** The look pickers keep a modal open, so their command must not hold the edit queue. */
  async pickAction(name: string, mode: string, index = -1): Promise<boolean> {
    if (!await this.flushSimple()) {
      return false;
    }

    if (mode === 'lookOffset' || mode === 'lookColours') {
      return this.core.formCallNow('editor.actionLook', {
        name, mode: mode === 'lookColours' ? 'colours' : 'offset', index,
      });
    }

    return this.core.formCall('editor.actionPick', { name, mode, index });
  }

  /** Applies the simple draft to the host before a command that is not part of the page's draft. */
  // eslint-disable-next-line complexity -- one loop per draft kind, kept together with the batch it mirrors.
  private async flushSimple(): Promise<boolean> {
    const nodes = Object.entries(this.core.state.fieldDraft);
    if (nodes.length === 0) {
      return true;
    }

    for (const [name, fields] of nodes) {
      for (const [field, value] of Object.entries(fields)) {
        if (!await this.core.actionEdit({ kind: 'field', name, field, value })) {
          return false;
        }
      }
    }

    for (const [key, change] of Object.entries(this.core.state.returnDraft)) {
      if (!await this.core.actionEdit({ kind: 'returns', key, ...change })) {
        return false;
      }
    }

    for (const [name, change] of Object.entries(this.core.state.windowDraft)) {
      if (!await this.core.actionEdit({ kind: 'window', name, choice: change.choice ?? '', value: change.value ?? '' })) {
        return false;
      }
    }

    for (const [name, change] of Object.entries(this.core.state.callDraft)) {
      if (!await this.core.actionEdit({ kind: 'callArgument', name, ...change })) {
        return false;
      }
    }

    for (const [field, change] of Object.entries(this.core.state.metaDraft)) {
      if (!await this.core.actionEdit({ kind: 'meta', field, value: change.value, unit: change.unit })) {
        return false;
      }
    }

    for (const [field, value] of Object.entries(this.core.state.globalDraft)) {
      if (!await this.core.actionEdit({ kind: 'global', field, value })) {
        return false;
      }
    }

    for (const op of this.core.state.rowOps) {
      const command: EditorActionCommand = op.kind === 'add'
        ? { kind: 'rowAdd', name: op.name }
        : op.kind === 'remove'
          ? { kind: 'rowRemove', name: op.name, index: op.index }
          : { kind: 'rowMove', name: op.name, index: op.index, by: op.by ?? 0 };
      if (!await this.core.actionEdit(command)) {
        return false;
      }
    }

    for (const [name, rows] of Object.entries(this.core.state.rowDraft)) {
      for (const [index, columns] of Object.entries(rows)) {
        for (const [column, value] of Object.entries(columns)) {
          if (!await this.core.actionEdit({ kind: 'rowCell', name, index: Number(index), column, value })) {
            return false;
          }
        }
      }
    }

    for (let index = 0; index < this.core.state.branchDraft; index += 1) {
      if (!await this.core.actionEdit({ kind: 'branch' })) {
        return false;
      }
    }

    for (const condition of this.core.state.conditionOps) {
      if (!await this.core.plainCall('editor.condition', condition)) {
        return false;
      }
    }

    this.core.state.fieldDraft = {};
    this.core.state.returnDraft = {};
    this.core.state.windowDraft = {};
    this.core.state.callDraft = {};
    this.core.state.metaDraft = {};
    this.core.state.globalDraft = {};
    this.core.state.rowDraft = {};
    this.core.state.rowOps = [];
    this.core.state.branchDraft = 0;
    this.core.state.conditionOps = [];
    this.core.notify();
    return true;
  }

  async pickWindowForAction(): Promise<{ chosen: boolean; rule: string; title: string } | null> {
    try {
      const picked = await this.core.request<{ chosen: boolean; rule: string; title: string }>(
        'editor.actionWindowPick');
      return isAnswer(picked) ? picked : null;
    } catch (error) {
      return this.fail(error);
    }
  }

  private fail(error: unknown): null {
    this.core.failAction(error);
    return null;
  }
}

/** The value command family: one value window over the draft, answered with its own snapshot. */
export class PopupValueService {
  constructor(private readonly core: PopupCore) {}

  async openValue(stepId: string, parameter: string): Promise<void> {
    await this.open({ kind: 'open', step: stepId, parameter });
  }

  async openCallArgument(name: string): Promise<void> {
    await this.openAt({ step: '', parameter: name, argument: name });
  }

  async openDeclaration(index: number): Promise<void> {
    await this.openAt({ step: '', parameter: '', declarationIndex: index });
  }

  async openGlobal(): Promise<void> {
    await this.openAt({ step: '', parameter: '', globalDraft: true });
  }

  async openVariable(family: 'local' | 'global', name: string): Promise<void> {
    await this.openAt({ step: '', parameter: '', variableFamily: family, variableName: name });
  }

  async openConditionValue(stepId: string, parameter: string, path: number[],
    field: 'left' | 'right'): Promise<void> {
    await this.openAt({
      step: stepId,
      parameter,
      conditionField: field,
      conditionPath: path,
    });
  }

  async openRowValue(stepId: string, parameter: string, rowIndex: number,
    column: string): Promise<void> {
    await this.openAt({
      step: stepId,
      parameter,
      rowIndex,
      column,
    });
  }

  async valueCommand(action: string, params: Record<string, unknown> = {}): Promise<void> {
    const command = { kind: 'command', action, ...params } as EditorValueKeyCommand;
    try {
      const snapshot = await this.core.request<EditorValueSnapshot>('editor.value', command);
      if (!isAnswer(snapshot)) {
        throw new Error('editor.value answered nothing');
      }

      this.core.state.valueEditor = snapshot;
      this.core.state.valueError = '';
    } catch (error) {
      this.core.state.valueError = describeError(error);
    }

    this.core.notify();
  }

  /** Confirms the value window; true only once it closed, so a refused draft stops a save. */
  async confirmValue(): Promise<boolean> {
    try {
      const outcome = await this.core.request<EditorValueOutcome>('editor.value', { kind: 'confirm' });
      if (!isAnswer(outcome)) {
        throw new Error('editor.value answered nothing');
      }

      if (outcome.closed) {
        this.core.state.valueEditor = null;
        this.core.state.valueError = '';
      } else {
        this.core.state.valueEditor = outcome.snapshot ?? null;
        this.core.state.valueError = outcome.snapshot?.noteIsProblem ? outcome.snapshot.note : '';
      }

      this.core.notify();
      return outcome.closed === true;
    } catch (error) {
      this.core.failValue(error);
      return false;
    }
  }

  async cancelValue(): Promise<void> {
    try {
      await this.core.request('editor.value', { kind: 'cancel' });
    } catch (error) {
      this.core.state.valueError = describeError(error);
    }

    this.core.state.valueEditor = null;
    this.core.state.valueError = '';
    this.core.notify();
  }

  closeValue(): void {
    if (this.core.state.valueEditor) {
      this.core.state.valueEditor = null;
      this.core.state.valueError = '';
      this.core.notify();
    }
  }

  private async openAt(params: Omit<EditorValueOpenCommand, 'kind'>): Promise<void> {
    await this.open({ kind: 'open', ...params });
  }

  private async open(command: EditorValueCommand): Promise<void> {
    try {
      const snapshot = await this.core.request<EditorValueSnapshot>('editor.value', command);
      if (!isAnswer(snapshot)) {
        throw new Error('editor.value answered nothing');
      }

      this.core.state.valueEditor = snapshot;
      this.core.state.valueError = '';
    } catch (error) {
      this.core.state.valueError = describeError(error);
    }

    this.core.notify();
  }
}

/** The condition tree commands plus the image picker of the draft form. */
export class PopupStepService {
  constructor(private readonly core: PopupCore, private readonly action: PopupActionService) {}

  addConditionRow(stepId: string, name: string, path: number[] = []): Promise<boolean> {
    this.core.addCondition('row', stepId, name, path);
    return Promise.resolve(true);
  }

  addConditionGroup(stepId: string, name: string, path: number[] = []): Promise<boolean> {
    this.core.addCondition('group', stepId, name, path);
    return Promise.resolve(true);
  }

  removeConditionNode(stepId: string, name: string, path: number[]): Promise<boolean> {
    this.core.removeCondition(stepId, name, path);
    return Promise.resolve(true);
  }

  setConditionRow(stepId: string, name: string, path: number[], field: string,
    value: string): Promise<boolean> {
    this.core.setConditionRow(stepId, name, path, field, value);
    return Promise.resolve(true);
  }

  setConditionJoin(stepId: string, name: string, path: number[], join: string): Promise<boolean> {
    this.core.setConditionJoin(stepId, name, path, join);
    return Promise.resolve(true);
  }

  /** The image picker is a host dialog; a chosen path becomes the field's own text. */
  async pickImage(_stepId: string, name: string): Promise<void> {
    try {
      const picked = await this.core.request<{ path: string | null }>('dialog.pickImage');
      if (picked?.path) {
        await this.action.patchActionField(name, 'text', picked.path);
      }
    } catch (error) {
      this.core.failAction(error);
    }
  }

}
