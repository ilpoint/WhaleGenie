import type { GraphDocument, GraphEdge, GraphGroup, GraphNode, GraphPortRef } from './graph-model.js';

/**
 * The internal shape the canvas component consumes. Keeping it here means only `graph-editor.ts`
 * imports the third-party package; everything else talks to this interface and the file model.
 */
export interface CanvasItem {
  id: string;
  label: string;
  input?: boolean;
  output?: boolean;
  value?: string | number | undefined;
  data?: unknown;
}

export interface CanvasNode {
  id: string;
  type: string;
  title: string;
  x: number;
  y: number;
  input?: boolean;
  output?: boolean;
  items: CanvasItem[];
  data?: unknown;
}

export interface CanvasEdge {
  id: string;
  source: string;
  sourcePort: string;
  target: string;
  targetPort: string;
  data?: unknown;
}

export interface CanvasGraph {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  groups: GraphGroup[];
}

const EXEC_IN = 'exec-in';
const EXEC_OUT = 'exec-out';
const PARAM = 'param:';
const RESULT = 'result:';

function primitive(value: unknown): string | number | undefined {
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}

/** Which data ports a node has: its own parameters in, the result keys its edges use out. */
function dataPorts(node: GraphNode, edges: GraphEdge[]): { inputs: string[]; outputs: string[] } {
  const inputs = Object.keys(node.params);
  const outputs = new Set<string>();
  for (const edge of edges) {
    if (edge.from.node === node.id && edge.from.port.startsWith(RESULT)) {
      outputs.add(edge.from.port.slice(RESULT.length));
    }
  }

  return { inputs, outputs: [...outputs] };
}

export function toCanvasGraph(document: GraphDocument): CanvasGraph {
  const nodes = document.nodes.map((node): CanvasNode => {
    const ports = dataPorts(node, document.edges);
    const items: CanvasItem[] = [];
    for (const name of ports.inputs) {
      items.push({
        id: `in:${name}`,
        label: name,
        value: primitive(node.params[name]),
        input: true,
        data: { param: name },
      });
    }

    for (const name of ports.outputs) {
      items.push({ id: `out:${name}`, label: name, output: true, data: { result: name } });
    }

    return {
      id: node.id,
      type: node.type,
      title: node.title.length > 0 ? node.title : node.type,
      x: node.x,
      y: node.y,
      input: true,
      output: true,
      items,
      data: { meta: node.meta, lists: node.lists },
    };
  });

  const edges = document.edges.map((edge): CanvasEdge => ({
    id: edge.id,
    source: edge.from.node,
    sourcePort: canvasPort(edge.from.port, true),
    target: edge.to.node,
    targetPort: canvasPort(edge.to.port, false),
    data: { kind: edge.kind },
  }));

  return { nodes, edges, groups: document.groups };
}

export function fromCanvasGraph(document: GraphDocument, canvas: CanvasGraph): GraphDocument {
  const nodes = canvas.nodes.map((node): GraphNode => {
    const data = (node.data ?? {}) as { meta?: Record<string, unknown>; lists?: Record<string, GraphDocument> };
    const params: Record<string, unknown> = {};
    for (const item of node.items) {
      const marker = (item.data ?? {}) as { param?: string };
      if (marker.param) {
        params[marker.param] = item.value ?? item.label;
      }
    }

    return {
      id: node.id,
      type: node.type,
      title: node.title,
      x: node.x,
      y: node.y,
      params,
      meta: data.meta ?? {},
      lists: data.lists ?? {},
    };
  });

  const edges = canvas.edges.map((edge): GraphEdge => {
    const data = (edge.data ?? {}) as { kind?: 'exec' | 'data' };
    return {
      id: edge.id,
      kind: data.kind ?? 'exec',
      from: { node: edge.source, port: filePort(edge.sourcePort, true) },
      to: { node: edge.target, port: filePort(edge.targetPort, false) },
    };
  });

  return { ...document, nodes, edges, groups: canvas.groups };
}

/** A file port name to the canvas component's port key. */
export function canvasPort(port: string, source: boolean): string {
  if (port === EXEC_IN || port === EXEC_OUT) {
    return source ? 'out' : 'in';
  }

  const name = port.startsWith(PARAM) ? port.slice(PARAM.length) : port.slice(RESULT.length);
  return source ? `item:out:${name}:out` : `item:in:${name}:in`;
}

/** The reverse of `canvasPort`, using the item's marker to choose param or result. */
export function filePort(port: string, source: boolean): string {
  if (port === 'in' || port === 'out') {
    return source ? EXEC_OUT : EXEC_IN;
  }

  const parts = port.split(':');
  if (parts.length >= 3) {
    return (source ? RESULT : PARAM) + (parts[2] ?? '');
  }

  return source ? EXEC_OUT : EXEC_IN;
}

export function sameRef(left: GraphPortRef, right: GraphPortRef): boolean {
  return left.node === right.node && left.port === right.port;
}
