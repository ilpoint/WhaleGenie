import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import { addNode, chain, emptyGraph, listAt, removeNode, replaceList, tailOf } from './graph-commands.js';
import { CARD_WIDTH, cardSize, nodeBox } from './graph-card-size.js';
import { defaultMeta, defaultParams } from './graph-defaults.js';
import { flowIdOf, parseFlowId } from './graph-flow-ids.js';
import { applyNodeForm, type NodeFormPatch } from './graph-node-form.js';
import { isTriggerNodeId } from './graph-triggers.js';
import { editNodeParams } from './node-params.js';
import { WorkflowEditorSession } from './workflow-editor-session.js';
import { highlightFromSteps, type NodeHighlight } from './run-highlight.js';
import type { GraphDocument, GraphNode, GraphPathStep } from './graph-model.js';
import type { RunNode } from '../../shared/bridge/generated/types.js';

/** The room a new card keeps from its neighbours: pins on facing edges must never cover each other. */
const CARD_GAP = 72;
const CARD_COLUMNS = 3;

/**
 * Where a new card goes: the first grid place, left to right and then down, that no card reaches
 * into. Every card keeps a gap from its neighbours, so the pins on facing edges never cover one
 * another and a tall card never sits on the row below it.
 */
export function freeSpot(document: GraphDocument, type: string): { x: number; y: number } {
  const { width, height } = cardSize(type);
  const reach = CARD_GAP / 2;
  const pitch = Math.max(height, ...document.nodes.map((node) => nodeBox(node).height)) + CARD_GAP;
  const taken = (x: number, y: number) => document.nodes.some((node) => {
    const other = nodeBox(node);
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

/** A place on the canvas, in the coordinates of the list the node joins. */
export interface NodePlace {
  x: number;
  y: number;
}

/** The id a node added to this list gets: the first `n<k>` nothing in the list holds. */
function freeNodeId(list: GraphDocument): string {
  let index = list.nodes.length + 1;
  while (list.nodes.some((node) => node.id === `n${index}`)) {
    index++;
  }

  return `n${index}`;
}

/** Whether the action declares a child list of this name. */
function declaresList(type: string, list: string): boolean {
  return ACTION_SEMANTICS[type]?.parameters
    .some((parameter) => parameter.shape === 'Steps' && parameter.name === list) ?? false;
}

/** A canvas id read back, or null when it is not one `flowIdOf` wrote. */
function readFlowId(flowId: string): { path: GraphPathStep[]; nodeId: string } | null {
  try {
    return parseFlowId(flowId);
  } catch {
    // A '%' that is not an escape cannot be read back.
    return null;
  }
}

/** Where a node of the macro lives: the path to its subgraph, that subgraph and the node itself. */
export interface LocatedNode {
  path: GraphPathStep[];
  list: GraphDocument;
  node: GraphNode;
}

/**
 * The node a canvas id stands for in this macro, or null when it stands for none: an id nothing
 * was drawn with, a drawn trigger entry, a path an edit took away.
 */
function locateNode(document: GraphDocument, flowId: string | null): LocatedNode | null {
  if (flowId === null || isTriggerNodeId(flowId)) {
    return null;
  }

  const read = readFlowId(flowId);
  if (read === null) {
    return null;
  }

  const list = listAt(document, read.path);
  const node = list?.nodes.find((candidate) => candidate.id === read.nodeId);
  return list && node ? { path: read.path, list, node } : null;
}

/**
 * The list a new node goes into. A list the file does not hold yet is started when its container
 * declares it; a path that is no longer there — a container an edit took away — falls back to the
 * top level, and a list the container neither holds nor declares is refused.
 */
function listFor(document: GraphDocument, into: readonly GraphPathStep[]):
  { path: readonly GraphPathStep[]; list: GraphDocument } | null {
  const last = into[into.length - 1];
  const parent = listAt(document, into.slice(0, -1));
  const container = last ? parent?.nodes.find((node) => node.id === last.nodeId) : undefined;
  if (!last || !container) {
    return { path: [], list: document };
  }

  const held = Object.hasOwn(container.lists, last.list) ? container.lists[last.list] : undefined;
  if (held) {
    return { path: into, list: held };
  }

  return declaresList(container.type, last.list) ? { path: into, list: emptyGraph() } : null;
}

/**
 * The canvas surface the workbench drives. `GraphEditor` is the production adapter; a test hands
 * in a recording stub instead. Keeping this seam means the document logic never imports the canvas.
 */
export interface WorkbenchCanvas {
  sync(document: GraphDocument): void;
  /** Tells the canvas which subgraph to draw; the workbench owns the level. */
  setViewPath?(path: readonly GraphPathStep[]): void;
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
  path?: (path: readonly GraphPathStep[]) => void;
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
 * graph and the selected node. It owns no DOM, so the page and its tests are the same object seen
 * through a different canvas.
 *
 * The canvas draws the whole macro at once, a container's child steps inside the container's own
 * card, so the controller keeps no level of its own. Every node id that crosses the seam is a
 * canvas id (`flowIdOf`), and every edit is written straight into the macro.
 */
export class GraphWorkbench {
  private readonly session: WorkflowEditorSession;
  private readonly canvas: WorkbenchCanvas;
  private readonly hooks: GraphWorkbenchHooks;
  private clipboard: { node: GraphNode; path: GraphPathStep[] } | null = null;
  private viewPath: GraphPathStep[] = [];
  private suppress = false;
  private gesture = false;
  private stepped = false;

  constructor(canvas: WorkbenchCanvas, initial: GraphDocument | WorkflowEditorSession,
    hooks: GraphWorkbenchHooks = {}) {
    this.canvas = canvas;
    this.session = initial instanceof WorkflowEditorSession ? initial : new WorkflowEditorSession(initial);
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
    this.reload(this.session.document);
    this.hooks.path?.(this.viewPath);
  }

  /** The subgraph the canvas is showing: empty for the macro itself. */
  get path(): readonly GraphPathStep[] {
    return this.viewPath;
  }

  /** The whole macro, as the canvas draws it. */
  get document(): GraphDocument {
    return this.session.document;
  }

  get canUndo(): boolean {
    return this.session.canUndo;
  }

  get canRedo(): boolean {
    return this.session.canRedo;
  }

  /** The canvas id of the node picked for the page, or null while none is. */
  get selected(): string | null {
    return this.session.selected;
  }

  get problems() {
    return this.session.problems;
  }

  /** The node a canvas id stands for, or null for an id that names none in this macro. */
  locate(flowId: string | null): LocatedNode | null {
    return locateNode(this.session.document, flowId);
  }

  /**
   * Adds one action node at a free spot of the subgraph `into` leads to and returns its canvas id;
   * the first node becomes the entry of the list it joins. Null when the container declares no such
   * list.
   */
  addNode(type: string, title = '', into: readonly GraphPathStep[] = this.viewPath): string | null {
    return this.addNodeAt(type, into, null, title);
  }

  /**
   * Adds one action node to the subgraph `into` leads to and returns its canvas id; the first node
   * becomes the entry of the list it joins. Without a place the node takes a free spot of the list;
   * with one it is put exactly there, in the list's own coordinates. The node starts with the
   * defaults the catalogue gives its action, under the parameters the caller passes, and follows
   * the step the list's execution ends at — the node and its edge are one undo step. Null when the
   * container declares no such list.
   */
  addNodeAt(type: string, into: readonly GraphPathStep[], at: NodePlace | null = null, title = '',
    params: Record<string, unknown> = {}): string | null {
    const document = this.session.document;
    const target = listFor(document, into);
    if (target === null) {
      return null;
    }

    const id = freeNodeId(target.list);
    const spot = at ?? freeSpot(target.list, type);
    const tail = tailOf(target.list);
    let list = addNode(target.list, {
      id,
      type,
      title,
      x: spot.x,
      y: spot.y,
      params: { ...defaultParams(type), ...params },
      meta: defaultMeta(type),
      pins: [],
      lists: {},
    });
    if (tail.length > 0) {
      list = chain(list, tail, id);
    }

    this.push(replaceList(document, target.path, list));
    return flowIdOf(target.path, id);
  }

  /**
   * Merges the graph a recording made into the subgraph `into` leads to, as one undo step, and
   * returns how many nodes were merged. Every node gets an id nothing else in the list holds and a
   * free spot of that list; the recording's own execution edges are kept between the new ids, and
   * the node it starts at follows the step the list already ended at. Null when the container
   * declares no such list.
   */
  mergeNodes(recorded: GraphDocument, into: readonly GraphPathStep[] = this.viewPath): number | null {
    const document = this.session.document;
    const target = listFor(document, into);
    if (target === null) {
      return null;
    }

    let list = target.list;
    const tail = tailOf(list);
    const ids = new Map<string, string>();
    for (const node of recorded.nodes) {
      const id = freeNodeId(list);
      const spot = freeSpot(list, node.type);
      ids.set(node.id, id);
      list = addNode(list, { ...structuredClone(node), id, x: spot.x, y: spot.y });
    }

    for (const edge of recorded.edges) {
      const from = ids.get(edge.from.node);
      const to = ids.get(edge.to.node);
      if (edge.kind === 'exec' && from !== undefined && to !== undefined) {
        list = chain(list, from, to);
      }
    }

    const first = ids.get(recorded.entry);
    if (tail.length > 0 && first !== undefined) {
      list = chain(list, tail, first);
    }

    if (list !== target.list) {
      this.push(replaceList(document, target.path, list));
    }

    return recorded.nodes.length;
  }

  /** Picks a node by its canvas id; the page follows through `hooks.selected`. */
  select(flowId: string | null): void {
    this.session.select(flowId);
    this.hooks.selected?.(flowId);
  }

  /** Opens one child list as its own canvas and returns whether the list exists. */
  enterList(flowId: string, list: string): boolean {
    const found = this.locate(flowId);
    const next = found ? [...found.path, { nodeId: found.node.id, list }] : null;
    if (!next || !listAt(this.session.document, next)) {
      return false;
    }

    this.viewPath = next;
    this.select(null);
    this.reload(this.session.document);
    this.hooks.path?.(this.viewPath);
    return true;
  }

  /** Leaves the open child graph and draws its parent again. */
  back(): boolean {
    if (this.viewPath.length === 0) {
      return false;
    }

    this.viewPath = this.viewPath.slice(0, -1);
    this.select(null);
    this.reload(this.session.document);
    this.hooks.path?.(this.viewPath);
    return true;
  }

  /** Selects a node and brings it into view; a problem list points at one this way. */
  focus(flowId: string): void {
    const parsed = parseFlowId(flowId);
    if (parsed && (parsed.path.length !== this.viewPath.length
      || parsed.path.some((step, index) => step.nodeId !== this.viewPath[index]?.nodeId
        || step.list !== this.viewPath[index]?.list))) {
      this.viewPath = [...parsed.path];
      this.reload(this.session.document);
      this.hooks.path?.(this.viewPath);
    }

    this.select(flowId);
    this.canvas.focus(flowId);
  }

  /** Applies edited parameter values; a value fed by a data edge is refused rather than shadowed. */
  applyParams(flowId: string, values: Record<string, unknown>): void {
    const found = this.locate(flowId);
    if (found) {
      this.push(replaceList(this.session.document, found.path, editNodeParams(found.list, found.node.id, values)));
    }
  }

  /**
   * Writes a confirmed node form back: the node's params, meta and lists are replaced and the data
   * edges into its parameters follow the form's feeds, as one undo step. A node the macro does not
   * hold — a new step the form made, for one — leaves the document alone.
   */
  applyFormResult(flowId: string, result: NodeFormPatch): boolean {
    const found = this.locate(flowId);
    if (!found) {
      return false;
    }

    this.push(replaceList(this.session.document, found.path, applyNodeForm(found.list, found.node.id, result)));
    return true;
  }

  /** Whether a copied node is waiting to be pasted. */
  get canPaste(): boolean {
    return this.clipboard !== null;
  }

  /** Removes the selected node; when it was the entry, the step after it takes its place. */
  removeSelected(): boolean {
    const found = this.locate(this.session.selected);
    if (!found) {
      return false;
    }

    this.push(replaceList(this.session.document, found.path, removeNode(found.list, found.node.id)));
    this.select(null);
    return true;
  }

  /** Puts a copy of the selected node on the clipboard; its values, child lists and place come along. */
  copySelected(): boolean {
    const found = this.locate(this.session.selected);
    if (!found) {
      return false;
    }

    this.clipboard = { node: structuredClone(found.node), path: found.path };
    return true;
  }

  cutSelected(): boolean {
    return this.copySelected() && this.removeSelected();
  }

  /**
   * Adds the copied node beside where it was copied from, as one step that can be undone. The list
   * it came from is the one it joins; when that list is gone it lands at the top level.
   */
  paste(): boolean {
    const copied = this.clipboard;
    if (!copied) {
      return false;
    }

    const document = this.session.document;
    const kept = listAt(document, copied.path);
    const path = kept ? copied.path : [];
    const node = structuredClone(copied.node);
    node.id = freeNodeId(kept ?? document);
    node.x += 40;
    node.y += 40;
    this.push(replaceList(document, path, addNode(kept ?? document, node)));
    this.select(flowIdOf(path, node.id));
    return true;
  }

  duplicateSelected(): boolean {
    return this.copySelected() && this.paste();
  }

  undo(): boolean {
    const previous = this.session.undo();
    if (previous === null) {
      return false;
    }

    this.reload(previous);
    this.hooks.changed?.(previous);
    return true;
  }

  redo(): boolean {
    const next = this.session.redo();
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
    this.reload(this.session.document);
  }

  dispose(): void {
    this.canvas.dispose();
  }

  /** An edit that did not come from the canvas: it is pushed as one step. */
  private push(next: GraphDocument): void {
    this.session.push(next);
    this.reload(next);
    this.hooks.changed?.(next);
  }

  /** An edit the canvas made: it is the whole macro now. */
  private accept(document: GraphDocument): void {
    if (this.suppress) {
      return;
    }

    // A drag reports a change for every step it takes; the whole gesture is one undo step.
    if (this.gesture && this.stepped) {
      this.session.replace(document);
    } else {
      this.session.push(document);
      this.stepped = this.gesture;
    }

    this.hooks.changed?.(document);
  }

  private reload(document: GraphDocument): void {
    this.suppress = true;
    try {
      this.canvas.setViewPath?.(this.viewPath);
      this.canvas.sync(document);
    } finally {
      this.suppress = false;
    }
  }
}
