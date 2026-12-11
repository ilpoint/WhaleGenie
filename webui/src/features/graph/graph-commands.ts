import type { GraphDocument, GraphEdge, GraphNode, GraphPathStep } from './graph-model.js';

/**
 * Pure edits on a graph document. Each returns a new document so the undo stack can keep the
 * previous one; nothing here touches the canvas or the bridge.
 */

/** A graph with nothing in it, as a container's child list starts. */
export function emptyGraph(): GraphDocument {
  return { entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 } };
}

/** The subgraph a path leads to, or null when a step on the way is not there. */
export function listAt(document: GraphDocument, path: readonly GraphPathStep[]): GraphDocument | null {
  let current: GraphDocument = document;
  for (const step of path) {
    const node = current.nodes.find((candidate) => candidate.id === step.nodeId);
    // A list is only a list the node holds itself: a name like `constructor` is not one.
    const child = node && Object.hasOwn(node.lists, step.list) ? node.lists[step.list] : undefined;
    if (!child) {
      return null;
    }

    current = child;
  }

  return current;
}

/** The document with the subgraph at `path` replaced; a list that is not there yet is created. */
export function replaceList(
  document: GraphDocument,
  path: readonly GraphPathStep[],
  child: GraphDocument,
): GraphDocument {
  const [step, ...rest] = path;
  if (!step) {
    return child;
  }

  return {
    ...document,
    nodes: document.nodes.map((node) => node.id === step.nodeId
      ? {
        ...node,
        lists: {
          ...node.lists,
          [step.list]: replaceList(node.lists[step.list] ?? emptyGraph(), rest, child),
        },
      }
      : node),
  };
}

export function addNode(document: GraphDocument, node: GraphNode): GraphDocument {
  if (document.nodes.some((item) => item.id === node.id)) {
    throw new Error(`duplicate node id: ${node.id}`);
  }

  return {
    ...document,
    entry: document.entry.length > 0 ? document.entry : node.id,
    nodes: [...document.nodes, node],
  };
}

export function removeNode(document: GraphDocument, id: string): GraphDocument {
  const nodes = document.nodes.filter((node) => node.id !== id);
  const edges = document.edges.filter((edge) => edge.from.node !== id && edge.to.node !== id);
  if (document.entry !== id) {
    return { ...document, nodes, edges };
  }

  // The step that ran after the entry takes its place; failing that, one nothing leads into.
  const followed = document.edges.find((edge) => edge.kind === 'exec' && edge.from.node === id)?.to.node;
  const led = new Set(edges.filter((edge) => edge.kind === 'exec').map((edge) => edge.to.node));
  const next = nodes.find((node) => node.id === followed) ?? nodes.find((node) => !led.has(node.id)) ?? nodes[0];
  return { ...document, entry: next?.id ?? '', nodes, edges };
}

export function moveNode(document: GraphDocument, id: string, x: number, y: number): GraphDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => (node.id === id ? { ...node, x, y } : node)),
  };
}

export function updateParams(
  document: GraphDocument,
  id: string,
  params: Record<string, unknown>,
): GraphDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === id ? { ...node, params: { ...node.params, ...params } } : node),
  };
}

export function setNodeLists(
  document: GraphDocument,
  id: string,
  lists: Record<string, GraphDocument>,
): GraphDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => (node.id === id ? { ...node, lists } : node)),
  };
}

export function addEdge(document: GraphDocument, edge: GraphEdge): GraphDocument {
  if (document.edges.some((item) => item.id === edge.id)) {
    throw new Error(`duplicate edge id: ${edge.id}`);
  }

  const duplicate = document.edges.some((item) =>
    item.kind === edge.kind
    && item.from.node === edge.from.node
    && item.from.port === edge.from.port
    && item.to.node === edge.to.node
    && item.to.port === edge.to.port);
  if (duplicate) {
    return document;
  }

  return { ...document, edges: [...document.edges, edge] };
}

export function removeEdge(document: GraphDocument, id: string): GraphDocument {
  return { ...document, edges: document.edges.filter((edge) => edge.id !== id) };
}
