import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { t } from '../../shared/strings/strings.js';
import { FlowCanvas } from './graph-flow-canvas.js';
import { listAt } from './graph-commands.js';
import { GraphWorkbench, breakpointState, rowKey } from './graph-workbench.js';
import type { ParamField } from './node-params.js';
import type { ActionNames } from './graph-actions.js';
import { GraphValueController, pickGraphValue } from './graph-value.js';
import type { GraphDocument, GraphPathStep } from './graph-model.js';
import type { EditorValueSnapshot } from '../../shared/bridge/protocol.js';
import type { GraphTriggersSnapshot, RunNode, RunState } from '../../shared/bridge/generated/types.js';
import { GraphTriggers, isTriggerNodeId } from './graph-triggers.js';
import { NodePopup } from './graph-node-popup.js';
import { workbenchCss } from './graph-workbench-css.js';
import '../../shared/value-editor/value-editor.js';
import './node-params-panel.js';
import './popup/action-editor.js';
import './trigger-window.js';

/**
 * The graph editing page element. It builds a `GraphEditor` on the canvas host and hands the
 * document to the controller; a host that wants the graph listens for `graph-change` and
 * `node-selected`. Mounting the canvas is deferred so importing the controller never loads it.
 */
@customElement('wg-graph-workbench')
export class WgGraphWorkbench extends LitElement {
  @property({ attribute: false }) initial: GraphDocument | null = null;

  @property({ attribute: false }) names: ActionNames | null = null;

  /** The macro this page edits, or empty for a loose graph file; the run loads macros by name. */
  @property({ attribute: false }) macro = '';

  @state()
  private fields: ParamField[] = [];

  @state()
  private trail: GraphPathStep[] = [];

  @state()
  private value: EditorValueSnapshot | null = null;

  @state()
  private steps: RunNode[] = [];

  @state()
  private runLoaded = '';


  private workbench: GraphWorkbench | null = null;
  private editor: FlowCanvas | null = null;
  private values: GraphValueController | null = null;
  private selectedId: string | null = null;
  private stepKey = '';
  private stopRun: (() => void) | null = null;
  private stopChanged: (() => void) | null = null;
  private stopTheme: (() => void) | null = null;
  private readonly triggerClient = new GraphTriggers((method, params) => bridge.value.call(method, params));
  private readonly nodePopup = new NodePopup(this);

  static styles = workbenchCss;

  /** The page's action palette adds through the same workbench history as a canvas edit. */
  addNode(type: string, title = ''): void {
    this.workbench?.addNode(type, title);
  }

  /** Brings a node into view and opens its parameters; the page calls this from a problem. */
  revealNode(nodeId: string, path: readonly GraphPathStep[] = []): void {
    this.workbench?.focus(nodeId, path);
  }

  get canUndo(): boolean {
    return this.workbench?.canUndo ?? false;
  }

  get canRedo(): boolean {
    return this.workbench?.canRedo ?? false;
  }

  undo(): boolean {
    const done = this.workbench?.undo() ?? false;
    this.announce();
    return done;
  }

  redo(): boolean {
    const done = this.workbench?.redo() ?? false;
    this.announce();
    return done;
  }

  get canPaste(): boolean {
    return this.workbench?.canPaste ?? false;
  }

  copy(): boolean {
    const done = this.workbench?.copySelected() ?? false;
    this.announce();
    return done;
  }

  cut(): boolean {
    const done = this.workbench?.cutSelected() ?? false;
    this.announce();
    return done;
  }

  paste(): boolean {
    const done = this.workbench?.paste() ?? false;
    this.announce();
    return done;
  }

  duplicate(): boolean {
    const done = this.workbench?.duplicateSelected() ?? false;
    this.announce();
    return done;
  }

  remove(): boolean {
    const done = this.workbench?.removeSelected() ?? false;
    this.announce();
    return done;
  }

  protected firstUpdated(): void {
    void this.mount();
  }

  /**
   * Puts another document on the canvas. The canvas and its history are torn down and built again,
   * so nothing of the previous document is left in the view.
   */
  load(document: GraphDocument): void {
    this.stopRun?.();
    this.stopRun = null;
    this.stopChanged?.();
    this.stopChanged = null;
    this.stopTheme?.();
    this.stopTheme = null;
    this.values?.close();
    this.values = null;
    this.workbench?.dispose();
    this.workbench = null;
    this.editor = null;
    this.selectedId = null;
    this.fields = [];
    this.trail = [];
    this.stepKey = '';
    this.initial = document;
    void this.mount();
  }

