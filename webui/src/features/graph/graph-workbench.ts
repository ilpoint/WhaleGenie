import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import { addNode, emptyGraph, listAt, removeNode, replaceList } from './graph-commands.js';
import { applyNodeForm, type NodeFormPatch } from './graph-node-form.js';
import { GraphUndoStack } from './graph-undo.js';
import { editNodeParams, parameterFields, type ParamField } from './node-params.js';
import { validateGraph, type GraphProblem } from './graph-validation.js';
import { highlightFromSteps, type NodeHighlight } from './run-highlight.js';
import type { GraphDocument, GraphNode, GraphPathStep } from './graph-model.js';
import type { RunNode } from '../../shared/bridge/generated/types.js';

/** What a card measures on the canvas: a fixed width, a title row and one row per value or list it shows. */
const CARD_WIDTH = 222;
const CARD_CHROME = 55;
const CARD_ROW = 28;
/** The room a new card keeps from its neighbours: pins on facing edges must never cover each other. */
const CARD_GAP = 72;
const CARD_COLUMNS = 3;

/** The size the card of an action type draws; the rows it shows decide its height. */
export function cardSize(type: string): { width: number; height: number } {
  const action = ACTION_SEMANTICS[type];
  const rows = action
    ? action.parameters.filter((parameter) => parameter.shape !== 'Rows').length + action.returns.length
    : 2;
  return { width: CARD_WIDTH, height: CARD_CHROME + CARD_ROW * rows };
}

/**
 * Where a new card goes: the first grid place, left to right and then down, that no card reaches
 * into. Every card keeps a gap from its neighbours, so the pins on facing edges never cover one
 * another and a tall card never sits on the row below it.
 */
export function freeSpot(document: GraphDocument, type: string): { x: number; y: number } {
  const { width, height } = cardSize(type);
  const reach = CARD_GAP / 2;
  const pitch = Math.max(height, ...document.nodes.map((node) => cardSize(node.type).height)) + CARD_GAP;
  const taken = (x: number, y: number) => document.nodes.some((node) => {
    const other = cardSize(node.type);
    return x < node.x + other.width + reach && node.x < x + width + reach
      && y < node.y + other.height + reach && node.y < y + height + reach;
  });
  for (let row = 0; row < 100; row++) {
    for (let column = 0; column < CARD_COLUMNS; column++) {
      const x = 240 + column * (CARD_WIDTH + CARD_GAP);
      const y = 80 + row * pitch;
      if (!taken(x, y)) {
        return { x, y };
      }
    }
  }
  return { x: 240, y: 80 };
}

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
  /** The run's rows and whether it holds this macro; a canvas that draws breakpoint switches needs them. */
  setRunRows?(rows: readonly RunNode[], holds: boolean): void;
  dispose(): void;
}

export interface GraphWorkbenchHooks {
  changed?: (document: GraphDocument) => void;
  selected?: (nodeId: string | null) => void;
}

