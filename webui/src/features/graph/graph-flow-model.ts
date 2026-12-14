import type { Edge, Node } from '@xyflow/react';
import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import { flatBox, listNames, nodeBox } from './graph-card-size.js';
import { listAt, replaceList } from './graph-commands.js';
import { flowIdOf, parseFlowId } from './graph-flow-ids.js';
import { areaExtent, childOffset, childPosition, clampToArea } from './graph-flow-nest.js';
import { isTriggerNodeId, triggerNodeId, triggerPosition } from './graph-triggers.js';
import type { GraphDocument, GraphEdge, GraphNode, GraphPathStep } from './graph-model.js';
import { isRegionRow, pinnedNames } from './graph-pins.js';
import { highlightKind, type NodeHighlight } from './run-highlight.js';
import type { GraphTriggerSnapshot } from '../../shared/bridge/generated/types.js';

/**
 * The file model and the flow library's shapes, in both directions. A handle id is the file's own
 * port name, so an edge needs no translation table: exec-in / exec-out for execution, param:<name>
 * for an input and result:<key> for an output. Every id on the canvas names its place in the
 * macro: the steps that lead to the subgraph it lives in, then its own id.
 */
export const EXEC_IN = 'exec-in';
export const EXEC_OUT = 'exec-out';
export const ERROR_OUT = 'error-out';

/** A child list or a row declaration is not a value: nothing arrives on a connector for it. */
const STRUCTURED = new Set(['Steps', 'Rows']);

/** What a flow node carries: the file node, the title to show, the run outline and the page's answers. */
export interface ActionNodeData extends Record<string, unknown> {
  node: GraphNode;
  title: string;
  highlight: string;
  /** The steps that lead to the subgraph the node lives in; empty for a node of the macro itself. */
  path: readonly GraphPathStep[];
  /** The edges of the subgraph the node lives in. */
  edges: readonly GraphEdge[];
  /** The child list new actions go into when this container is the page's add target, else ''. */
  addTarget: string;
  onParam: (flowId: string, name: string, value: unknown) => void;
  onValue: (flowId: string, name: string) => void;
  onPick: (flowId: string, name: string) => void;
  onList: (flowId: string, list: string) => void;
  onOpenList?: (flowId: string, list: string) => void;
  onBreakpoint: (flowId: string) => void;
  /** True when this canvas draws one subgraph only, rather than nesting children in the card. */
  flat?: boolean;
  canBreak: boolean;
  armed: boolean;
  /** Whether the graph starts at this node. */
  start: boolean;
}

export type ActionFlowNode = Node<ActionNodeData, 'action'>;

/** What a drawn trigger node carries: the project's entry it stands for. */
export interface TriggerNodeData extends Record<string, unknown> {
  trigger: GraphTriggerSnapshot;
}

export type TriggerFlowNode = Node<TriggerNodeData, 'trigger'>;

/** Anything the canvas draws: an action the file holds, or a trigger entry in front of the start. */
export type FlowNode = ActionFlowNode | TriggerFlowNode;

export interface ActionEdgeData extends Record<string, unknown> {
  kind: 'exec' | 'data' | 'error';
}

export type ActionFlowEdge = Edge<ActionEdgeData>;

/** The input ports an edge of the file already reads, whatever the catalogue says. */
function edgeInputs(node: GraphNode, edges: readonly GraphEdge[]): string[] {
  return edges
    .filter((edge) => edge.to.node === node.id && edge.to.port.startsWith('param:'))
    .map((edge) => edge.to.port.slice('param:'.length));
}

/**
 * Which of a node's inputs carry a pin: the ones the action gives by default, the ones the node
 * turned on, and the ones a data edge already feeds. Every other parameter stays a row that shows
 * its name and its value; a wire let go over the card offers those the result fits.
 */
export function pinnedPorts(node: GraphNode, edges: readonly GraphEdge[]): Set<string> {
  return pinnedNames(node, edges);
}

