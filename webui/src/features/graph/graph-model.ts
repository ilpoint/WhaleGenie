/**
 * 宏图的 TypeScript 镜像：与 C# `MacroGraph.ToJson` 的字段一一对应。文件格式是跨语言的契约，
 * 这里不做“尽量读懂”，形状不对就抛错，避免把半个图写进文件。
 */

export interface GraphViewport {
  tx: number;
  ty: number;
  zoom: number;
}

export interface GraphGroup {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GraphPortRef {
  node: string;
  port: string;
}

export interface GraphEdge {
  id: string;
  kind: 'exec' | 'data' | 'error';
  from: GraphPortRef;
  to: GraphPortRef;
}

export interface GraphNode {
  id: string;
  type: string;
  title: string;
  x: number;
  y: number;
  params: Record<string, unknown>;
  meta: Record<string, unknown>;
  /** Parameters that carry an input pin although the action does not give them one by default. */
  pins: string[];
  lists: Record<string, GraphDocument>;
}

export interface GraphDocument {
  entry: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  groups: GraphGroup[];
  viewport: GraphViewport;
}

/** One step into a document: the child list of a node. A path of these leads to a subgraph. */
export interface GraphPathStep {
  nodeId: string;
  list: string;
}

export class GraphFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GraphFormatError';
  }
}

const EXEC = 'exec';
const DATA = 'data';
const ERROR = 'error';

function object(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new GraphFormatError(`${what} must be an object`);
  }

  return value as Record<string, unknown>;
}

function string(value: unknown, what: string): string {
  if (typeof value !== 'string') {
    throw new GraphFormatError(`${what} must be a string`);
  }

  return value;
}

function number(value: unknown, what: string, fallback: number): number {
  if (value === undefined || value === null) {
    return fallback;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new GraphFormatError(`${what} must be a number`);
  }

  return value;
}

function array(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new GraphFormatError(`${what} must be an array`);
  }

  return value;
}

function records(value: unknown, what: string): Record<string, unknown> {
  if (value === undefined || value === null) {
    return {};
  }

  return object(value, what);
}

/** The names a list holds; a node that names none simply has no list. */
function names(value: unknown, what: string): string[] {
  if (value === undefined || value === null) {
    return [];
  }

  return array(value, what).map((name, index) => string(name, `${what}[${index}]`));
}

export function parseGraph(value: unknown): GraphDocument {
  const root = object(value, 'graph');
  const nodes = array(root['nodes'] ?? [], 'graph.nodes').map(parseNode);
  const edges = array(root['edges'] ?? [], 'graph.edges').map(parseEdge);
  const groups = array(root['groups'] ?? [], 'graph.groups').map(parseGroup);
  const viewport = parseViewport(root['viewport']);

  return {
    entry: string(root['entry'] ?? '', 'graph.entry'),
    nodes,
    edges,
    groups,
    viewport,
  };
}

function parseNode(value: unknown): GraphNode {
  const node = object(value, 'node');
  const lists: Record<string, GraphDocument> = {};
  const rawLists = records(node['lists'], 'node.lists');
  for (const [name, child] of Object.entries(rawLists)) {
    lists[name] = parseGraph(child);
  }

  return {
    id: string(node['id'], 'node.id'),
    type: string(node['type'], 'node.type'),
    title: string(node['title'] ?? '', 'node.title'),
    x: number(node['x'], 'node.x', 0),
    y: number(node['y'], 'node.y', 0),
    params: records(node['params'], 'node.params'),
    meta: records(node['meta'], 'node.meta'),
    pins: names(node['pins'], 'node.pins'),
    lists,
  };
}

function parseEdge(value: unknown): GraphEdge {
  const edge = object(value, 'edge');
  const kind = string(edge['kind'] ?? EXEC, 'edge.kind');
  if (kind !== EXEC && kind !== DATA && kind !== ERROR) {
    throw new GraphFormatError(`edge.kind must be ${EXEC}, ${ERROR} or ${DATA}`);
  }

  return {
    id: string(edge['id'], 'edge.id'),
    kind,
    from: parsePort(edge['from'], 'edge.from'),
    to: parsePort(edge['to'], 'edge.to'),
  };
}

function parsePort(value: unknown, what: string): GraphPortRef {
  const port = object(value, what);
  return {
    node: string(port['node'], `${what}.node`),
    port: string(port['port'], `${what}.port`),
  };
}

function parseGroup(value: unknown): GraphGroup {
  const group = object(value, 'group');
  return {
    id: string(group['id'], 'group.id'),
    label: string(group['label'] ?? '', 'group.label'),
    x: number(group['x'], 'group.x', 0),
    y: number(group['y'], 'group.y', 0),
    width: number(group['width'], 'group.width', 0),
    height: number(group['height'], 'group.height', 0),
  };
}

function parseViewport(value: unknown): GraphViewport {
  const viewport = value === undefined || value === null ? {} : object(value, 'graph.viewport');
  return {
    tx: number(viewport['tx'], 'viewport.tx', 0),
    ty: number(viewport['ty'], 'viewport.ty', 0),
    zoom: number(viewport['zoom'], 'viewport.zoom', 1),
  };
}

/** The exact shape C# writes: optional fields are omitted when empty. */
export function serializeGraph(graph: GraphDocument): Record<string, unknown> {
  return {
    entry: graph.entry,
    nodes: graph.nodes.map(serializeNode),
    edges: graph.edges.map(serializeEdge),
    ...(graph.groups.length > 0 ? { groups: graph.groups.map(serializeGroup) } : {}),
    viewport: graph.viewport,
  };
}

function serializeNode(node: GraphNode): Record<string, unknown> {
  const result: Record<string, unknown> = {
    id: node.id,
    type: node.type,
    x: node.x,
    y: node.y,
  };

  if (node.title.length > 0) {
    result['title'] = node.title;
  }

  if (Object.keys(node.params).length > 0) {
    result['params'] = node.params;
  }

  if (Object.keys(node.meta).length > 0) {
    result['meta'] = node.meta;
  }

  if (node.pins.length > 0) {
    result['pins'] = node.pins;
  }

  const listNames = Object.keys(node.lists);
  if (listNames.length > 0) {
    const lists: Record<string, unknown> = {};
    for (const name of listNames) {
      lists[name] = serializeGraph(node.lists[name] as GraphDocument);
    }

    result['lists'] = lists;
  }

  return result;
}

function serializeEdge(edge: GraphEdge): Record<string, unknown> {
  return { id: edge.id, kind: edge.kind, from: edge.from, to: edge.to };
}

function serializeGroup(group: GraphGroup): Record<string, unknown> {
  return {
    id: group.id,
    label: group.label,
    x: group.x,
    y: group.y,
    width: group.width,
    height: group.height,
  };
}
