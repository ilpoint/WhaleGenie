import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type EdgeChangeset,
  type NodeChange,
  type NodeChangeset,
  type OnSelectionChangeParams,
  type ReactFlowInstance,
  type Viewport,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { removeEdge, removeNode, updateParams } from './graph-commands.js';
import { flowCss } from './graph-flow-css.js';
import {
  ENTRY_ALONE,
  ENTRY_NODE_ID,
  edgeKind,
  entryPosition,
  fromFlow,
  toFlow,
  type ActionFlowEdge,
  type FlowNode,
} from './graph-flow-model.js';
import { ActionNode, EntryNode } from './graph-flow-node.js';
import type { GraphDocument } from './graph-model.js';
import type { WorkbenchCanvas } from './graph-workbench.js';
import { highlightKind, type NodeHighlight } from './run-highlight.js';
import type { RunNode } from '../../shared/bridge/generated/types.js';

const NODE_TYPES = { action: ActionNode, entry: EntryNode };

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

type SetNodes = (nodes: FlowNode[]) => void;
type SetEdges = (edges: ActionFlowEdge[]) => void;

/**
 * The canvas behind the workbench: a React Flow surface that draws the document and reports what
 * the author did to it. It is the only file that imports the flow library; the workbench above it
 * speaks the file model through the small `WorkbenchCanvas` interface.
 */
