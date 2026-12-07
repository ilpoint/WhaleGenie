import type { GraphDocument, GraphEdge, GraphNode } from './graph-model.js';

/**
 * Pure edits on a graph document. Each returns a new document so the undo stack can keep the
 * previous one; nothing here touches the canvas or the bridge.
 */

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
  return {
    ...document,
    entry: document.entry === id ? (nodes[0]?.id ?? '') : document.entry,
    nodes,
    edges: document.edges.filter((edge) => edge.from.node !== id && edge.to.node !== id),
  };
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
