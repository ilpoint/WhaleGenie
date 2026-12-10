import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { GraphEditor } from './graph-editor.js';
import { addNode } from './graph-commands.js';
import { GraphUndoStack } from './graph-undo.js';
import { editNodeParams, parameterFields, type ParamField } from './node-params.js';
import type { ActionNames } from './graph-actions.js';
import { validateGraph, type GraphProblem } from './graph-validation.js';
import { highlightFromSteps, type NodeHighlight } from './run-highlight.js';
import { GraphValueController } from './graph-value.js';
import type { GraphDocument } from './graph-model.js';
import type { EditorValueSnapshot } from '../../shared/bridge/protocol.js';
import type { RunNode, RunState } from '../../shared/bridge/generated/types.js';
import '../../shared/value-editor/value-editor.js';
import './node-params-panel.js';

/**
 * The canvas surface the workbench drives. `GraphEditor` is the production adapter; a test hands
 * in a recording stub instead. Keeping this seam means the document logic never imports the canvas.
 */
export interface WorkbenchCanvas {
  sync(document: GraphDocument): void;
  onChange(handler: ((document: GraphDocument) => void) | null): void;
  onSelect(handler: ((nodeId: string | null) => void) | null): void;
  onGesture(handler: ((active: boolean) => void) | null): void;
  focus(nodeId: string): void;
  setRunHighlights(highlights: Map<string, NodeHighlight>): void;
  dispose(): void;
}

export interface GraphWorkbenchHooks {
  changed?: (document: GraphDocument) => void;
  selected?: (nodeId: string | null) => void;
}

/** The rows of one run, as one string: a different list means the run may be holding another macro. */
function rowKey(steps: readonly RunNode[]): string {
  return steps.map((step) => step.id).join('|');
}

/**
 * Whether the run session holds this macro's node, and what its breakpoint says. The run loads a
 * macro by name, so a row that merely shares an id with this node belongs to somebody else's macro
 * and must not be armed from here.
 */
export function breakpointState(steps: readonly RunNode[], loaded: string, macro: string,
  nodeId: string | null): { armed: boolean; canBreak: boolean; holds: boolean } {
  const row = nodeId === null ? undefined : steps.find((step) => step.id === nodeId);
  const holds = macro.trim().length > 0
    && loaded.trim().toLowerCase() === macro.trim().toLowerCase();
  return { armed: holds && (row?.breakpoint ?? false), canBreak: holds && (row?.canBreak ?? false), holds };
}

/**
 * The graph page behind the canvas: one document history, the validation problems of the current
 * graph and the parameter fields of the selected node. It owns no DOM, so the page and its tests are
 * the same object seen through a different canvas.
 */
export class GraphWorkbench {
  private readonly history: GraphUndoStack;
  private readonly canvas: WorkbenchCanvas;
  private readonly hooks: GraphWorkbenchHooks;
  private selectedId: string | null = null;
  private suppress = false;
  private gesture = false;
  private stepped = false;

  constructor(canvas: WorkbenchCanvas, initial: GraphDocument, hooks: GraphWorkbenchHooks = {}) {
    this.canvas = canvas;
    this.history = new GraphUndoStack(initial);
    this.hooks = hooks;
    this.canvas.onChange((document) => this.accept(document));
    this.canvas.onSelect((nodeId) => {
      this.select(nodeId);
    });
    this.canvas.onGesture((active) => {
      this.gesture = active;
      if (!active) {
        this.stepped = false;
      }
    });
    this.reload(initial);
  }

  get document(): GraphDocument {
    return this.history.document;
  }

  get canUndo(): boolean {
    return this.history.canUndo;
  }

  get canRedo(): boolean {
    return this.history.canRedo;
  }

  get selected(): string | null {
    return this.selectedId;
  }

  get problems(): GraphProblem[] {
    return validateGraph(this.history.document);
  }

  /** The field rows of the selected node, or nothing while no node is picked. */
  get params(): ParamField[] {
    return this.selectedId === null ? [] : parameterFields(this.history.document, this.selectedId);
  }

  /** Adds one action node at a free spot; the first node becomes the graph entry. */
  addNode(type: string, title = ''): void {
    const document = this.history.document;
    let index = document.nodes.length + 1;
    while (document.nodes.some((node) => node.id === `n${index}`)) {
      index++;
    }

    const next = addNode(document, {
      id: `n${index}`,
      type,
      title,
      x: 80 + (document.nodes.length % 4) * 220,
      y: 80 + Math.floor(document.nodes.length / 4) * 120,
      params: {},
      meta: {},
      lists: {},
    });
    this.history.push(next);
    this.reload(next);
    this.hooks.changed?.(next);
  }

  /** Picks a node for the parameter panel and reports its fields back. */
  select(nodeId: string | null): ParamField[] {
    this.selectedId = nodeId;
    this.hooks.selected?.(nodeId);
    return this.params;
  }

  /** Selects a node and brings it into view; a problem list points at one this way. */
  focus(nodeId: string): void {
    this.select(nodeId);
    this.canvas.focus(nodeId);
  }

  /** Applies edited parameter values; a value fed by a data edge is refused rather than shadowed. */
  applyParams(nodeId: string, values: Record<string, unknown>): void {
    const next = editNodeParams(this.history.document, nodeId, values);
    this.history.push(next);
    this.reload(next);
    this.hooks.changed?.(next);
  }

  undo(): boolean {
    const previous = this.history.undo();
    if (previous === null) {
      return false;
    }

    this.reload(previous);
    this.hooks.changed?.(previous);
    return true;
  }