/**
 * What a press selects: a node's id, null for the empty canvas, or undefined when the press decides
 * nothing. A press on a port is the start of a connection, not a choice of node, and so is a press
 * outside the canvas, such as on the toolbar or the minimap. The entry marker is drawn, not
 * chosen: a press on it decides nothing either.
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

  const id = node?.getAttribute('data-id') ?? null;
  return id === ENTRY_NODE_ID ? undefined : id;
}

export class FlowCanvas implements WorkbenchCanvas {
  private readonly host: HTMLElement;
  private readonly style: HTMLStyleElement;
  private readonly root: Root;
  private document: GraphDocument | null = null;
  private nodes: FlowNode[] = [];
  private edges: ActionFlowEdge[] = [];
  private flow: ReactFlowInstance<FlowNode, ActionFlowEdge> | null = null;
  private setNodes: SetNodes | null = null;
  private setEdges: SetEdges | null = null;
  private nameOf: ((type: string) => string) | null = null;
  private highlights = new Map<string, NodeHighlight>();
  private rows = new Map<string, RunNode>();
  private holds = false;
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

  sync(document: GraphDocument): void {
    this.document = document;
    const flow = toFlow(document, this.nameOf ?? undefined, this.highlights);
    const selected = new Set(this.nodes.filter((node) => node.selected).map((node) => node.id));
    this.nodes = this.wire(flow.nodes).map((node) => (selected.has(node.id) ? { ...node, selected: true } : node));
    this.edges = flow.edges;
    this.push();
    if (document.nodes.length === 0) {
      this.frame();
    }
  }

  /**
   * Only the entry marker is on the canvas: show it at its own size on the left, half way down, so
   * the actions that follow it have the width of the canvas. The library's own fit would zoom a
   * lone marker up to its limit. The 160 leaves room for the marker to step in front of the first
   * action, which lands 180 to its right.
   */
  private frame(): void {
    const height = this.host.getBoundingClientRect().height;
    void this.flow?.setViewport({ x: 160, y: height / 2 - (ENTRY_ALONE.y + 16), zoom: 1 }, { duration: 0 });
  }

  setRunHighlights(highlights: Map<string, NodeHighlight>): void {
    this.highlights = highlights;
    this.nodes = this.nodes.map((node) => (node.type === 'entry' ? node : {
      ...node,
      data: { ...node.data, highlight: highlightKind(highlights.get(node.id)) ?? '' },
    }));
    this.push();
  }

  /** The run's rows decide which nodes can take a breakpoint and which have one. */
  setRunRows(rows: readonly RunNode[], holds: boolean): void {
    this.rows = new Map(rows.map((row) => [row.id, row]));
    this.holds = holds;
    this.nodes = this.nodes.map((node) => (node.type === 'entry' ? node : {
      ...node,
      data: {
        ...node.data,
        canBreak: holds && (this.rows.get(node.id)?.canBreak ?? false),
        armed: holds && (this.rows.get(node.id)?.breakpoint ?? false),
      },
    }));
    this.push();
  }

  focus(nodeId: string): void {
    const node = this.nodes.find((candidate) => candidate.id === nodeId);
    if (!node || !this.flow) {
      return;
    }

    this.nodes = this.nodes.map((candidate) => ({ ...candidate, selected: candidate.id === nodeId }));
    this.push();
    const width = node.measured?.width ?? 240;
    const height = node.measured?.height ?? 120;
    void this.flow.setCenter(node.position.x + width / 2, node.position.y + height / 2,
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
    if (this.document?.nodes.length === 0) {
      this.frame();
    }
  }

  detach(): void {
    this.flow = null;
    this.setNodes = null;
    this.setEdges = null;
  }

  nodesChanged(changes: readonly NodeChange<FlowNode>[], next: FlowNode[]): FlowNode[] {
    this.nodes = next;
    if (changes.some((change) => change.type === 'position') && this.document) {
      if (changes.some((change) => change.type === 'position' && change.id === this.document?.entry)) {
        this.nodes = this.follow(next);
      }

      this.emit(fromFlow(this.document, this.nodes, this.edges), false);
    }

    return this.nodes;
  }

  /** The entry marker keeps to the left of the node the graph starts at while that node is dragged. */
  private follow(nodes: FlowNode[]): FlowNode[] {
    const entry = nodes.find((node) => node.id === this.document?.entry);
    return nodes.map((node) => (node.type === 'entry' ? { ...node, position: entryPosition(entry?.position) } : node));
  }

  edgesChanged(next: ActionFlowEdge[]): void {
    this.edges = next;
  }

  connected(connection: Connection): void {
    const kind = edgeKind(connection.sourceHandle, connection.targetHandle);
    if (!this.document || kind.length === 0 || connection.source === ENTRY_NODE_ID) {
      return;
    }

    const id = this.freeId('e');
    const edge: ActionFlowEdge = {
      id,
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
      type: kind === 'exec' ? 'smoothstep' : 'default',
      className: kind === 'exec' ? 'flow-edge exec' : 'flow-edge data',
      data: { kind: kind === 'exec' ? 'exec' : 'data' },
    };
    this.emit(fromFlow(this.document, this.nodes, [...this.edges, edge]), true);
  }

  removed(nodeIds: readonly string[], edgeIds: readonly string[]): void {
    // The entry marker and its line are the canvas's own: nothing deletes them.
    const nodes = nodeIds.filter((id) => id !== ENTRY_NODE_ID);
    const edges = edgeIds.filter((id) => !id.startsWith(`${ENTRY_NODE_ID}>`));
    if (!this.document || (nodes.length === 0 && edges.length === 0)) {
      return;
    }

    let next = this.document;
    for (const id of nodes) {
      next = removeNode(next, id);
    }

    for (const id of edges) {
      next = removeEdge(next, id);
    }

    this.emit(next, true);
  }

  paramChanged(nodeId: string, name: string, value: unknown): void {
    if (!this.document) {
      return;
    }

    const node = this.document.nodes.find((candidate) => candidate.id === nodeId);
    if (JSON.stringify(node?.params[name] ?? null) === JSON.stringify(value ?? null)) {
      return;
    }

    this.emit(updateParams(this.document, nodeId, { [name]: value }), true);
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

  /** The document as the canvas holds it, with the viewport it is showing; the surface starts from this. */
  initial(): { nodes: FlowNode[]; edges: ActionFlowEdge[] } {
    const document = this.document ?? { entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 } };
    const flow = toFlow(document, this.nameOf ?? undefined, this.highlights);
    this.nodes = this.wire(flow.nodes);
    this.edges = flow.edges;
    return { nodes: this.nodes, edges: this.edges };
  }

  /** The answers a node's own controls call: they belong to the page, which hears them as events. */
  private wire(nodes: FlowNode[]): FlowNode[] {
    return nodes.map((node) => (node.type === 'entry' ? node : {
      ...node,
      data: {
        ...node.data,
        onParam: (id: string, name: string, value: unknown) => this.paramChanged(id, name, value),
        onValue: (id: string, name: string) => this.asked('param-value', id, name),
        onPick: (id: string, name: string) => this.asked('param-pick', id, name),
        onList: (id: string, list: string) => this.asked('param-list', id, list),
        onBreakpoint: (id: string) => this.asked('breakpoint-toggle', id, ''),
        canBreak: this.holds && (this.rows.get(node.id)?.canBreak ?? false),
        armed: this.holds && (this.rows.get(node.id)?.breakpoint ?? false),
      },
    }));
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

function FlowSurface({ canvas }: { canvas: FlowCanvas }) {
  return (
    <ReactFlowProvider>
      <FlowInner canvas={canvas} />
    </ReactFlowProvider>
  );
}

function FlowInner({ canvas }: { canvas: FlowCanvas }) {
  const start = useMemo(() => canvas.initial(), [canvas]);
  const [nodes, setNodes] = useState(start.nodes);
  const [edges, setEdges] = useState(start.edges);
  const flow = useReactFlow<FlowNode, ActionFlowEdge>();

  useEffect(() => {
    canvas.attach(flow, setNodes, setEdges);
    return () => {
      canvas.detach();
    };
  }, [canvas, flow]);

  const onNodesChange = useCallback((changes: NodeChangeset<FlowNode>) => {
    setNodes((current) => canvas.nodesChanged(changes.toArray(), changes.applyTo(current)));
  }, [canvas]);

  const onEdgesChange = useCallback((changes: EdgeChangeset<ActionFlowEdge>) => {
    setEdges((current) => {
      const next = changes.applyTo(current);
      canvas.edgesChanged(next);
      return next;
    });
  }, [canvas]);

  return (
    <ReactFlow<FlowNode, ActionFlowEdge>
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      fitView={start.nodes.some((node) => node.type === 'action')}
      deleteKeyCode={['Delete', 'Backspace']}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={(connection) => canvas.connected(connection)}
      onNodesDelete={(deleted) => canvas.removed(deleted.map((node) => node.id), [])}
      onEdgesDelete={(deleted) => canvas.removed([], deleted.map((edge) => edge.id))}
      onSelectionChange={(selection) => canvas.selected(selection.nodes)}
      onPointerDownCapture={(event) => canvas.pressed(event.nativeEvent.composedPath())}
      onNodeDragStart={() => canvas.gesture(true)}
      onNodeDragStop={() => canvas.gesture(false)}
      onMoveEnd={(_event, viewport) => canvas.moved(viewport)}
      isValidConnection={(connection) => edgeKind(connection.sourceHandle, connection.targetHandle).length > 0}>
      <Background />
      <Controls />
      <MiniMap pannable zoomable />
    </ReactFlow>
  );
}
