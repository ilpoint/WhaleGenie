import { describe, expect, it } from 'vitest';
import {
  addEdge,
  addNode,
  chain,
  emptyGraph,
  freeEdgeId,
  listAt,
  moveNode,
  removeEdge,
  removeNode,
  replaceList,
  tailOf,
  updateParams,
} from '../src/features/graph/graph-commands.js';
import type { GraphDocument, GraphNode } from '../src/features/graph/graph-model.js';
import { GraphUndoStack } from '../src/features/graph/graph-undo.js';

function node(id: string): GraphNode {
  return { id, type: 'control.sequence', title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists: {} };
}

function empty(): GraphDocument {
  return { entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 } };
}

describe('graph commands', () => {
  it('finds the subgraph a path leads to, and nothing when a step is not there', () => {
    const inner = addNode(emptyGraph(), node('x'));
    const outer = addNode(emptyGraph(), { ...node('if1'), type: 'control.if', lists: { then: inner } });

    expect(listAt(outer, [])).toBe(outer);
    expect(listAt(outer, [{ nodeId: 'if1', list: 'then' }])).toBe(inner);
    expect(listAt(outer, [{ nodeId: 'if1', list: 'else' }])).toBeNull();
    expect(listAt(outer, [{ nodeId: 'nope', list: 'then' }])).toBeNull();
  });

  it('replaces the subgraph at a path and creates a list that is not there yet', () => {
    const outer = addNode(emptyGraph(), { ...node('if1'), type: 'control.if', lists: {} });
    const inner = addNode(emptyGraph(), node('x'));

    const written = replaceList(outer, [{ nodeId: 'if1', list: 'then' }], inner);

    expect(listAt(written, [{ nodeId: 'if1', list: 'then' }])).toBe(inner);
    expect(outer.nodes[0]?.lists).toEqual({});
    expect(replaceList(outer, [], inner)).toBe(inner);
  });

  it('sets the first added node as the entry', () => {
    const graph = addNode(empty(), node('a'));
    expect(graph.entry).toBe('a');
    expect(addNode(graph, node('b')).entry).toBe('a');
  });

  it('picks a new entry when the entry node is removed', () => {
    const graph = addNode(addNode(empty(), node('a')), node('b'));
    expect(removeNode(graph, 'a').entry).toBe('b');
    expect(removeNode(graph, 'a').nodes.map((item) => item.id)).toEqual(['b']);
  });

  it('hands the entry to the step that ran after it, not to whichever node comes first', () => {
    let graph = addNode(addNode(addNode(empty(), node('a')), node('c')), node('b'));
    graph = addEdge(graph, {
      id: 'e1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' },
    });
    graph = addEdge(graph, {
      id: 'e2', kind: 'exec', from: { node: 'b', port: 'exec-out' }, to: { node: 'c', port: 'exec-in' },
    });

    // The nodes stand in the order a, c, b; removing a leaves b as the entry, not c.
    expect(removeNode(graph, 'a').entry).toBe('b');
  });

  it('falls back to a step nothing leads into when the entry had none after it', () => {
    let graph = addNode(addNode(addNode(empty(), node('a')), node('b')), node('c'));
    graph = addEdge(graph, {
      id: 'e1', kind: 'exec', from: { node: 'b', port: 'exec-out' }, to: { node: 'c', port: 'exec-in' },
    });

    const removed = removeNode(graph, 'a');
    expect(removed.entry).toBe('b');
    expect(removed.nodes.map((item) => item.id)).toEqual(['b', 'c']);
  });

  it('removes edges that touch a removed node', () => {
    let graph = addNode(addNode(empty(), node('a')), node('b'));
    graph = addEdge(graph, {
      id: 'e1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' },
    });

    expect(removeNode(graph, 'a').edges).toEqual([]);
  });

  it('does not add a duplicate connection', () => {
    let graph = addNode(addNode(empty(), node('a')), node('b'));
    const edge = {
      id: 'e1', kind: 'exec' as const, from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' },
    };
    graph = addEdge(graph, edge);
    expect(addEdge(graph, { ...edge, id: 'e2' }).edges).toHaveLength(1);
  });

  it('moves and updates a node without changing the original document', () => {
    const original = addNode(empty(), node('a'));
    const moved = moveNode(original, 'a', 10, 20);
    const updated = updateParams(moved, 'a', { ms: 5 });

    expect(original.nodes[0]).toMatchObject({ x: 0, y: 0, params: {} });
    expect(updated.nodes[0]).toMatchObject({ x: 10, y: 20, params: { ms: 5 } });
  });

  it('removes one edge by id', () => {
    let graph = addNode(addNode(empty(), node('a')), node('b'));
    graph = addEdge(graph, {
      id: 'e1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' },
    });

    expect(removeEdge(graph, 'e1').edges).toEqual([]);
  });

  it('names the node a list ends at, and nothing when it has no entry', () => {
    const two = addNode(addNode(empty(), node('a')), node('b'));
    const chained = addEdge(two, {
      id: 'e1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' },
    });

    expect(tailOf(two)).toBe('a');
    expect(tailOf(chained)).toBe('b');
    expect(tailOf({ ...chained, entry: '' })).toBe('');
    expect(tailOf(emptyGraph())).toBe('');
  });

  it('chains two nodes once, under an id nothing holds', () => {
    const two = addNode(addNode(empty(), node('a')), node('b'));

    const chained = chain(chain(two, 'a', 'b'), 'a', 'b');

    expect(chained.edges).toEqual([
      { id: 'e1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' } },
    ]);
    expect(freeEdgeId(chained)).toBe('e2');
  });
});

describe('graph undo', () => {
  it('undoes and redoes document changes', () => {
    const initial = addNode(empty(), node('a'));
    const stack = new GraphUndoStack(initial);
    stack.push(addNode(stack.document, node('b')));

    expect(stack.document.nodes).toHaveLength(2);
    expect(stack.undo()?.nodes).toHaveLength(1);
    expect(stack.canUndo).toBe(false);
    expect(stack.redo()?.nodes).toHaveLength(2);
    expect(stack.canRedo).toBe(false);
  });

  it('clears redo after a new change', () => {
    const stack = new GraphUndoStack(empty());
    stack.push(addNode(stack.document, node('a')));
    stack.undo();
    stack.push(addNode(stack.document, node('b')));

    expect(stack.canRedo).toBe(false);
  });
});