  redo(): boolean {
    const next = this.history.redo();
    if (next === null) {
      return false;
    }

    this.reload(next);
    this.hooks.changed?.(next);
    return true;
  }

  /** Outlines the running node and any armed breakpoints from the run panel's rows. */
  setRun(steps: readonly RunNode[]): void {
    this.canvas.setRunHighlights(highlightFromSteps(steps));
  }

  /** Puts the canvas back in line with the current document, e.g. after the names it shows changed. */
  refresh(): void {
    this.reload(this.history.document);
  }

  dispose(): void {
    this.canvas.dispose();
  }

  private accept(document: GraphDocument): void {
    if (this.suppress) {
      return;
    }

    // A drag reports a change for every step it takes; the whole gesture is one undo step.
    if (this.gesture && this.stepped) {
      this.history.replace(document);
    } else {
      this.history.push(document);
      this.stepped = this.gesture;
    }

    this.hooks.changed?.(document);
  }

  private reload(document: GraphDocument): void {
    this.suppress = true;
    try {
      this.canvas.sync(document);
    } finally {
      this.suppress = false;
    }
  }
}

/**
 * The graph editing page element. It builds a `GraphEditor` on the canvas host and hands the
 * document to the controller above; a host that wants the graph listens for `graph-change` and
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
  private value: EditorValueSnapshot | null = null;

  @state()
  private steps: RunNode[] = [];

  @state()
  private runLoaded = '';

  private workbench: GraphWorkbench | null = null;
  private editor: GraphEditor | null = null;
  private values: GraphValueController | null = null;
  private selectedId: string | null = null;
  private stepKey = '';
  private stopRun: (() => void) | null = null;
  private stopChanged: (() => void) | null = null;
  private stopTheme: (() => void) | null = null;

  static styles = css`
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      height: 100%;
      min-height: 0;
    }
    .canvas {
      width: 100%;
      height: 100%;
      min-width: 0;
    }
    .params {
      width: 280px;
      height: 100%;
      overflow: auto;
      border-left: 1px solid var(--colorNeutralStroke2);
    }
  `;

  /** The page's action palette adds through the same workbench history as a canvas edit. */
  addNode(type: string, title = ''): void {
    this.workbench?.addNode(type, title);
  }

  /** Brings a node into view and opens its parameters; the page calls this from a problem. */
  revealNode(nodeId: string): void {
    this.workbench?.focus(nodeId);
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

  protected firstUpdated(): void {
    void this.mount();
  }

  protected updated(changed: PropertyValues): void {
    // The names the titles show arrived or the language changed: redraw what the canvas shows.
    if (changed.has('names') && this.workbench) {
      this.workbench.refresh();
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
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
      <div class="canvas"></div>
      ${this.fields.length > 0 ? html`
        <aside class="params">
          <wg-node-params .fields=${this.fields} .label=${this.selectedLabel}
            .armed=${breakpoint.armed} .canBreak=${breakpoint.canBreak} .needsRun=${!breakpoint.holds}
            @param-change=${this.onParamChange} @param-value=${this.onParamValue}
            @breakpoint-toggle=${this.onBreakpointToggle}
            @close=${this.onClose}></wg-node-params>
        </aside>
      ` : nothing}
      <wg-value-editor .snapshot=${this.value}
        .onCommand=${(action: string, params?: Record<string, unknown>) =>
          void this.attempt(() => this.values?.command(action, params ?? {}) ?? Promise.resolve())}
        .onConfirm=${() => void this.attempt(() => this.values?.confirm() ?? Promise.resolve())}
        .onCancel=${() => void this.attempt(() => this.values?.cancel() ?? Promise.resolve())}></wg-value-editor>
    `;
  }

  private async mount(): Promise<void> {
    const host = this.renderRoot.querySelector<HTMLElement>('.canvas');
    const initial = this.initial;
    if (!host || !initial) {
      return;
    }

    const editor = new GraphEditor(host);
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
      this.workbench?.setRun(this.steps);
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
    this.workbench?.setRun(steps);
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
      this.workbench?.setRun(this.steps);
    });
  }

  /** Tells the page what the history can do now, so its undo and redo buttons stay honest. */
  private announce(): void {
    this.dispatchEvent(new CustomEvent('history-change', {
      detail: { canUndo: this.canUndo, canRedo: this.canRedo },
    }));
  }

  private get selectedLabel(): string {
    const node = this.workbench?.document.nodes.find((candidate) => candidate.id === this.selectedId);
    if (!node) {
      return '';
    }

    if (node.title.length > 0) {
      return node.title;
    }

    return this.names?.nameOf(node.type) ?? node.type;
  }

  private refreshFields(): void {
    this.fields = this.workbench?.params ?? [];
  }

  private onParamChange(event: CustomEvent<{ name: string; value: unknown }>): void {
    if (this.selectedId === null) {
      return;
    }

    this.workbench?.applyParams(this.selectedId, { [event.detail.name]: event.detail.value });
  }

  /** The panel asked for the value window on one field of the selected node. */
  private onParamValue(event: CustomEvent<{ name: string }>): void {
    const node = this.workbench?.document.nodes.find((candidate) => candidate.id === this.selectedId);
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

  /** One window command; the host's refusal becomes a notice the page shows. */
  private async attempt(work: () => Promise<void>): Promise<void> {
    try {
      await work();
      this.dispatchEvent(new CustomEvent('graph-notice', { detail: null }));
    } catch (error) {
      this.dispatchEvent(new CustomEvent('graph-notice', { detail: error }));
    }
  }

  private onClose(): void {
    this.workbench?.select(null);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-workbench': WgGraphWorkbench;
  }
}