/**
 * Which inputs a node shows as rows. The action catalogue decides: every parameter it declares is
 * a row on the card, with or without a pin, except the structured ones — a child list, a row table
 * — and the region table, which is drawn like a value. An edge already in the file keeps its port
 * even when the catalogue does not name it, so a file the validator refuses still opens with its
 * shape intact.
 */
export function summaryPorts(node: GraphNode): string[] {
  return [...(ACTION_SEMANTICS[node.type]?.summary ?? [])];
}

/** The card model the canvas draws: a node's identity, summary fields and result handles. */
export interface NodeView {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly summary: readonly string[];
  readonly outputs: readonly string[];
}

export function nodeView(node: GraphNode, edges: readonly GraphEdge[]): NodeView {
  return {
    id: node.id,
    type: node.type,
    title: node.title,
    summary: summaryPorts(node),
    outputs: outputPorts(node, edges),
  };
}

export function inputPorts(node: GraphNode, edges: readonly GraphEdge[]): string[] {
  const action = ACTION_SEMANTICS[node.type];
  const ports = new Set<string>(action
    ? action.parameters
      .filter((parameter) => !STRUCTURED.has(parameter.shape) || isRegionRow(parameter))
      .map((parameter) => parameter.name)
    : Object.keys(node.params));
  for (const name of edgeInputs(node, edges)) {
    ports.add(name);
  }

  return [...ports];
}

/** Which outputs a node shows: the results the catalogue declares, plus any an edge already reads. */
export function outputPorts(node: GraphNode, edges: readonly GraphEdge[]): string[] {
  const action = ACTION_SEMANTICS[node.type];
  const ports = new Set<string>(action ? action.outputs : []);
  for (const edge of edges) {
    if (edge.from.node === node.id && edge.from.port.startsWith('result:')) {
      ports.add(edge.from.port.slice('result:'.length));
    }
  }

  return [...ports];
}

/** The child lists an action declares, in catalogue order. */
export function childLists(node: GraphNode): string[] {
  return (ACTION_SEMANTICS[node.type]?.parameters ?? [])
    .filter((parameter) => parameter.shape === 'Steps')
    .map((parameter) => parameter.name);
}

/** The child list of a container a drawn node belongs to, and the container as the canvas ids it. */
interface Nesting {
  node: GraphNode;
  list: string;
  flowId: string;
}

/** What one pass over the macro collects, and what it needs to draw a node. */
interface Drawing {
  nodes: FlowNode[];
  edges: ActionFlowEdge[];
  nameOf: ((type: string) => string) | undefined;
  highlights: Map<string, NodeHighlight> | undefined;
  start: string;
}

/** The key a subgraph's nodes and edges are filed under: its path with nothing after it. */
function subgraphKey(path: readonly GraphPathStep[]): string {
  return flowIdOf(path, '');
}

/**
 * Every node of one subgraph, each container followed by the nodes of its child lists, then the
 * subgraph's own edges. A child is drawn over the area its list has inside the container's card
 * and cannot be dragged out of it; a container is drawn at the size its areas need.
 */
