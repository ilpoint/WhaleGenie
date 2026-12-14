import { LitElement, html, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { t } from '../../shared/strings/strings.js';
import { FlowCanvas } from './graph-flow-canvas.js';
import { flowIdOf, parseFlowId } from './graph-flow-ids.js';
import { GraphWorkbench, type NodePlace } from './graph-workbench.js';
import type { WorkflowEditorSession } from './workflow-editor-session.js';
import { RunFollower } from './graph-run-follow.js';
import type { ActionNames } from './graph-actions.js';
import type { GraphDocument, GraphPathStep } from './graph-model.js';
import type { GraphTriggersSnapshot } from '../../shared/bridge/generated/types.js';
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

  @property({ attribute: false }) session: WorkflowEditorSession | null = null;

  @property({ attribute: false }) names: ActionNames | null = null;

  /** The macro this page edits, or empty for a loose graph file; the run loads macros by name. */
  @property({ attribute: false }) macro = '';

  /** The child list the library's next action goes into, or null for the macro itself. */
  @state()
  private addTarget: GraphPathStep[] | null = null;

  /** The subgraph the canvas is showing, empty on the macro itself. */
  @state()
  private viewPath: readonly GraphPathStep[] = [];

  private workbench: GraphWorkbench | null = null;
  private editor: FlowCanvas | null = null;
  private selectedId: string | null = null;
  /** The host's run, followed for the canvas: its rows, the macro it holds and the theme. */
  private readonly runFollow = new RunFollower(
    () => ({
      setRun: (steps, holds) => {
        this.workbench?.setRun(steps, holds);
      },
      applyTheme: () => {
        this.editor?.applyTheme();
      },
    }),
    () => this.macro,
  );
  private readonly triggerClient = new GraphTriggers((method, params) => bridge.value.call(method, params));
  private readonly nodePopup = new NodePopup(this);

  static styles = workbenchCss;

  /** The page's action palette adds through the same workbench history as a canvas edit. */
  addNode(type: string, title = '', params: Record<string, unknown> = {}): void {
    const into = this.addTarget ?? [...(this.workbench?.path ?? [])];
    this.workbench?.addNodeAt(type, into, null, title, params);
  }

  /** A card dropped on the canvas: the page names the list and the place it landed at. */
  addNodeAt(type: string, into: readonly GraphPathStep[], at: NodePlace, title = '',
    params: Record<string, unknown> = {}): void {
    this.workbench?.addNodeAt(type, into, at, title, params);
  }

  /** The graph a recording captured joins the list the "＋" add target names, as one undo step. */
  mergeNodes(recorded: GraphDocument): number | null {
    return this.workbench?.mergeNodes(recorded, this.addTarget ?? [...(this.workbench?.path ?? [])]) ?? null;
  }

  /** Brings a node into view; the page calls this from a problem, which names the node's subgraph. */
  revealNode(nodeId: string, path: readonly GraphPathStep[] = []): void {
    this.workbench?.focus(flowIdOf(path, nodeId));
  }

  /** Leaves the open child graph and returns to its parent. */
  back(): boolean {
    const done = this.workbench?.back() ?? false;
    if (done) {
      this.announce();
    }

    return done;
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
    this.session?.load(document);
    this.runFollow.stop();
    this.workbench?.dispose();
    this.workbench = null;
    this.editor = null;
    this.selectedId = null;
    this.addTarget = null;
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
    for (const type of ['param-list', 'list-open', 'breakpoint-toggle', 'node-open']) {
      this.addEventListener(type, this.onCanvasAsk);
    }
    this.addEventListener('keydown', this.onKeyDown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const type of ['param-list', 'list-open', 'breakpoint-toggle', 'node-open']) {
      this.removeEventListener(type, this.onCanvasAsk);
    }
    this.removeEventListener('keydown', this.onKeyDown);
    this.runFollow.stop();
    this.workbench?.dispose();
    this.workbench = null;
    this.editor = null;
  }

  render() {
    return html`
      <div class="main">
        ${this.viewPath.length > 0 ? html`
          <nav class="crumbs" aria-label=${t('Editor.SubflowPath')}>
            <button type="button" class="crumb-back" title=${t('Editor.BackToParent')} @click=${() => this.back()}>
              ←
            </button>
            ${this.viewPath.map((step) => html`<span class="crumb">${step.list}</span>`)}
          </nav>` : null}
        <div class="canvas"></div>
      </div>
      <wg-trigger-window .client=${this.triggerClient}
        @triggers-change=${(event: CustomEvent<GraphTriggersSnapshot>) => this.editor?.setTriggers(event.detail.entries)}
      ></wg-trigger-window>
      <wg-action-editor @popup-confirm=${this.onPopupConfirm}
        @popup-save=${(event: Event) => this.nodePopup.save(this.workbench, event)}></wg-action-editor>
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
    this.workbench = new GraphWorkbench(editor, this.session ?? initial, {
      changed: (document) => {
        this.dropStaleTarget();
        this.announce();
        this.dispatchEvent(new CustomEvent('graph-change', { detail: document }));
      },
      selected: (nodeId) => {
        this.selectedId = nodeId;
        this.dispatchEvent(new CustomEvent('node-selected', { detail: nodeId }));
        // A single click opens the parameter window; the canvas keeps its selection as before.
        if (nodeId && this.workbench && !isTriggerNodeId(nodeId)) {
          this.nodePopup.open(this.workbench, nodeId, this.macro,
            (type) => this.names?.nameOf(type) ?? type);
        }
      },
      path: (path) => {
        this.viewPath = [...path];
      },
    });
    this.announce();
    this.runFollow.start();
  }

  /** Arms or disarms the selected node's breakpoint in the run this page's macro is loaded into. */
  private onBreakpointToggle(): void {
    // The run knows a node by its own id, not by the place it is drawn at.
    const id = this.workbench?.locate(this.selectedId)?.node.id;
    if (id === undefined) {
      return;
    }

    void this.attempt(() => this.runFollow.breakpoint(id));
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
        this.nodePopup.open(this.workbench, detail.nodeId, this.macro,
          (type) => this.names?.nameOf(type) ?? type);
      }
      return;
    }

    if (event.type === 'param-list') {
      this.toggleAddTarget(detail.nodeId, detail.name);
      return;
    }

    if (event.type === 'list-open') {
      this.workbench.enterList(detail.nodeId, detail.name);
      this.dropStaleTarget();
      this.announce();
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
