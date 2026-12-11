import { parseGraph, type GraphDocument, type GraphEdge } from './graph-model.js';

/**
 * The pure half of writing a confirmed node form back into a graph: the node's params, meta and
 * lists are replaced by the form's, and the data edges into its parameters follow the form's feeds.
 * Nothing here knows about the popup or the undo stack.
 */

/** A parameter whose value comes from an upstream node's return value. */
export interface NodeFormFeed {
  param: string;
  from: { node: string; port: string };
}

/** What a confirmed node form carries; the node's own id, type, title and place are the page's. */
export interface NodeFormPatch {
  node: {
    params?: Record<string, unknown>;
    meta?: Record<string, unknown>;
    lists?: Record<string, unknown>;
  };
  feeds?: readonly NodeFormFeed[];
}

const PARAM = 'param:';
const RESULT = 'result:';

/** The document's own port name of the result a feed reads; a host may name the bare return key. */
export function feedPort(port: string): string {
  return port.startsWith(RESULT) ? port : `${RESULT}${port}`;
}

/** Deep equality of two JSON values: key order does not matter, types do. */
export function sameJson(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }

  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((item, index) => sameJson(item, right[index]));
  }

  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }

  const a = left as Record<string, unknown>;
  const b = right as Record<string, unknown>;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length
    && keys.every((key) => Object.hasOwn(b, key) && sameJson(a[key], b[key]));
}

/**
 * The document with one node's form written back. `params`, `meta` and `lists` are replaced as a
 * whole; the node's id, type, title and place are left as the page had them. A node the document
 * does not hold leaves it untouched.
 */
export function applyNodeForm(document: GraphDocument, nodeId: string, form: NodeFormPatch): GraphDocument {
  const before = document.nodes.find((node) => node.id === nodeId);
  if (!before) {
    return document;
  }

  const params = structuredClone(form.node.params ?? {});
  const meta = structuredClone(form.node.meta ?? {});
  const lists = formLists(form.node.lists);
  const nodes = document.nodes.map((node) => (node.id === nodeId ? { ...node, params, meta, lists } : node));
  return { ...document, nodes, edges: rewriteFeeds(document.edges, nodeId, before.params, params, form.feeds ?? []) };
}

/** The form's child lists, each read as the graph JSON the host writes. */
function formLists(lists: Record<string, unknown> | undefined): Record<string, GraphDocument> {
  const read: Record<string, GraphDocument> = {};
  for (const [name, child] of Object.entries(lists ?? {})) {
    read[name] = parseGraph(child);
  }

  return read;
}

/** The parameter a data edge feeds into `nodeId`, or null when the edge is not such an edge. */
function fedParam(edge: GraphEdge, nodeId: string): string | null {
  if (edge.kind !== 'data' || edge.to.node !== nodeId || !edge.to.port.startsWith(PARAM)) {
    return null;
  }

  return edge.to.port.slice(PARAM.length);
}

/** An edge id the canvas would have given a new edge: the first `e<n>` nothing else holds. */
function freeEdgeId(edges: readonly GraphEdge[]): string {
  const taken = new Set(edges.map((edge) => edge.id));
  let index = edges.length + 1;
  while (taken.has(`e${index}`)) {
    index++;
  }

  return `e${index}`;
}

/**
 * The edges after the form: a fed parameter is left with exactly the edge its feed names — the
 * one already there when that is it, a new one otherwise — and a parameter no feed names loses
 * its incoming edges only when the patch changed the value it holds itself.
 */
function rewriteFeeds(
  edges: readonly GraphEdge[],
  nodeId: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  feeds: readonly NodeFormFeed[],
): GraphEdge[] {
  // A parameter named twice is fed by its last entry.
  const wanted = new Map<string, { node: string; port: string }>();
  for (const feed of feeds) {
    wanted.set(feed.param, { node: feed.from.node, port: feedPort(feed.from.port) });
  }

  const kept: GraphEdge[] = [];
  const fed = new Set<string>();
  for (const edge of edges) {
    const param = fedParam(edge, nodeId);
    if (param === null) {
      kept.push(edge);
      continue;
    }

    const from = wanted.get(param);
    if (from === undefined) {
      if (sameJson(before[param], after[param])) {
        kept.push(edge);
      }
      continue;
    }

    if (!fed.has(param) && edge.from.node === from.node && edge.from.port === from.port) {
      fed.add(param);
      kept.push(edge);
    }
  }

  for (const [param, from] of wanted) {
    if (!fed.has(param)) {
      kept.push({ id: freeEdgeId(kept), kind: 'data', from, to: { node: nodeId, port: `${PARAM}${param}` } });
    }
  }

  return kept;
}
