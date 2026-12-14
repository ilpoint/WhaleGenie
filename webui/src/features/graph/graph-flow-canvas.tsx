/* eslint-disable max-lines -- the canvas adapter keeps React Flow wiring in one file. */
import type {
  Connection,
  NodeChange,
  OnSelectionChangeParams,
  ReactFlowInstance,
  Viewport,
} from '@xyflow/react';
import { createRoot, type Root } from 'react-dom/client';
import { listAt, removeEdge, removeNode, replaceList, updateParams } from './graph-commands.js';
import { flowCss } from './graph-flow-css.js';
import { flowIdOf, parseFlowId } from './graph-flow-ids.js';
import { dropTarget, readDragged } from './graph-drop.js';
import { linkableParameters, resultKeyOf } from './graph-pins.js';
import {
  connectionKind,
  fromFlow,
  toFlow,
  type ActionFlowEdge,
  type ActionFlowNode,
  type ConnectionEnds,
  type FlowNode,
} from './graph-flow-model.js';
import { FlowSurface, type SetEdges, type SetNodes } from './graph-flow-surface.js';
import { isTriggerNodeId } from './graph-triggers.js';
import type { GraphDocument, GraphPathStep } from './graph-model.js';
import type { WorkbenchCanvas } from './graph-workbench.js';
import { highlightKind, type NodeHighlight } from './run-highlight.js';
import type { GraphTriggerSnapshot, RunNode } from '../../shared/bridge/generated/types.js';

/**
 * Puts the flow library's own stylesheet into the shadow tree the canvas is drawn in. A document
 * stylesheet does not reach into a shadow root, and React replaces whatever the host held, so the
 * rules are copied once from the sheet the import installed.
 */
