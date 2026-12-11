import type { Edge, Node } from '@xyflow/react';
import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import { triggerNodeId, triggerPosition } from './graph-triggers.js';
import type { GraphDocument, GraphEdge, GraphNode } from './graph-model.js';
import { typesFit } from './graph-validation.js';
import { highlightKind, type NodeHighlight } from './run-highlight.js';
import type { GraphTriggerSnapshot } from '../../shared/bridge/generated/types.js';

/**
 * The file model and the flow library's shapes, in both directions. A handle id is the file's own
 * port name, so an edge needs no translation table: exec-in / exec-out for execution, param:<name>
 * for an input and result:<key> for an output.
 */
export const EXEC_IN = 'exec-in';
export const EXEC_OUT = 'exec-out';

/** A child list or a row declaration is not a value: nothing arrives on a connector for it. */
const STRUCTURED = new Set(['Steps', 'Rows']);

/** What a flow node carries: the file node, the title to show, the run outline and the page's answers. */
export interface ActionNodeData extends Record<string, unknown> {
  node: GraphNode;
  title: string;
  highlight: string;
  edges: readonly GraphEdge[];
  onParam: (nodeId: string, name: string, value: unknown) => void;
  onValue: (nodeId: string, name: string) => void;
  onPick: (nodeId: string, name: string) => void;
  onList: (nodeId: string, list: string) => void;
  onBreakpoint: (nodeId: string) => void;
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
  kind: 'exec' | 'data';
}

export type ActionFlowEdge = Edge<ActionEdgeData>;

/** The input ports an edge of the file already reads, whatever the catalogue says. */
function edgeInputs(node: GraphNode, edges: readonly GraphEdge[]): string[] {
  return edges
    .filter((edge) => edge.to.node === node.id && edge.to.port.startsWith('param:'))
    .map((edge) => edge.to.port.slice('param:'.length));
}

/** Every type a result in the catalogue can hand back, whichever action declares it. */
const RETURN_TYPES = [...new Set(
  Object.values(ACTION_SEMANTICS).flatMap((action) => action.returns.map((result) => result.type)),
)];

/** Whether a parameter of this shape can take a value some action of the catalogue returns. */
export function takesAReturn(shape: string): boolean {
  return RETURN_TYPES.some((type) => typesFit(type, shape));
}

/**
 * Which of a node's inputs carry a pin. A pin is where another action's return value can arrive,
 * so only a parameter whose shape some action returns gets one; every other parameter stays a
 * row that shows its name and its value. An edge already in the file keeps its pin even when
 * nothing fits it, so a file the validator refuses still opens with its shape intact.
 */
export function pinnedPorts(node: GraphNode, edges: readonly GraphEdge[]): Set<string> {
  const action = ACTION_SEMANTICS[node.type];
  const pins = new Set<string>((action?.parameters ?? [])
    .filter((parameter) => takesAReturn(parameter.shape))
    .map((parameter) => parameter.name));
  for (const name of edgeInputs(node, edges)) {
    pins.add(name);
  }

  return pins;
}

/**
 * Which inputs a node shows as rows. The action catalogue decides: every parameter it declares is
 * a row on the card, with or without a pin. An edge already in the file keeps its port even when
 * the catalogue does not name it, so a file the validator refuses still opens with its shape
 * intact.
 */
export function inputPorts(node: GraphNode, edges: readonly GraphEdge[]): string[] {
  const action = ACTION_SEMANTICS[node.type];
  const ports = new Set<string>(action
    ? action.parameters.filter((parameter) => !STRUCTURED.has(parameter.shape)).map((parameter) => parameter.name)
    : Object.keys(node.params));
  for (const name of edgeInputs(node, edges)) {
    ports.add(name);
  }

  return [...ports];
}

/** Which outputs a node shows: the results the catalogue declares, plus any an edge already reads. */
export function outputPorts(node: GraphNode, edges: readonly GraphEdge[]): string[] {
  const action = ACTION_SEMANTICS[node.type];
  const ports = new Set<string>(action ? action.returns.map((result) => result.key) : []);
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

/**
 * The flow shapes a document is drawn with, and the project's trigger entries in front of the node
 * it starts at. A trigger node and the line it draws are the canvas's picture of an entry, not
 * nodes of the file.
 */
export function toFlow(document: GraphDocument, nameOf?: (type: string) => string,
  highlights?: Map<string, NodeHighlight>,
  triggers: readonly GraphTriggerSnapshot[] = []): { nodes: FlowNode[]; edges: ActionFlowEdge[] } {
  const start = document.nodes.find((node) => node.id === document.entry);
  const nodes: FlowNode[] = document.nodes.map((node) => ({
    id: node.id,
    type: 'action' as const,
    position: { x: node.x, y: node.y },
    data: {
      node,
      title: node.title.length > 0 ? node.title : (nameOf?.(node.type) ?? node.type),
      highlight: highlightKind(highlights?.get(node.id)) ?? '',
      edges: document.edges,
      onParam: () => undefined,
      onValue: () => undefined,
      onPick: () => undefined,
      onList: () => undefined,
      onBreakpoint: () => undefined,
      canBreak: false,
      armed: false,
      start: start !== undefined && node.id === start.id,
    },
  }));
  const edges: ActionFlowEdge[] = document.edges.map((edge) => ({
    id: edge.id,
    source: edge.from.node,
    target: edge.to.node,
    sourceHandle: edge.from.port,
    targetHandle: edge.to.port,
    type: edge.kind === 'exec' ? 'smoothstep' : 'default',
    className: edge.kind === 'exec' ? 'flow-edge exec' : 'flow-edge data',
    data: { kind: edge.kind },
  }));

  triggers.forEach((trigger, index) => {
    const id = triggerNodeId(trigger.id);
    nodes.push({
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
      edges.push({
        id: `${id}>${start.id}`,
        source: id,
        target: start.id,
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

  return { nodes, edges };
}

/**
 * The document the flow shapes stand for. Everything the canvas does not draw stays as the
 * document had it, so a drag or a new edge changes only what it touches. The trigger nodes and the
 * lines they draw are the canvas's own: they never reach the file.
 */
export function fromFlow(document: GraphDocument, nodes: readonly FlowNode[],
  edges: readonly ActionFlowEdge[]): GraphDocument {
  const before = new Map(document.nodes.map((node) => [node.id, node]));
  const drawn = nodes.some((flow) => flow.type === 'trigger');
  return {
    ...document,
    nodes: nodes.filter((flow): flow is ActionFlowNode => flow.type === 'action').map((flow) => {
      const node = before.get(flow.id) ?? flow.data.node;
      return { ...node, x: Math.round(flow.position.x), y: Math.round(flow.position.y) };
    }),
    edges: edges.filter((flow) => !drawn || !flow.source.startsWith('trigger:')).map((flow) => ({
      id: flow.id,
      kind: flow.data?.kind ?? (flow.sourceHandle === EXEC_OUT && flow.targetHandle === EXEC_IN ? 'exec' : 'data'),
      from: { node: flow.source, port: flow.sourceHandle ?? EXEC_OUT },
      to: { node: flow.target, port: flow.targetHandle ?? EXEC_IN },
    } as GraphEdge)),
  };
}

/** The kind an edge of these handles is, or empty when they do not make one. */
export function edgeKind(source: string | null | undefined, target: string | null | undefined): string {
  if (source === EXEC_OUT && target === EXEC_IN) {
    return 'exec';
  }

  return source?.startsWith('result:') === true && target?.startsWith('param:') === true ? 'data' : '';
}
