import type { CanvasEdge, CanvasGraph, CanvasNode } from './graph-adapter.js';
import type { GraphGroup } from './graph-model.js';

/**
 * One step of bringing the canvas in line with a document. Planning is pure so the page can see
 * what a change costs before touching the component, and so the plan itself is testable.
 */
export type CanvasOp =
  | { kind: 'remove-edge'; id: string }
  | { kind: 'remove-node'; id: string }
  | { kind: 'remove-group'; id: string }
  | { kind: 'add-group'; group: GraphGroup }
  | { kind: 'update-group'; id: string; patch: Partial<GraphGroup> }
  | { kind: 'add-node'; node: CanvasNode }
  | { kind: 'update-node'; id: string; patch: Partial<CanvasNode> }
  | { kind: 'add-edge'; edge: CanvasEdge };

/** What applying a plan needs from the canvas component. */
export interface CanvasSurface {
  addNode(node: CanvasNode): void;
  removeNode(id: string): void;
  updateNode(id: string, patch: Partial<CanvasNode>): void;
  addEdge(edge: CanvasEdge): void;
  removeEdge(id: string): void;
  addGroup(group: GraphGroup): void;
  updateGroup(id: string, patch: Partial<GraphGroup>): void;
  removeGroup(id: string): void;
  requestRender(): void;
}

/** Both sides of a sync, looked up by id. */
interface Indexed {
  currentNodes: Map<string, CanvasNode>;
  currentEdges: Map<string, CanvasEdge>;
  currentGroups: Map<string, GraphGroup>;
  targetNodes: Map<string, CanvasNode>;
  targetEdges: Map<string, CanvasEdge>;
  targetGroups: Map<string, GraphGroup>;
}

/** A JSON text with object keys in a fixed order, so two shapes compare by value. */
export function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }

  if (Array.isArray(value)) {
    return `[${value.map((entry) => stable(entry)).join(',')}]`;
  }

  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stable(record[key])}`).join(',')}}`;
}

function index(current: CanvasGraph, target: CanvasGraph): Indexed {
  return {
    currentNodes: new Map(current.nodes.map((node) => [node.id, node])),
    currentEdges: new Map(current.edges.map((edge) => [edge.id, edge])),
    currentGroups: new Map((current.groups ?? []).map((group) => [group.id, group])),
    targetNodes: new Map(target.nodes.map((node) => [node.id, node])),
    targetEdges: new Map(target.edges.map((edge) => [edge.id, edge])),
    targetGroups: new Map((target.groups ?? []).map((group) => [group.id, group])),
  };
}

/** An edge cannot outlive the ports it joins, and a group cannot outlive its members. */
function planRemovals(sides: Indexed): CanvasOp[] {
  const ops: CanvasOp[] = [];
  for (const edge of sides.currentEdges.values()) {
    const next = sides.targetEdges.get(edge.id);
    if (!next || !sameEdge(edge, next)) {
      ops.push({ kind: 'remove-edge', id: edge.id });
    }
  }

  for (const node of sides.currentNodes.values()) {
    if (!sides.targetNodes.has(node.id)) {
      ops.push({ kind: 'remove-node', id: node.id });
    }
  }

  for (const group of sides.currentGroups.values()) {
    if (!sides.targetGroups.has(group.id)) {
      ops.push({ kind: 'remove-group', id: group.id });
    }
  }

  return ops;
}

/** Groups come back before the nodes that sit in them: a node names a group the canvas must know. */
function planGroups(sides: Indexed): CanvasOp[] {
  const ops: CanvasOp[] = [];
  for (const group of sides.targetGroups.values()) {
    const existing = sides.currentGroups.get(group.id);
    if (!existing) {
      ops.push({ kind: 'add-group', group });
      continue;
    }

    const patch = groupPatch(existing, group);
    if (patch) {
      ops.push({ kind: 'update-group', id: group.id, patch });
    }
  }

  return ops;
}

function planNodes(sides: Indexed): CanvasOp[] {
  const ops: CanvasOp[] = [];
  for (const node of sides.targetNodes.values()) {
    const existing = sides.currentNodes.get(node.id);
    if (!existing) {
      ops.push({ kind: 'add-node', node });
      continue;
    }

    const patch = nodePatch(existing, node);
    if (patch) {
      ops.push({ kind: 'update-node', id: node.id, patch });
    }
  }

  return ops;
}

function planEdges(sides: Indexed): CanvasOp[] {
  const ops: CanvasOp[] = [];
  for (const edge of sides.targetEdges.values()) {
    const existing = sides.currentEdges.get(edge.id);
    if (!existing || !sameEdge(existing, edge)) {
      ops.push({ kind: 'add-edge', edge });
    }
  }

  return ops;
}

/**
 * The steps that turn what the canvas shows into the document. Nothing is reloaded: a node that did
 * not move is left alone, so the component keeps its selection, its viewport and its own history.
 */
export function planSync(current: CanvasGraph, target: CanvasGraph): CanvasOp[] {
  const sides = index(current, target);
  return [...planRemovals(sides), ...planGroups(sides), ...planNodes(sides), ...planEdges(sides)];
}

/**
 * Applies a plan and asks for a frame. The component draws on the next frame it is asked for, and a
 * change made through its API does not always schedule one — the first node of an empty canvas was
 * the case that showed it — so every programmatic change ends with the request.
 */
export function applyOps(surface: CanvasSurface, ops: readonly CanvasOp[]): void {
  for (const op of ops) {
    switch (op.kind) {
      case 'remove-edge':
        surface.removeEdge(op.id);
        break;
      case 'remove-node':
        surface.removeNode(op.id);
        break;
      case 'remove-group':
        surface.removeGroup(op.id);
        break;
      case 'add-group':
        surface.addGroup(op.group);
        break;
      case 'update-group':
        surface.updateGroup(op.id, op.patch);
        break;
      case 'add-node':
        surface.addNode(op.node);
        break;
      case 'update-node':
        surface.updateNode(op.id, op.patch);
        break;
      case 'add-edge':
        surface.addEdge(op.edge);
        break;
    }
  }

  surface.requestRender();
}

function sameEdge(left: CanvasEdge, right: CanvasEdge): boolean {
  return left.source === right.source
    && left.sourcePort === right.sourcePort
    && left.target === right.target
    && left.targetPort === right.targetPort;
}

/** Only the fields this page owns are compared: a run outline or a group the canvas added stays. */
function nodePatch(current: CanvasNode, target: CanvasNode): Partial<CanvasNode> | null {
  const patch: Partial<CanvasNode> = {};
  if (current.type !== target.type) {
    patch.type = target.type;
  }

  if (current.title !== target.title) {
    patch.title = target.title;
  }

  if (current.x !== target.x) {
    patch.x = target.x;
  }

  if (current.y !== target.y) {
    patch.y = target.y;
  }

  if (current.input !== target.input) {
    patch.input = target.input;
  }

  if (current.output !== target.output) {
    patch.output = target.output;
  }

  if (stable(current.items) !== stable(target.items)) {
    patch.items = target.items;
  }

  if (stable(current.data) !== stable(target.data)) {
    patch.data = target.data;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

function groupPatch(current: GraphGroup, target: GraphGroup): Partial<GraphGroup> | null {
  const patch: Partial<GraphGroup> = {};
  if (current.label !== target.label) {
    patch.label = target.label;
  }

  if (current.x !== target.x) {
    patch.x = target.x;
  }

  if (current.y !== target.y) {
    patch.y = target.y;
  }

  if (current.width !== target.width) {
    patch.width = target.width;
  }

  if (current.height !== target.height) {
    patch.height = target.height;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}
