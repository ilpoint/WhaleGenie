import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import type {
  GraphDocument,
  GraphEdge,
  GraphGroup,
  GraphNode,
  GraphViewport,
} from './graph-model.js';

/**
 * The internal shape the canvas component consumes. Keeping it here means only `graph-editor.ts`
 * imports the third-party package; everything else talks to this interface and the file model.
 */
export interface CanvasItem {
  id: string;
  label: string;
  input?: boolean;
  output?: boolean;
  /** Left out while the port has no value the canvas can show. */
  value?: string | number;
  data?: unknown;
}

export interface CanvasNode {
  id: string;
  type: string;
  title: string;
  x: number;
  y: number;
  input: boolean;
  output: boolean;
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
  /** The component leaves the field out while the canvas holds no group. */
  groups?: GraphGroup[];
  viewport?: GraphViewport;
}

/** What a node carries beside what the canvas draws: the file fields it cannot show. */
interface NodeData {
  meta?: Record<string, unknown>;
  lists?: Record<string, GraphDocument>;
  shownTitle?: string;
}

const EXEC_IN = 'exec-in';
const EXEC_OUT = 'exec-out';
const PARAM = 'param:';
const RESULT = 'result:';
/** An item id says which kind of port it is, so a port key reads back without guessing. */
const PARAM_ITEM = 'param:';
const RESULT_ITEM = 'result:';
/** A child list or a row declaration is not a value: nothing arrives on a connector for it. */
const STRUCTURED = new Set(['Steps', 'Rows']);

function primitive(value: unknown): string | number | undefined {
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}

function isPrimitive(value: unknown): boolean {
  return typeof value === 'string' || typeof value === 'number';
}

/**
 * Which ports a node shows. The action catalogue decides: every parameter it declares is an input,
 * every result it can hand back is an output. An edge already in the file keeps its port even when
 * the catalogue does not name it, so a file the validator refuses still opens with its shape intact.
 */
function dataPorts(node: GraphNode, edges: GraphEdge[]): { inputs: string[]; outputs: string[] } {
  const action = ACTION_SEMANTICS[node.type];
  const inputs = new Set<string>(
    action
      ? action.parameters
        .filter((parameter) => !STRUCTURED.has(parameter.shape))
        .map((parameter) => parameter.name)
      : Object.keys(node.params),
  );
  const outputs = new Set<string>(action ? action.returns.map((result) => result.key) : []);

  for (const edge of edges) {
    if (edge.from.node === node.id && edge.from.port.startsWith(RESULT)) {
      outputs.add(edge.from.port.slice(RESULT.length));
    }

    if (edge.to.node === node.id && edge.to.port.startsWith(PARAM)) {
      inputs.add(edge.to.port.slice(PARAM.length));
    }
  }

  return { inputs: [...inputs], outputs: [...outputs] };
}

function toCanvasNode(node: GraphNode, edges: GraphEdge[], nameOf?: (type: string) => string): CanvasNode {
  const ports = dataPorts(node, edges);
  const items: CanvasItem[] = [];
  for (const name of ports.inputs) {
    const value = primitive(node.params[name]);
    items.push({
      id: PARAM_ITEM + name,
      label: name,
      ...(value === undefined ? {} : { value }),
      input: true,
      data: { param: name },
    });
  }

  for (const name of ports.outputs) {
    items.push({ id: RESULT_ITEM + name, label: name, output: true, data: { result: name } });
  }

  const shownTitle = node.title.length > 0 ? node.title : (nameOf?.(node.type) ?? node.type);
  return {
    id: node.id,
    type: node.type,
    title: shownTitle,
    x: node.x,
    y: node.y,
    input: true,
    output: true,
    items,
    // `shownTitle` lets the way back tell "the canvas is showing our fallback" from "the user
    // typed a title", so an untitled node is not renamed by merely being opened.
    data: { meta: node.meta, lists: node.lists, shownTitle },
  };
}

export function toCanvasGraph(document: GraphDocument, nameOf?: (type: string) => string): CanvasGraph {
  return {
    nodes: document.nodes.map((node) => toCanvasNode(node, document.edges, nameOf)),
    edges: document.edges.map((edge): CanvasEdge => ({
      id: edge.id,
      source: edge.from.node,
      sourcePort: canvasPort(edge.from.port, true),
      target: edge.to.node,
      targetPort: canvasPort(edge.to.port, false),
      data: { kind: edge.kind },
    })),
    groups: document.groups,
    viewport: document.viewport,
  };
}