/** The rows of one run, as one string: a different list means the run may be holding another macro. */
export function rowKey(steps: readonly RunNode[]): string {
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
 *
 * A container's child list is opened on the same canvas: `path` says how deep the canvas is, the
 * history still holds the whole macro, and every edit is merged back into it before it is pushed.
 */
export class GraphWorkbench {
  private readonly history: GraphUndoStack;
  private readonly canvas: WorkbenchCanvas;
  private readonly hooks: GraphWorkbenchHooks;
  private selectedId: string | null = null;
  private clipboard: GraphNode | null = null;
  private path: GraphPathStep[] = [];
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

  /** The whole macro, whatever the canvas is showing. */
  get document(): GraphDocument {
    return this.history.document;
  }

  /** The graph the canvas is showing: the macro, or the subgraph the path leads to. */
  get shown(): GraphDocument {
    return listAt(this.history.document, this.path) ?? this.history.document;
  }

  /** How deep the canvas is; empty at the top level. */
  get trail(): readonly GraphPathStep[] {
    return this.path;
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
    return this.selectedId === null ? [] : parameterFields(this.shown, this.selectedId);
  }

  /** Adds one action node at a free spot; the first node becomes the entry of the graph it joins. */
  addNode(type: string, title = ''): void {
    const document = this.shown;
    let index = document.nodes.length + 1;
    while (document.nodes.some((node) => node.id === `n${index}`)) {
      index++;
    }

    const spot = freeSpot(document, type);
    this.commit(addNode(document, {
      id: `n${index}`,
      type,
      title,
      x: spot.x,
      y: spot.y,
      params: {},
      meta: {},
      lists: {},
    }));
  }

  /** Picks a node for the parameter panel and reports its fields back. */
  select(nodeId: string | null): ParamField[] {
    this.selectedId = nodeId;
    this.hooks.selected?.(nodeId);
    return this.params;
  }

  /**
   * Opens a node's child list on the canvas. A list the action declares but the node does not have
   * yet starts empty; that first step is an edit, so it can be undone like any other.
   */
  enter(nodeId: string, list: string): boolean {
    const node = this.shown.nodes.find((candidate) => candidate.id === nodeId);
    const declared = ACTION_SEMANTICS[node?.type ?? '']?.parameters
      .some((parameter) => parameter.shape === 'Steps' && parameter.name === list) ?? false;
    if (!node || !declared) {
      return false;
    }

    const step: GraphPathStep = { nodeId, list };
    if (!Object.hasOwn(node.lists, list)) {
      this.push(replaceList(this.history.document, [...this.path, step], emptyGraph()));
    }

    this.path = [...this.path, step];
    this.select(null);
    this.reload(this.history.document);
    return true;
  }

  /** Goes back up to a level of the path; 0 is the macro itself. */
  goTo(depth: number): void {
    this.path = this.path.slice(0, Math.max(0, depth));
    this.select(null);
    this.reload(this.history.document);
  }

  /** Selects a node and brings it into view; a problem list points at one this way. */
  focus(nodeId: string, path: readonly GraphPathStep[] = []): void {
    this.path = [...path];
    this.reload(this.history.document);
    this.select(nodeId);
    this.canvas.focus(nodeId);
  }

  /** Applies edited parameter values; a value fed by a data edge is refused rather than shadowed. */
  applyParams(nodeId: string, values: Record<string, unknown>): void {
    this.commit(editNodeParams(this.shown, nodeId, values));
  }

  /**
   * Writes a confirmed node form back: the node's params, meta and lists are replaced and the data
   * edges into its parameters follow the form's feeds, as one undo step. A node the shown graph
   * does not hold — a new step the form made, for one — leaves the document alone.
   */
  applyFormResult(nodeId: string, result: NodeFormPatch): boolean {
    const shown = this.shown;
    if (!shown.nodes.some((node) => node.id === nodeId)) {
      return false;
    }

    this.commit(applyNodeForm(shown, nodeId, result));
    return true;
  }

  /** Whether a copied node is waiting to be pasted. */
  get canPaste(): boolean {
    return this.clipboard !== null;
  }

  /** Removes the selected node; when it was the entry, the step after it takes its place. */
  removeSelected(): boolean {
    const id = this.selectedId;
    if (id === null || !this.shown.nodes.some((node) => node.id === id)) {
      return false;
    }

    this.commit(removeNode(this.shown, id));
    this.select(null);
    return true;
  }

  /** Puts a copy of the selected node on the clipboard; its values and child lists come along. */
  copySelected(): boolean {
    const node = this.shown.nodes.find((candidate) => candidate.id === this.selectedId);
    if (!node) {
      return false;
    }

    this.clipboard = structuredClone(node);
    return true;
  }

  cutSelected(): boolean {
    return this.copySelected() && this.removeSelected();
  }

  /** Adds the copied node beside where it was copied from, as one step that can be undone. */
  paste(): boolean {
    const copied = this.clipboard;
    if (!copied) {
      return false;
    }

    const document = this.shown;
    let index = document.nodes.length + 1;
    while (document.nodes.some((node) => node.id === `n${index}`)) {
      index++;
    }

    const node = structuredClone(copied);
    node.id = `n${index}`;
    node.x += 40;
    node.y += 40;
    this.commit(addNode(document, node));
    this.select(node.id);
    return true;
  }

  duplicateSelected(): boolean {
    return this.copySelected() && this.paste();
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
  setRun(steps: readonly RunNode[], holds = false): void {
    this.canvas.setRunHighlights(highlightFromSteps(steps));
    this.canvas.setRunRows?.(steps, holds);
  }

  /** Puts the canvas back in line with the current document, e.g. after the names it shows changed. */
  refresh(): void {
    this.reload(this.history.document);
  }

  dispose(): void {
    this.canvas.dispose();
  }

  /** An edit that did not come from the canvas: it is merged into the macro and pushed as one step. */
  private commit(shown: GraphDocument): void {
    this.push(replaceList(this.history.document, this.path, shown));
  }

  private push(next: GraphDocument): void {
    this.history.push(next);
    this.reload(next);
    this.hooks.changed?.(next);
  }

  private accept(document: GraphDocument): void {
    if (this.suppress) {
      return;
    }

    const next = replaceList(this.history.document, this.path, document);
    // A drag reports a change for every step it takes; the whole gesture is one undo step.
    if (this.gesture && this.stepped) {
      this.history.replace(next);
    } else {
      this.history.push(next);
      this.stepped = this.gesture;
    }

    this.hooks.changed?.(next);
  }

  private reload(document: GraphDocument): void {
    // An undo can take away the node a level was opened from: the canvas falls back to the
    // deepest level that is still there rather than showing nothing.
    while (this.path.length > 0 && listAt(document, this.path) === null) {
      this.path = this.path.slice(0, -1);
    }

    this.suppress = true;
    try {
      this.canvas.sync(this.shown);
    } finally {
      this.suppress = false;
    }
  }
}