function adoptLibraryStyles(host: HTMLElement): void {
  const root = host.getRootNode();
  if (!(root instanceof ShadowRoot) || root.querySelector('style[data-flow-library]')) {
    return;
  }

  for (const sheet of document.styleSheets) {
    try {
      const text = [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
      if (text.includes('.react-flow__viewport')) {
        const style = document.createElement('style');
        style.dataset['flowLibrary'] = 'true';
        style.textContent = text;
        root.append(style);
        return;
      }
    } catch {
      // A sheet from another origin cannot be read; the next one may be the one wanted.
    }
  }
}

/**
 * The canvas behind the workbench: a React Flow surface that draws the document and reports what
 * the author did to it. It is the only file that imports the flow library; the workbench above it
 * speaks the file model through the small `WorkbenchCanvas` interface. Every id that crosses the
 * seam is a canvas id: the steps that lead to a subgraph, then the file's own id.
 */
/**
 * What a press selects: a node's id, null for the empty canvas, or undefined when the press decides
 * nothing. A press on a port is the start of a connection, not a choice of node, and so is a press
 * outside the canvas, such as on the toolbar or the minimap.
 */
export function pressedNode(path: readonly EventTarget[]): string | null | undefined {
  const has = (el: EventTarget, className: string): el is HTMLElement =>
    el instanceof HTMLElement && el.classList.contains(className);
  if (path.some((el) => has(el, 'react-flow__handle'))) {
    return undefined;
  }

  const node = path.find((el) => has(el, 'react-flow__node'));
  if (!node && !path.some((el) => has(el, 'react-flow__pane'))) {
    return undefined;
  }

  return node?.getAttribute('data-id') ?? null;
}

/** The file id a canvas id ends with, or the id itself when it is not one. */
function bareId(flowId: string): string {
  return parseFlowId(flowId)?.nodeId ?? flowId;
}

/** What a wire's end tells the canvas: where it started and whether it landed on a port. */
export interface WireEnd {
  isValid: boolean | null;
  fromNode: { id: string } | null;
  fromHandle: { id?: string | null } | null;
  toHandle: { id?: string | null } | null;
}

/** The parameters a wire let go over a card may be joined to, and where to offer them. */
export interface WireChoice {
  x: number;
  y: number;
  source: string;
  sourceHandle: string;
  target: string;
  parameters: string[];
}

/** Where a node is on the canvas: its own place plus the places of the cards it is drawn in. */
function absoluteOf(nodes: readonly FlowNode[], node: FlowNode): { x: number; y: number } {
  const byId = new Map(nodes.map((candidate) => [candidate.id, candidate]));
  let x = node.position.x;
  let y = node.position.y;
  let parentId = node.parentId;
  while (parentId !== undefined) {
    const parent = byId.get(parentId);
    if (!parent) {
      break;
    }

    x += parent.position.x;
    y += parent.position.y;
    parentId = parent.parentId;
  }

  return { x, y };
}

/** The document with one edit applied to the subgraph the canvas id lives in. */
function editAt(document: GraphDocument, flowId: string,
  edit: (graph: GraphDocument, id: string) => GraphDocument): GraphDocument {
  const parsed = parseFlowId(flowId);
  const graph = parsed ? listAt(document, parsed.path) : null;
  return parsed && graph ? replaceList(document, parsed.path, edit(graph, parsed.nodeId)) : document;
}

export class FlowCanvas implements WorkbenchCanvas {
  private readonly host: HTMLElement;
  private readonly style: HTMLStyleElement;
  private readonly root: Root;
  private document: GraphDocument | null = null;
  private viewPath: readonly GraphPathStep[] = [];
  private nodes: FlowNode[] = [];
  private edges: ActionFlowEdge[] = [];
  private flow: ReactFlowInstance<FlowNode, ActionFlowEdge> | null = null;
  private setNodes: SetNodes | null = null;
  private setEdges: SetEdges | null = null;
  private nameOf: ((type: string) => string) | null = null;
  private highlights = new Map<string, NodeHighlight>();
  private rows = new Map<string, RunNode>();
  private triggers: readonly GraphTriggerSnapshot[] = [];
  private holds = false;
  private addTargetId: string | null = null;
  private addTargetList = '';
  private viewport: Viewport | null = null;
  private changeHandler: ((document: GraphDocument) => void) | null = null;
  private selectHandler: ((nodeId: string | null) => void) | null = null;
  private gestureHandler: ((active: boolean) => void) | null = null;

  constructor(host: HTMLElement) {
    this.host = host;
    adoptLibraryStyles(host);
    const scope = host.getRootNode();
    this.style = document.createElement('style');
    this.style.textContent = flowCss;
    (scope instanceof ShadowRoot ? scope : document.head).append(this.style);
    this.root = createRoot(host);
    this.root.render(<FlowSurface canvas={this} />);
  }

  onChange(handler: ((document: GraphDocument) => void) | null): void {
    this.changeHandler = handler;
  }

  onSelect(handler: ((nodeId: string | null) => void) | null): void {
    this.selectHandler = handler;
  }

  onGesture(handler: ((active: boolean) => void) | null): void {
    this.gestureHandler = handler;
  }

  setDisplayName(nameOf: ((type: string) => string) | null): void {
    this.nameOf = nameOf;
    if (this.document) {
      this.sync(this.document);
    }
  }

  /** The project's trigger entries for the open macro: they are drawn in front of the start. */
  setTriggers(triggers: readonly GraphTriggerSnapshot[]): void {
    this.triggers = triggers;
    if (this.document) {
      this.sync(this.document);
    }
  }

  /** The container, and the child list of it, that new actions go into; null for the macro itself. */
  setAddTarget(flowId: string | null, list = ''): void {
    this.addTargetId = flowId;
    this.addTargetList = flowId === null ? '' : list;
    this.nodes = this.wire(this.nodes);
    this.push();
  }

  /** The subgraph this canvas is showing; empty draws the macro's own graph. */
  setViewPath(path: readonly GraphPathStep[]): void {
    this.viewPath = path;
    if (this.document) {
      this.sync(this.document);
    }
  }

  sync(document: GraphDocument): void {
    this.document = document;
    const flow = toFlow(document, this.nameOf ?? undefined, this.highlights, this.triggers,
      this.viewPath);
    const selected = new Set(this.nodes.filter((node) => node.selected).map((node) => node.id));
    this.nodes = this.wire(flow.nodes).map((node) => (selected.has(node.id) ? { ...node, selected: true } : node));
    this.edges = flow.edges;
    this.push();
  }

  /** The run's outline is the file's own: a node is looked up by its file id, wherever it is drawn. */
  setRunHighlights(highlights: Map<string, NodeHighlight>): void {
    this.highlights = highlights;
    this.nodes = this.nodes.map((node) => (node.type === 'action' ? {
      ...node,
      data: { ...node.data, highlight: highlightKind(highlights.get(bareId(node.id))) ?? '' },
    } : node));
    this.push();
  }

  /** The run's rows decide which nodes can take a breakpoint and which have one. */
  setRunRows(rows: readonly RunNode[], holds: boolean): void {
    this.rows = new Map(rows.map((row) => [row.id, row]));
    this.holds = holds;
    this.nodes = this.nodes.map((node) => (node.type === 'action' ? {
      ...node,
      data: {
        ...node.data,
        canBreak: holds && (this.rows.get(bareId(node.id))?.canBreak ?? false),
        armed: holds && (this.rows.get(bareId(node.id))?.breakpoint ?? false),
      },
    } : node));
    this.push();
  }

  focus(nodeId: string): void {
    const node = this.nodes.find((candidate) => candidate.id === nodeId);
    if (!node || !this.flow) {
      return;
    }

    this.nodes = this.nodes.map((candidate) => ({ ...candidate, selected: candidate.id === nodeId }));
    this.push();
    const at = absoluteOf(this.nodes, node);
    const width = node.width ?? node.measured?.width ?? 240;
    const height = node.height ?? node.measured?.height ?? 120;
    void this.flow.setCenter(at.x + width / 2, at.y + height / 2,
      { zoom: this.flow.getZoom(), duration: 300 });
  }

  /** A theme change needs nothing here: every colour is a Fluent token the page already swapped. */
  applyTheme(): void {
    // Intentionally empty.
  }

  dispose(): void {
    this.root.unmount();
    this.style.remove();
  }

  // What the surface hands back, once it has mounted.

  attach(flow: ReactFlowInstance<FlowNode, ActionFlowEdge>, setNodes: SetNodes, setEdges: SetEdges): void {
    this.flow = flow;
    this.setNodes = setNodes;
    this.setEdges = setEdges;
    this.push();
  }

  detach(): void {
    this.flow = null;
    this.setNodes = null;
    this.setEdges = null;
  }

  nodesChanged(changes: readonly NodeChange<FlowNode>[], next: FlowNode[]): void {
    this.nodes = next;
    if (changes.some((change) => change.type === 'position') && this.document) {
      this.emit(fromFlow(this.document, next, this.edges, this.viewPath), false);
    }
  }

  edgesChanged(next: ActionFlowEdge[]): void {
    this.edges = next;
  }

  /** Whether the library may draw a connection here: the handles fit and both nodes live in one subgraph. */
  valid(connection: ConnectionEnds): boolean {
    return connectionKind(this.nodes, connection).length > 0;
  }

  connected(connection: Connection): void {
    const kind = connectionKind(this.nodes, connection);
    const source = this.nodes.find((node) => node.id === connection.source);
    if (!this.document || kind.length === 0 || source?.type !== 'action') {
      return;
    }

    const edge: ActionFlowEdge = {
      id: flowIdOf(source.data.path, this.freeId('e')),
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
      type: kind === 'data' ? 'default' : 'smoothstep',
      className: kind === 'exec' ? 'flow-edge exec'
        : kind === 'error' ? 'flow-edge error' : 'flow-edge data',
      data: { kind: kind === 'exec' ? 'exec' : kind === 'error' ? 'error' : 'data' },
    };
    this.emit(fromFlow(this.document, this.nodes, [...this.edges, edge], this.viewPath), true);
  }

  /**
   * A wire was let go. The library joins it when it ends on a port; when it ends on a card, the
   * parameters of that card the result fits are offered, and one of them is joined. One
   * parameter that fits is joined at once; none is left for the canvas to refuse.
   *
   * The library names the node it ended on only when a port is under the pointer, so `path`, the
   * elements under the pointer, is what says which card it is.
   */
  wireDropped(end: WireEnd, path: readonly EventTarget[], x: number, y: number): WireChoice | null {
    const sourceHandle = end.fromHandle?.id ?? '';
    const source = this.nodes.find((node) => node.id === end.fromNode?.id);
    const target = this.nodes.find((node) => node.id === pressedNode(path));
    if (end.isValid || end.toHandle || resultKeyOf(sourceHandle).length === 0
      || source?.type !== 'action' || target?.type !== 'action') {
      return null;
    }

    const parameters = this.linkableTo(source, sourceHandle, target);
    if (parameters.length === 0) {
      return null;
    }

    const choice = { source: source.id, sourceHandle, target: target.id, x, y, parameters };
    if (parameters.length === 1) {
      this.joined(choice, parameters[0]!);
      return null;
    }

    return choice;
  }

  /** The parameters of the target this result may be joined to, the ones its own subgraph holds. */
  private linkableTo(source: ActionFlowNode, sourceHandle: string, target: ActionFlowNode): string[] {
    return linkableParameters(source.data.node.type, resultKeyOf(sourceHandle), target.data.node, target.data.edges)
      .map((parameter) => parameter.name)
      .filter((name) => connectionKind(this.nodes, {
        source: source.id, sourceHandle, target: target.id, targetHandle: `param:${name}`,
      }).length > 0);
  }

  /** The parameter a wire let go over a card was joined to. */
  joined(choice: WireChoice, parameter: string): void {
    this.connected({
      source: choice.source,
      sourceHandle: choice.sourceHandle,
      target: choice.target,
      targetHandle: `param:${parameter}`,
    });
  }

  removed(nodeIds: readonly string[], edgeIds: readonly string[]): void {
    // A trigger entry is the project's, not the file's: nothing on the canvas deletes one.
    const nodes = nodeIds.filter((id) => !isTriggerNodeId(id));
    const edges = edgeIds.filter((id) => !id.startsWith('trigger:'));
    if (!this.document || (nodes.length === 0 && edges.length === 0)) {
      return;
    }

    // A container goes with its lists; a step the library reports after its container is already
    // gone finds nothing to remove.
    let next = this.document;
    for (const id of nodes) {
      next = editAt(next, id, removeNode);
    }

    for (const id of edges) {
      next = editAt(next, id, removeEdge);
    }

    this.emit(next, true);
  }

  paramChanged(flowId: string, name: string, value: unknown): void {
    const parsed = parseFlowId(flowId);
    const graph = this.document && parsed ? listAt(this.document, parsed.path) : null;
    const node = graph?.nodes.find((candidate) => candidate.id === parsed?.nodeId);
    if (!this.document || !parsed || !graph || !node) {
      return;
    }

    if (JSON.stringify(node.params[name] ?? null) === JSON.stringify(value ?? null)) {
      return;
    }

    this.emit(replaceList(this.document, parsed.path, updateParams(graph, parsed.nodeId, { [name]: value })), true);
  }

  selected(nodes: OnSelectionChangeParams<FlowNode, ActionFlowEdge>['nodes']): void {
    this.selectHandler?.(nodes[0]?.id ?? null);
  }

  /**
   * A press decides the selection, before the library's own drag handling looks at it: a click
   * that never moves has to select as well as a drag does.
   */
  pressed(path: readonly EventTarget[]): void {
    const id = pressedNode(path);
    if (id === undefined || (this.nodes.find((candidate) => candidate.selected)?.id ?? null) === id) {
      return;
    }

    this.nodes = this.nodes.map((candidate) => ({ ...candidate, selected: candidate.id === id }));
    this.push();
  }

  gesture(active: boolean): void {
    this.gestureHandler?.(active);
  }

  moved(viewport: Viewport): void {
    this.viewport = viewport;
  }

  /** A node asked the page for something it owns: the value window, a picker, a child list, a breakpoint. */
  asked(type: string, nodeId: string, name: string): void {
    this.host.dispatchEvent(new CustomEvent(type, { detail: { nodeId, name }, bubbles: true, composed: true }));
  }

  /** A node was double-clicked: the page opens what stands for it, an entry's details or a node's. */
  opened(nodeId: string): void {
    this.asked('node-open', nodeId, '');
  }

  /**
   * A card of the library was dropped on the canvas. The pointer is read in the canvas's own
   * coordinates and the list it lands in is resolved here, where the drawn places are known; the
   * page then adds the node there.
   */
  dropped(data: DataTransfer | null, clientX: number, clientY: number): void {
    const card = readDragged(data);
    const point = this.flow?.screenToFlowPosition({ x: clientX, y: clientY });
    if (!card || !point || !this.document) {
      return;
    }

    const base = listAt(this.document, this.viewPath) ?? this.document;
    const at = dropTarget(base, card.type, point, (path, nodeId) => {
      const node = this.nodes.find((candidate) => candidate.id === flowIdOf([...this.viewPath, ...path], nodeId));
      return node ? absoluteOf(this.nodes, node) : null;
    });
    this.host.dispatchEvent(new CustomEvent('action-drop', {
      detail: { ...card, path: [...this.viewPath, ...at.path], place: at.place },
      bubbles: true,
      composed: true,
    }));
  }

  /** The document as the canvas holds it, with the viewport it is showing; the surface starts from this. */
  initial(): { nodes: FlowNode[]; edges: ActionFlowEdge[] } {
    const document = this.document ?? { entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 } };
    const flow = toFlow(document, this.nameOf ?? undefined, this.highlights, this.triggers,
      this.viewPath);
    this.nodes = this.wire(flow.nodes);
    this.edges = flow.edges;
    return { nodes: this.nodes, edges: this.edges };
  }

  /** The answers a node's own controls call: they belong to the page, which hears them as events. */
  private wire(nodes: FlowNode[]): FlowNode[] {
    return nodes.map((node) => (node.type === 'action' ? {
      ...node,
      data: {
        ...node.data,
        onParam: (id: string, name: string, value: unknown) => this.paramChanged(id, name, value),
        onValue: (id: string, name: string) => this.asked('param-value', id, name),
        onPick: (id: string, name: string) => this.asked('param-pick', id, name),
        onList: (id: string, list: string) => this.asked('param-list', id, list),
        onOpenList: (id: string, list: string) => this.asked('list-open', id, list),
        onBreakpoint: (id: string) => this.asked('breakpoint-toggle', id, ''),
        addTarget: node.id === this.addTargetId ? this.addTargetList : '',
        canBreak: this.holds && (this.rows.get(bareId(node.id))?.canBreak ?? false),
        armed: this.holds && (this.rows.get(bareId(node.id))?.breakpoint ?? false),
      },
    } : node));
  }

  private emit(next: GraphDocument, resync: boolean): void {
    const written = this.viewport
      ? { ...next, viewport: { tx: this.viewport.x, ty: this.viewport.y, zoom: this.viewport.zoom } }
      : next;
    this.document = written;
    this.changeHandler?.(written);
    if (resync) {
      this.sync(written);
    }
  }

  private push(): void {
    this.setNodes?.(this.nodes);
    this.setEdges?.(this.edges);
  }

  private freeId(prefix: string): string {
    const taken = new Set([...this.nodes.map((node) => node.id), ...this.edges.map((edge) => edge.id)]);
    let index = taken.size + 1;
    while (taken.has(prefix + index)) {
      index++;
    }

    return prefix + index;
  }
}