/**
 * The parameters the canvas is showing. The canvas can only carry a primitive per port, so a value
 * it cannot show — rows, an object — stays as the file had it, and a port with no value is left
 * out instead of being filled with its own name.
 */
function readParams(items: CanvasItem[], previous: GraphNode | undefined): Record<string, unknown> {
  const params: Record<string, unknown> = { ...(previous?.params ?? {}) };
  for (const item of items) {
    const marker = (item.data ?? {}) as { param?: string };
    if (!marker.param) {
      continue;
    }

    const had = previous !== undefined && Object.hasOwn(previous.params, marker.param);
    if (item.value !== undefined) {
      params[marker.param] = item.value;
    } else if (!had || isPrimitive(previous?.params[marker.param])) {
      delete params[marker.param];
    }
  }

  return params;
}

/** A title the canvas still shows as our fallback is not a title the user wrote. */
function readTitle(node: CanvasNode, data: NodeData, previous: GraphNode | undefined): string {
  const canvasTitle = node.title ?? '';
  if (previous === undefined) {
    return canvasTitle;
  }

  const shownTitle = typeof data.shownTitle === 'string' ? data.shownTitle : undefined;
  return shownTitle !== undefined && canvasTitle === shownTitle ? previous.title : canvasTitle;
}

function readNode(node: CanvasNode, previous: GraphNode | undefined): GraphNode {
  const data = (node.data ?? {}) as NodeData;
  return {
    id: node.id,
    type: node.type,
    title: readTitle(node, data, previous),
    x: node.x,
    y: node.y,
    params: readParams(node.items, previous),
    meta: data.meta ?? previous?.meta ?? {},
    lists: data.lists ?? previous?.lists ?? {},
  };
}

function readEdge(edge: CanvasEdge): GraphEdge {
  const from = { node: edge.source, port: filePort(edge.sourcePort, true) };
  const to = { node: edge.target, port: filePort(edge.targetPort, false) };
  return {
    id: edge.id,
    kind: from.port === EXEC_OUT && to.port === EXEC_IN ? 'exec' : 'data',
    from,
    to,
  };
}

/**
 * The document the canvas is showing. Everything the canvas cannot draw is taken from the document
 * this one replaces rather than invented, so opening a macro and saving it back leaves the file as
 * it was.
 */
export function fromCanvasGraph(document: GraphDocument, canvas: CanvasGraph): GraphDocument {
  const before = new Map(document.nodes.map((node) => [node.id, node]));

  return {
    ...document,
    nodes: canvas.nodes.map((node) => readNode(node, before.get(node.id))),
    edges: canvas.edges.map(readEdge),
    groups: canvas.groups ?? [],
    viewport: canvas.viewport ?? document.viewport,
  };
}

/** A file port name to the canvas component's port key. */
export function canvasPort(port: string, source: boolean): string {
  if (port === EXEC_IN || port === EXEC_OUT) {
    return source ? 'out' : 'in';
  }

  if (port.startsWith(PARAM)) {
    return itemPortKey(PARAM_ITEM + port.slice(PARAM.length), source);
  }

  if (port.startsWith(RESULT)) {
    return itemPortKey(RESULT_ITEM + port.slice(RESULT.length), source);
  }

  return source ? 'out' : 'in';
}

/** The reverse of `canvasPort`: the item id says whether the port is a parameter or a result. */
export function filePort(port: string, source: boolean): string {
  const itemId = itemIdOf(port);
  if (itemId === null) {
    return source ? EXEC_OUT : EXEC_IN;
  }

  if (itemId.startsWith(PARAM_ITEM)) {
    return PARAM + itemId.slice(PARAM_ITEM.length);
  }

  if (itemId.startsWith(RESULT_ITEM)) {
    return RESULT + itemId.slice(RESULT_ITEM.length);
  }

  return source ? EXEC_OUT : EXEC_IN;
}

function itemPortKey(itemId: string, source: boolean): string {
  return `item:${itemId}:${source ? 'out' : 'in'}`;
}

/** The item id inside `item:<id>:in` / `item:<id>:out`, whatever colons the id itself holds. */
function itemIdOf(port: string): string | null {
  if (!port.startsWith('item:')) {
    return null;
  }

  if (port.endsWith(':in')) {
    return port.slice('item:'.length, -':in'.length);
  }

  if (port.endsWith(':out')) {
    return port.slice('item:'.length, -':out'.length);
  }

  return null;
}