// eslint-disable-next-line complexity -- one branch for the flat view, one for the nested legacy view.
function drawGraph(graph: GraphDocument, path: readonly GraphPathStep[], inside: Nesting | null, out: Drawing,
  expand = true): void {
  for (const node of graph.nodes) {
    const lists = listNames(node);
    const box = expand ? nodeBox(node) : flatBox(node);
    const flowId = flowIdOf(path, node.id);
    const drawn: ActionFlowNode = {
      id: flowId,
      type: 'action',
      position: inside ? childPosition(inside.node, inside.list, node) : { x: node.x, y: node.y },
      ...(inside ? { parentId: inside.flowId, extent: areaExtent(inside.node, inside.list) } : {}),
      ...(lists.length > 0 ? { width: box.width, height: box.height, style: { width: box.width, height: box.height } } : {}),
      data: {
        node,
        title: node.title.length > 0 ? node.title : (out.nameOf?.(node.type) ?? node.type),
        highlight: highlightKind(out.highlights?.get(node.id)) ?? '',
        path,
        edges: graph.edges,
        addTarget: '',
        onParam: () => undefined,
        onValue: () => undefined,
        onPick: () => undefined,
        onList: () => undefined,
        onOpenList: () => undefined,
        onBreakpoint: () => undefined,
        flat: !expand,
        canBreak: false,
        armed: false,
        start: path.length === 0 && node.id === out.start,
      },
    };
    out.nodes.push(drawn);
    if (expand) {
      for (const name of lists) {
        const child = node.lists[name];
        if (child) {
          drawGraph(child, [...path, { nodeId: node.id, list: name }], { node, list: name, flowId }, out);
        }
      }
    }
  }

  drawEdges(graph, path, out);
}

/** The edges of one subgraph, between the canvas ids of the nodes they join. */
function drawEdges(graph: GraphDocument, path: readonly GraphPathStep[], out: Drawing): void {
  for (const edge of graph.edges) {
    out.edges.push({
      id: flowIdOf(path, edge.id),
      source: flowIdOf(path, edge.from.node),
      target: flowIdOf(path, edge.to.node),
      sourceHandle: edge.from.port,
      targetHandle: edge.to.port,
      type: edge.kind === 'data' ? 'default' : 'smoothstep',
      className: edge.kind === 'exec' ? 'flow-edge exec'
        : edge.kind === 'error' ? 'flow-edge error' : 'flow-edge data',
      data: { kind: edge.kind },
    });
  }
}

/**
 * The flow shapes a document is drawn with, and the project's trigger entries in front of the node
 * it starts at. A trigger node and the line it draws are the canvas's picture of an entry, not
 * nodes of the file.
 */
export function toFlow(document: GraphDocument, nameOf?: (type: string) => string,
  highlights?: Map<string, NodeHighlight>,
  triggers: readonly GraphTriggerSnapshot[] = [],
  viewPath?: readonly GraphPathStep[]): { nodes: FlowNode[]; edges: ActionFlowEdge[] } {
  const graph = viewPath === undefined ? document : listAt(document, viewPath) ?? document;
  const out: Drawing = { nodes: [], edges: [], nameOf, highlights, start: graph.entry };
  drawGraph(graph, viewPath ?? [], null, out, viewPath === undefined);

  const start = graph.nodes.find((node) => node.id === graph.entry);
  triggers.forEach((trigger, index) => {
    const id = triggerNodeId(trigger.id);
    out.nodes.push({
      id,
      type: 'trigger',
      position: triggerPosition(index, start),
      // The library only keeps the pane's own double-click (zoom) away from a node it can drag;
      // saying so here lets the double-click that opens an entry reach the node.
      className: 'nopan',
      draggable: false,
      deletable: false,
      connectable: false,
      data: { trigger },
    });
    if (start) {
      out.edges.push({
        id: `${id}>${start.id}`,
        source: id,
        target: flowIdOf(viewPath ?? [], start.id),
        sourceHandle: EXEC_OUT,
        targetHandle: EXEC_IN,
        type: 'smoothstep',
        className: 'flow-edge exec trigger',
        selectable: false,
        deletable: false,
        data: { kind: 'exec' },
      });
    }
  });

  return { nodes: out.nodes, edges: out.edges };
}

/** What the flow holds, filed by the subgraph it belongs to. */
interface Rebuilding {
  drawn: Map<string, ActionFlowNode>;
  nodes: Map<string, ActionFlowNode[]>;
  edges: Map<string, ActionFlowEdge[]>;
}

/** Adds an item to a list of a map, without copying the list again for each item. */
function file<T>(map: Map<string, T[]>, key: string, item: T): void {
  const list = map.get(key);
  if (list) {
    list.push(item);
  } else {
    map.set(key, [item]);
  }
}

