import { parseGraph, type GraphDocument, type GraphEdge } from './graph-model.js';

/**
 * The pure half of writing a confirmed node form back into a graph: the node's params, meta and
 * lists are replaced by the form's, and the data edges into its parameters follow what the form
 * says about where each parameter's value comes from. Nothing here knows about the popup or the
 * undo stack.
 */

/** A parameter whose value comes from an upstream node's return value. */
export interface NodeFormFeed {
  param: string;
  from: { node: string; port: string };
}

/**
 * What a confirmed node form carries; the node's own id, type, title and place are the page's.
 * `feeds` names every parameter that still takes its value from an upstream return value and
 * `cut` every one the person disconnected. An edge into a parameter neither names is left alone.
 * `pins` is the node's own list of parameters it turns an input pin on for.
 */
export interface NodeFormPatch {
  node: {
    params?: Record<string, unknown>;
    meta?: Record<string, unknown>;
    lists?: Record<string, unknown>;
  };
  feeds?: readonly NodeFormFeed[];
  cut?: readonly string[];
  pins?: readonly string[];
}

const PARAM = 'param:';
const RESULT = 'result:';

/** The document's own port name of the result a feed reads; a host may name the bare return key. */
export function feedPort(port: string): string {
  return port.startsWith(RESULT) ? port : `${RESULT}${port}`;
}

/**
 * The parameters of one node a graph's data edges feed, one feed per parameter: a second edge
 * into the same parameter replaces the first, the way the form's own feeds are read.
 */
export function feedsOf(list: GraphDocument, nodeId: string): NodeFormFeed[] {
  const feeds = new Map<string, NodeFormFeed>();
  for (const edge of list.edges) {
    const param = fedParam(edge, nodeId);
    if (param !== null) {
      feeds.set(param, { param, from: { node: edge.from.node, port: edge.from.port } });
    }
  }

  return [...feeds.values()];
}

/**
 * The document with one node's form written back. `params`, `meta` and `lists` are replaced as a
 * whole and `pins` with the list the form gives; the node's id, type, title and place are left as
 * the page had them. A parameter a feed names keeps the value the node itself holds: the form
 * shows no field for it, and at run time the edge rather than the node says what it is. A node
 * the document does not hold is untouched.
 */
export function applyNodeForm(document: GraphDocument, nodeId: string, form: NodeFormPatch): GraphDocument {
  const before = document.nodes.find((node) => node.id === nodeId);
  if (!before) {
    return document;
  }

  const feeds = form.feeds ?? [];
  const params = structuredClone(form.node.params ?? {});
  for (const feed of feeds) {
    if (Object.hasOwn(before.params, feed.param)) {
      params[feed.param] = structuredClone(before.params[feed.param]);
    } else {
      delete params[feed.param];
    }
  }

  const meta = structuredClone(form.node.meta ?? {});
  const lists = formLists(form.node.lists);
  const pins = form.pins ? [...form.pins] : before.pins;
  const nodes = document.nodes.map((node) => (node.id === nodeId ? { ...node, params, meta, pins, lists } : node));
  return { ...document, nodes, edges: rewriteFeeds(document.edges, nodeId, feeds, form.cut ?? []) };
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
 * The edges after the form. A parameter a feed names is left with exactly the edge that feed
 * names — the one already there when that is it, a new one otherwise. A parameter `cut` names
 * loses its incoming edges. Every other edge, into this node or not, is left as it is: the form
 * only ever speaks about the parameters it was opened with.
 */
function rewriteFeeds(
  edges: readonly GraphEdge[],
  nodeId: string,
  feeds: readonly NodeFormFeed[],
  cut: readonly string[],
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

    if (cut.includes(param)) {
      continue;
    }

    const from = wanted.get(param);
    if (from === undefined) {
      kept.push(edge);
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