  protected updated(changed: PropertyValues): void {
    // The names the titles show arrived or the language changed: redraw what the canvas shows.
    if (changed.has('names') && this.workbench) {
      this.workbench.refresh();
    }

    // The entries belong to the macro on the page and are worded in the host's language.
    if (changed.has('macro') || changed.has('names')) {
      this.triggerWindow?.reload?.();
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    for (const type of ['param-value', 'param-pick', 'param-list', 'breakpoint-toggle', 'node-open']) {
      this.addEventListener(type, this.onCanvasAsk);
    }
    this.addEventListener('keydown', this.onKeyDown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const type of ['param-value', 'param-pick', 'param-list', 'breakpoint-toggle', 'node-open']) {
      this.removeEventListener(type, this.onCanvasAsk);
    }
    this.removeEventListener('keydown', this.onKeyDown);
    this.stopRun?.();
    this.stopRun = null;
    this.stopChanged?.();
    this.stopChanged = null;
    this.stopTheme?.();
    this.stopTheme = null;
    this.values?.close();
    this.values = null;
    this.workbench?.dispose();
    this.workbench = null;
    this.editor = null;
  }

  render() {
    const breakpoint = breakpointState(this.steps, this.runLoaded, this.macro, this.selectedId);
    return html`
      <div class="main">
        ${this.trail.length > 0 ? html`
          <nav class="crumbs">
            <button type="button" data-depth="0" @click=${() => this.onCrumb(0)}>${t('Graph.MacroRoot')}</button>
            ${this.trail.map((step, depth) => html`
              <span class="sep">/</span>
              ${depth + 1 < this.trail.length
                ? html`<button type="button" data-depth=${depth + 1}
                    @click=${() => this.onCrumb(depth + 1)}>${this.crumb(step, depth)}</button>`
                : html`<span class="here">${this.crumb(step, depth)}</span>`}
            `)}
          </nav>
        ` : nothing}
        <div class="canvas"></div>
      </div>
      ${this.fields.length > 0 ? html`
        <aside class="params">
          <wg-node-params .fields=${this.fields} .label=${this.selectedLabel}
            .armed=${breakpoint.armed} .canBreak=${breakpoint.canBreak} .needsRun=${!breakpoint.holds}
            @param-change=${this.onParamChange} @param-value=${this.onParamValue}
            @param-pick=${this.onParamPick} @param-list=${this.onParamList} @breakpoint-toggle=${this.onBreakpointToggle}
            @close=${this.onClose}></wg-node-params>
        </aside>
      ` : nothing}
      <wg-trigger-window .client=${this.triggerClient}
        @triggers-change=${(event: CustomEvent<GraphTriggersSnapshot>) => this.editor?.setTriggers(event.detail.entries)}
      ></wg-trigger-window>
      <wg-value-editor .snapshot=${this.value}
        .onCommand=${(action: string, params?: Record<string, unknown>) =>
          void this.attempt(() => this.values?.command(action, params ?? {}) ?? Promise.resolve())}
        .onConfirm=${() => void this.attempt(() => this.values?.confirm() ?? Promise.resolve())}
        .onCancel=${() => void this.attempt(() => this.values?.cancel() ?? Promise.resolve())}></wg-value-editor>
      <wg-action-editor @popup-confirm=${this.onPopupConfirm}></wg-action-editor>
      <wg-value-editor .snapshot=${this.nodePopup.snapshot} .onCommand=${this.nodePopup.command}
        .onConfirm=${this.nodePopup.confirmValue} .onCancel=${this.nodePopup.cancelValue}></wg-value-editor>
    `;
  }

  private async mount(): Promise<void> {
    const host = this.renderRoot.querySelector<HTMLElement>('.canvas');
    const initial = this.initial;
    if (!host || !initial) {
      return;
    }

    const editor = new FlowCanvas(host);
    editor.setDisplayName((type) => this.names?.nameOf(type) ?? type);
    this.editor = editor;
    this.values = new GraphValueController(
      (nodeId, name, value) => this.workbench?.applyParams(nodeId, { [name]: value }),
      () => {
        this.value = this.values?.snapshot ?? null;
      },
    );
    this.workbench = new GraphWorkbench(editor, initial, {
      changed: (document) => {
        this.refreshFields();
        this.announce();
        this.dispatchEvent(new CustomEvent('graph-change', { detail: document }));
      },
      selected: (nodeId) => {
        this.selectedId = nodeId;
        this.refreshFields();
        this.dispatchEvent(new CustomEvent('node-selected', { detail: nodeId }));
      },
    });
    this.announce();
    this.followRun();
  }

  /**
   * The run panel's rows outline the nodes they belong to, and a theme change repaints them: both
   * arrive as host events, so the canvas follows them without the page having to relay anything.
   */
  private followRun(): void {
    this.stopRun = bridge.value.on('run.steps', (steps) => {
      void this.followSteps(steps);
    });
    // A load answers its caller and leaves the rows alone, so the page learns which macro the run
    // holds from the state push that follows it.
    this.stopChanged = bridge.value.on('run.changed', (state) => {
      if ((state.loaded ?? '') !== this.runLoaded) {
        void this.loadRunState();
      }
    });
    this.stopTheme = bridge.value.on('theme.changed', () => {
      this.editor?.applyTheme();
    });
    void this.loadRunState();
  }

  /** A run that is already going when the page opens still outlines its node. */
  private async loadRunState(): Promise<void> {
    try {
      const state = await bridge.value.call<RunState>('run.state');
      this.steps = state.steps ?? [];
      this.runLoaded = state.loaded ?? '';
      this.stepKey = rowKey(this.steps);
      this.workbench?.setRun(this.steps, this.holdsRun());
    } catch {
      // No run to show yet; the first run.steps event paints the canvas.
    }
  }

  /**
   * The rows arrive on every step of a run. Which macro they belong to is only worth asking when
   * the list itself changed: a load replaces it, a step through the same macro does not.
   */
  private async followSteps(steps: RunNode[]): Promise<void> {
    this.steps = steps;
    this.workbench?.setRun(steps, this.holdsRun());
    if (rowKey(steps) !== this.stepKey) {
      await this.loadRunState();
    }
  }

  /** Arms or disarms the selected node's breakpoint in the run this page's macro is loaded into. */
  private onBreakpointToggle(): void {
    const id = this.selectedId;
    if (id === null) {
      return;
    }

    void this.attempt(async () => {
      const state = await bridge.value.call<RunState>('run.breakpoint', { id });
      this.steps = state.steps ?? [];
      this.stepKey = rowKey(this.steps);
      this.workbench?.setRun(this.steps, this.holdsRun());
    });
  }

  /** Whether the run holds this page's macro: only then does a node's breakpoint switch work. */
  private holdsRun(): boolean {
    return this.macro.trim().length > 0
      && this.runLoaded.trim().toLowerCase() === this.macro.trim().toLowerCase();
  }

  /** A node on the canvas asked for what the page owns; it is selected first, like a panel row. */
  private readonly onCanvasAsk = (event: Event): void => {
    const detail = (event as CustomEvent<{ nodeId: string; name: string }>).detail;
    if (!this.workbench || !detail?.nodeId) {
      return;
    }

    if (event.type === 'node-open' && isTriggerNodeId(detail.nodeId)) {
      this.triggerWindow?.open?.(detail.nodeId);
      return;
    }

    // An action node opens the node form over the whole macro; its patch comes back on confirm.
    if (event.type === 'node-open') {
      this.nodePopup.open(this.workbench, detail.nodeId, this.macro);
      return;
    }

    this.workbench.select(detail.nodeId);
    const asked = { detail: { name: detail.name } } as CustomEvent<{ name: string }>;
    if (event.type === 'param-value') {
      this.onParamValue(asked);
    } else if (event.type === 'param-pick') {
      this.onParamPick(asked);
    } else if (event.type === 'param-list') {
      this.onParamList(asked);
    } else {
      this.onBreakpointToggle();
    }
  };

  /** The node form confirmed a draft: the patch goes into the macro as one undo step. */
  private readonly onPopupConfirm = (event: Event): void => {
    void this.attempt(() => this.nodePopup.confirm(this.workbench, event));
  };

  /** Tells the page what the history can do now, so its undo and redo buttons stay honest. */
  private announce(): void {
    this.dispatchEvent(new CustomEvent('history-change', {
      detail: { canUndo: this.canUndo, canRedo: this.canRedo, canPaste: this.canPaste },
    }));
  }

  private get selectedLabel(): string {
    const node = this.workbench?.shown.nodes.find((candidate) => candidate.id === this.selectedId);
    if (!node) {
      return '';
    }

    if (node.title.length > 0) {
      return node.title;
    }

    return this.names?.nameOf(node.type) ?? node.type;
  }

  /** The words for one level of the path: the node's name and the list opened under it. */
  private crumb(step: GraphPathStep, depth: number): string {
    const parent = this.workbench ? listAt(this.workbench.document, this.trail.slice(0, depth)) : null;
    const node = parent?.nodes.find((candidate) => candidate.id === step.nodeId);
    const label = node
      ? (node.title.length > 0 ? node.title : (this.names?.nameOf(node.type) ?? node.type))
      : step.nodeId;
    return `${label} · ${step.list}`;
  }

  private refreshFields(): void {
    this.fields = this.workbench?.params ?? [];
    this.trail = [...(this.workbench?.trail ?? [])];
  }

  private onParamChange(event: CustomEvent<{ name: string; value: unknown }>): void {
    if (this.selectedId === null) {
      return;
    }

    this.workbench?.applyParams(this.selectedId, { [event.detail.name]: event.detail.value });
  }

  /** The panel asked for the value window on one field of the selected node. */
  private onParamValue(event: CustomEvent<{ name: string }>): void {
    const node = this.workbench?.shown.nodes.find((candidate) => candidate.id === this.selectedId);
    const field = this.fields.find((candidate) => candidate.name === event.detail.name);
    if (!node || !field) {
      return;
    }

    void this.attempt(() => this.values?.open({
      nodeId: node.id,
      type: node.type,
      name: field.name,
      value: field.value,
    }) ?? Promise.resolve());
  }

  /** The panel asked to put this field's desktop picker up; the host answers with the value to write. */
  private onParamPick(event: CustomEvent<{ name: string }>): void {
    const node = this.workbench?.shown.nodes.find((candidate) => candidate.id === this.selectedId);
    const field = this.fields.find((candidate) => candidate.name === event.detail.name);
    if (!node || !field) {
      return;
    }

    void this.attempt(async () => {
      const outcome = await pickGraphValue(node.type, field.name, field.value, node.params);
      if (outcome.chosen) {
        this.workbench?.applyParams(node.id, { [field.name]: outcome.value });
      }
    });
  }

  /** The panel asked to open one of the selected node's child lists. */
  private onParamList(event: CustomEvent<{ name: string }>): void {
    if (this.selectedId === null) {
      return;
    }

    this.workbench?.enter(this.selectedId, event.detail.name);
  }

  private onCrumb(depth: number): void {
    this.workbench?.goTo(depth);
  }

  /** One window command; the host's refusal becomes a notice the page shows. */
  private async attempt(work: () => Promise<void>): Promise<void> {
    try {
      await work();
      this.dispatchEvent(new CustomEvent('graph-notice', { detail: null }));
    } catch (error) {
      this.dispatchEvent(new CustomEvent('graph-notice', { detail: error }));
    }
  }

  /** The element that owns the macro's trigger entries and the window one entry's details open in. */
  private get triggerWindow(): (Element & {
    reload?: () => void;
    open?: (nodeId: string) => void;
    add?: (kind: string) => void;
    readonly isOpen?: boolean;
  }) | null {
    return this.renderRoot.querySelector('wg-trigger-window');
  }

  /** The page's bar adds an entry of this kind. */
  addTrigger(kind: string): void {
    this.triggerWindow?.add?.(kind);
  }

  /**
   * While an entry's details are open the canvas behind them keeps its own keys: none of them may
   * act on the node behind the window.
   */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.triggerWindow?.isOpen) {
      event.stopPropagation();
    }
  };

  private onClose(): void {
    this.workbench?.select(null);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-workbench': WgGraphWorkbench;
  }
}
