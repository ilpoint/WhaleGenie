import type { Edge, Node } from '@xyflow/react';
import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import type { GraphDocument, GraphEdge, GraphNode } from './graph-model.js';
import { highlightKind, type NodeHighlight } from './run-highlight.js';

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
}

export type ActionFlowNode = Node<ActionNodeData, 'action'>;

export interface ActionEdgeData extends Record<string, unknown> {
  kind: 'exec' | 'data';
}

export type ActionFlowEdge = Edge<ActionEdgeData>;

/**
 * Which inputs a node shows. The action catalogue decides: every parameter it declares is an
 * input. An edge already in the file keeps its port even when the catalogue does not name it, so
 * a file the validator refuses still opens with its shape intact.
 */
export function inputPorts(node: GraphNode, edges: readonly GraphEdge[]): string[] {
  const action = ACTION_SEMANTICS[node.type];
  const ports = new Set<string>(action
    ? action.parameters.filter((parameter) => !STRUCTURED.has(parameter.shape)).map((parameter) => parameter.name)
    : Object.keys(node.params));
  for (const edge of edges) {
    if (edge.to.node === node.id && edge.to.port.startsWith('param:')) {
      ports.add(edge.to.port.slice('param:'.length));
    }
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

/** The flow shapes a document is drawn with. */
export function toFlow(document: GraphDocument, nameOf?: (type: string) => string,
  highlights?: Map<string, NodeHighlight>): { nodes: ActionFlowNode[]; edges: ActionFlowEdge[] } {
  return {
    nodes: document.nodes.map((node) => ({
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
      },
    })),
    edges: document.edges.map((edge) => ({
      id: edge.id,
      source: edge.from.node,
      target: edge.to.node,
      sourceHandle: edge.from.port,
      targetHandle: edge.to.port,
      type: edge.kind === 'exec' ? 'smoothstep' : 'default',
      className: edge.kind === 'exec' ? 'flow-edge exec' : 'flow-edge data',
      data: { kind: edge.kind },
    })),
  };
}

/**
 * The document the flow shapes stand for. Everything the canvas does not draw stays as the
 * document had it, so a drag or a new edge changes only what it touches.
 */
export function fromFlow(document: GraphDocument, nodes: readonly ActionFlowNode[],
  edges: readonly ActionFlowEdge[]): GraphDocument {
  const before = new Map(document.nodes.map((node) => [node.id, node]));
  return {
    ...document,
    nodes: nodes.map((flow) => {
      const node = before.get(flow.id) ?? flow.data.node;
      return { ...node, x: Math.round(flow.position.x), y: Math.round(flow.position.y) };
    }),
    edges: edges.map((flow) => ({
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
