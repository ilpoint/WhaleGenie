import { LitElement, html, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { FlowCanvas } from './graph-flow-canvas.js';
import { flowIdOf, parseFlowId } from './graph-flow-ids.js';
import { GraphWorkbench, rowKey } from './graph-workbench.js';
import type { ActionNames } from './graph-actions.js';
import type { GraphDocument, GraphPathStep } from './graph-model.js';
import type { GraphTriggersSnapshot, RunNode, RunState } from '../../shared/bridge/generated/types.js';
import { GraphTriggers, isTriggerNodeId } from './graph-triggers.js';
import { NodePopup } from './graph-node-popup.js';
import { workbenchCss } from './graph-workbench-css.js';
import '../../shared/value-editor/value-editor.js';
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

  /** The child list the library's next action goes into, or null for the macro itself. */
  @state()
  private addTarget: GraphPathStep[] | null = null;

  @state()
  private steps: RunNode[] = [];

  @state()
  private runLoaded = '';


  private workbench: GraphWorkbench | null = null;
  private editor: FlowCanvas | null = null;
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
    this.workbench?.addNode(type, title, this.addTarget ?? []);
  }

  /** Brings a node into view; the page calls this from a problem, which names the node's subgraph. */
  revealNode(nodeId: string, path: readonly GraphPathStep[] = []): void {
    this.workbench?.focus(flowIdOf(path, nodeId));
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
    this.workbench?.dispose();
    this.workbench = null;
    this.editor = null;
    this.selectedId = null;
    this.addTarget = null;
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
    for (const type of ['param-list', 'breakpoint-toggle', 'node-open']) {
      this.addEventListener(type, this.onCanvasAsk);
    }
    this.addEventListener('keydown', this.onKeyDown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const type of ['param-list', 'breakpoint-toggle', 'node-open']) {
      this.removeEventListener(type, this.onCanvasAsk);
    }
    this.removeEventListener('keydown', this.onKeyDown);
    this.stopRun?.();
    this.stopRun = null;
    this.stopChanged?.();
    this.stopChanged = null;
    this.stopTheme?.();
    this.stopTheme = null;
    this.workbench?.dispose();
    this.workbench = null;
    this.editor = null;
  }

  render() {
    return html`
      <div class="main">
        <div class="canvas"></div>
      </div>
      <wg-trigger-window .client=${this.triggerClient}
        @triggers-change=${(event: CustomEvent<GraphTriggersSnapshot>) => this.editor?.setTriggers(event.detail.entries)}
      ></wg-trigger-window>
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
    this.workbench = new GraphWorkbench(editor, initial, {
      changed: (document) => {
        this.dropStaleTarget();
        this.announce();
        this.dispatchEvent(new CustomEvent('graph-change', { detail: document }));
      },
      selected: (nodeId) => {
        this.selectedId = nodeId;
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
    // The run knows a node by its own id, not by the place it is drawn at.
    const id = this.workbench?.locate(this.selectedId)?.node.id;
    if (id === undefined) {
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

  /** A node on the canvas asked for what the page owns: a window, a child list or a breakpoint. */
  private readonly onCanvasAsk = (event: Event): void => {
    const detail = (event as CustomEvent<{ nodeId: string; name: string }>).detail;
    if (!this.workbench || !detail?.nodeId) {
      return;
    }

    if (event.type === 'node-open') {
      if (isTriggerNodeId(detail.nodeId)) {
        this.triggerWindow?.open?.(detail.nodeId);
      } else {
        // An action node opens the node form over the whole macro; its patch comes back on confirm.
        this.nodePopup.open(this.workbench, detail.nodeId, this.macro);
      }
      return;
    }

    if (event.type === 'param-list') {
      this.toggleAddTarget(detail.nodeId, detail.name);
      return;
    }

    this.workbench.select(detail.nodeId);
    this.onBreakpointToggle();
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

  /**
   * A list's "＋" says where the library's next action goes; pressing it again lets go. The card
   * marks the list the page has picked.
   */
  private toggleAddTarget(flowId: string, list: string): void {
    const parsed = parseFlowId(flowId);
    if (!parsed) {
      return;
    }

    const picked = this.addTarget !== null && flowIdOf(this.addTarget, parsed.nodeId) === flowId;
    this.addTarget = picked ? null : [...parsed.path, { nodeId: parsed.nodeId, list }];
    if (this.addTarget === null) {
      this.editor?.setAddTarget(null);
    } else {
      this.editor?.setAddTarget(flowId, list);
    }
  }

  /** An undo or a delete can take away the container whose list was picked: the next action then joins the macro. */
  private dropStaleTarget(): void {
    const target = this.addTarget;
    const last = target?.[target.length - 1];
    if (!target || !last || this.workbench?.locate(flowIdOf(target.slice(0, -1), last.nodeId))) {
      return;
    }

    this.addTarget = null;
    this.editor?.setAddTarget(null);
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
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-workbench': WgGraphWorkbench;
  }
}