/** The file id a canvas id ends with, or the id itself when it is not one. */
function bareId(flowId: string): string {
  return parseFlowId(flowId)?.nodeId ?? flowId;
}

/** The edge of the file a drawn edge stands for: bare ids, the file's own ports, the id it had. */
function fileEdge(flow: ActionFlowEdge): GraphEdge {
  return {
    id: bareId(flow.id),
    kind: flow.data?.kind
      ?? (flow.sourceHandle === ERROR_OUT ? 'error' : flow.sourceHandle === EXEC_OUT && flow.targetHandle === EXEC_IN ? 'exec' : 'data'),
    from: { node: bareId(flow.source), port: flow.sourceHandle ?? EXEC_OUT },
    to: { node: bareId(flow.target), port: flow.targetHandle ?? EXEC_IN },
  };
}

/** Whether both ends of a drawn edge are nodes this subgraph kept. */
function keeps(flow: ActionFlowEdge, kept: ReadonlySet<string>): boolean {
  return kept.has(bareId(flow.source)) && kept.has(bareId(flow.target));
}

/**
 * The node a subgraph starts at. It is the one it had, or, when the flow no longer has that node,
 * the step that ran after it; failing that, one nothing leads into. This is the rule `removeNode`
 * follows.
 */
function entryOf(content: GraphDocument, nodes: readonly GraphNode[], edges: readonly GraphEdge[]): string {
  if (content.entry.length === 0 || nodes.some((node) => node.id === content.entry)) {
    return content.entry;
  }

  const followed = content.edges.find((edge) => edge.kind === 'exec' && edge.from.node === content.entry)?.to.node;
  const led = new Set(edges.filter((edge) => edge.kind === 'exec').map((edge) => edge.to.node));
  const next = nodes.find((node) => node.id === followed) ?? nodes.find((node) => !led.has(node.id)) ?? nodes[0];
  return next?.id ?? '';
}

/**
 * Where a drawn node sits in the file. A child is placed against the area of the list as the
 * container is drawn, so a list that grows while a node is dragged does not move its neighbours;
 * the child is kept inside that area.
 */
function place(flow: ActionFlowNode, container: ActionFlowNode | undefined, step: GraphPathStep | undefined,
  file: GraphNode): { x: number; y: number } {
  if (!container || !step) {
    return { x: Math.round(flow.position.x), y: Math.round(flow.position.y) };
  }

  const card = container.data.node;
  const inside = childOffset(card, step.list, clampToArea(card, step.list, file, flow.position));
  return { x: Math.round(inside.x), y: Math.round(inside.y) };
}

/**
 * One subgraph of the document, rebuilt from the nodes and edges the flow draws in it. A list is
 * rebuilt from the children the flow has for it, so a node the flow no longer has is gone with
 * its lists; a node whose container is gone is never reached.
 */
function rebuild(content: GraphDocument, path: readonly GraphPathStep[], all: Rebuilding): GraphDocument {
  const key = subgraphKey(path);
  const before = new Map(content.nodes.map((node) => [node.id, node]));
  const step = path[path.length - 1];
  const container = step ? all.drawn.get(flowIdOf(path.slice(0, -1), step.nodeId)) : undefined;
  const nodes: GraphNode[] = [];
  for (const flow of all.nodes.get(key) ?? []) {
    const id = bareId(flow.id);
    const file = before.get(id) ?? flow.data.node;
    const lists: Record<string, GraphDocument> = {};
    for (const name of Object.keys(file.lists)) {
      const list = file.lists[name];
      if (list) {
        lists[name] = rebuild(list, [...path, { nodeId: id, list: name }], all);
      }
    }

    nodes.push({ ...file, ...place(flow, container, step, file), lists });
  }

  const kept = new Set(nodes.map((node) => node.id));
  const edges = (all.edges.get(key) ?? []).filter((flow) => keeps(flow, kept)).map(fileEdge);
  return { ...content, entry: entryOf(content, nodes, edges), nodes, edges };
}

