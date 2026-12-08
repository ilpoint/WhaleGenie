import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { addNode } from './graph-commands.js';
import { GraphUndoStack } from './graph-undo.js';
import { editNodeParams, parameterFields, type ParamField } from './node-params.js';
import { validateGraph, type GraphProblem } from './graph-validation.js';
import { highlightFromSteps, type NodeHighlight } from './run-highlight.js';
import type { GraphDocument } from './graph-model.js';
import type { RunNode } from '../../shared/bridge/generated/types.js';

/**
 * The canvas surface the workbench drives. `GraphEditor` is the production adapter; a test hands
 * in a recording stub instead. Keeping this seam means the document logic never imports the canvas.
 */
export interface WorkbenchCanvas {
  load(document: GraphDocument): void;
  onChange(handler: ((document: GraphDocument) => void) | null): void;
  setRunHighlights(highlights: Map<string, NodeHighlight>): void;
  dispose(): void;
}

export interface GraphWorkbenchHooks {
  changed?: (document: GraphDocument) => void;
  selected?: (nodeId: string | null) => void;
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

  constructor(canvas: WorkbenchCanvas, initial: GraphDocument, hooks: GraphWorkbenchHooks = {}) {
    this.canvas = canvas;
    this.history = new GraphUndoStack(initial);
    this.hooks = hooks;
    this.canvas.onChange((document) => this.accept(document));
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
  addNode(type: string, title = type): void {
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

  dispose(): void {
    this.canvas.dispose();
  }

  private accept(document: GraphDocument): void {
    if (this.suppress) {
      return;
    }

    this.history.push(document);
    this.hooks.changed?.(document);
  }

  private reload(document: GraphDocument): void {
    this.suppress = true;
    try {
      this.canvas.load(document);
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

  private workbench: GraphWorkbench | null = null;

  static styles = css`
    :host {
      display: block;
      height: 100%;
      min-height: 0;
    }
    .canvas {
      width: 100%;
      height: 100%;
    }
  `;

  /** The page's action palette adds through the same workbench history as a canvas edit. */
  addNode(type: string, title = type): void {
    this.workbench?.addNode(type, title);
  }

  protected firstUpdated(): void {
    void this.mount();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.workbench?.dispose();
    this.workbench = null;
  }

  render() {
    return html`<div class="canvas"></div>`;
  }

  private async mount(): Promise<void> {
    const host = this.renderRoot.querySelector<HTMLElement>('.canvas');
    const initial = this.initial;
    if (!host || !initial) {
      return;
    }

    const { GraphEditor } = await import('./graph-editor.js');
    this.workbench = new GraphWorkbench(new GraphEditor(host), initial, {
      changed: (document) => {
        this.dispatchEvent(new CustomEvent('graph-change', { detail: document }));
      },
      selected: (nodeId) => {
        this.dispatchEvent(new CustomEvent('node-selected', { detail: nodeId }));
      },
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-workbench': WgGraphWorkbench;
  }
}