/**
 * The document the flow shapes stand for, all of it: every subgraph's nodes and edges, read from
 * the nodes and edges the canvas draws. Everything the canvas does not draw stays as the document
 * had it, so a drag or a new edge changes only what it touches. The trigger nodes and the lines
 * they draw are the canvas's own: they never reach the file, and neither does an edge whose ends
 * live in different subgraphs.
 */
// eslint-disable-next-line complexity -- the optional view path has its own reconstruction branch.
export function fromFlow(document: GraphDocument, nodes: readonly FlowNode[],
  edges: readonly ActionFlowEdge[], viewPath?: readonly GraphPathStep[]): GraphDocument {
  const all: Rebuilding = { drawn: new Map(), nodes: new Map(), edges: new Map() };
  for (const flow of nodes) {
    if (flow.type !== 'action') {
      continue;
    }

    const parsed = parseFlowId(flow.id);
    if (parsed) {
      all.drawn.set(flow.id, flow);
      file(all.nodes, subgraphKey(parsed.path), flow);
    }
  }

  for (const flow of edges) {
    const source = parseFlowId(flow.source);
    const target = parseFlowId(flow.target);
    const key = source ? subgraphKey(source.path) : '';
    if (source && target && key === subgraphKey(target.path) && !isTriggerNodeId(flow.source) && !isTriggerNodeId(flow.target)) {
      file(all.edges, key, flow);
    }
  }

  if (viewPath === undefined) {
    return rebuild(document, [], all);
  }

  // A flat canvas owns one subgraph. The child lists of its nodes are not drawn, so they stay
  // exactly as the document held them; only this subgraph's nodes, positions and edges change.
  const content = listAt(document, viewPath) ?? document;
  const key = subgraphKey(viewPath);
  const rebuilt: GraphNode[] = [];
  for (const flow of all.nodes.get(key) ?? []) {
    const file = content.nodes.find((node) => node.id === bareId(flow.id)) ?? flow.data.node;
    rebuilt.push({
      ...file,
      ...place(flow, undefined, undefined, file),
      lists: { ...file.lists },
    });
  }

  const kept = new Set(rebuilt.map((node) => node.id));
  const rebuiltEdges = (all.edges.get(key) ?? []).filter((flow) => keeps(flow, kept)).map(fileEdge);
  return replaceList(document, viewPath, {
    ...content,
    entry: entryOf(content, rebuilt, rebuiltEdges),
    nodes: rebuilt,
    edges: rebuiltEdges,
  });
}

/** The kind an edge of these handles is, or empty when they do not make one. */
export function edgeKind(source: string | null | undefined, target: string | null | undefined): string {
  if (source === EXEC_OUT && target === EXEC_IN) {
    return 'exec';
  }

  if (source === ERROR_OUT && target === EXEC_IN) {
    return 'error';
  }

  return source?.startsWith('result:') === true && target?.startsWith('param:') === true ? 'data' : '';
}

/** The two ends of a connection the library is about to make, or has just made. */
export interface ConnectionEnds {
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

/**
 * The kind a connection between two drawn nodes makes, or empty when they cannot be joined: the
 * handles do not fit, or the nodes live in different subgraphs. An edge belongs to one subgraph,
 * so a line never runs from a container's child to a node outside it.
 */
export function connectionKind(nodes: readonly FlowNode[], connection: ConnectionEnds): string {
  const kind = edgeKind(connection.sourceHandle, connection.targetHandle);
  const source = nodes.find((node) => node.id === connection.source);
  const target = nodes.find((node) => node.id === connection.target);
  if (kind.length === 0 || source?.type !== 'action' || target?.type !== 'action') {
    return '';
  }

  return subgraphKey(source.data.path) === subgraphKey(target.data.path) ? kind : '';
}
