import { describe, expect, it } from 'vitest';
import {
  childLists,
  edgeKind,
  fromFlow,
  inputPorts,
  outputPorts,
  pinnedPorts,
  takesAReturn,
  toFlow,
  type ActionFlowEdge,
  type ActionFlowNode,
  type FlowNode,
} from '../src/features/graph/graph-flow-model.js';
import type { GraphDocument, GraphEdge, GraphNode } from '../src/features/graph/graph-model.js';
import type { GraphTriggerSnapshot } from '../src/shared/bridge/generated/types.js';

function node(id: string, type: string, params: Record<string, unknown> = {}): GraphNode {
  return { id, type, title: '', x: 0, y: 0, params, meta: {}, lists: {} };
}

function document(): GraphDocument {
  return {
    entry: 'a',
    nodes: [node('a', 'control.delay', { ms: 100 }), { ...node('b', 'control.if'), x: 220, y: 40, title: '判断' }],
    edges: [
      { id: 'e1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' } },
      { id: 'd1', kind: 'data', from: { node: 'a', port: 'result:ended' }, to: { node: 'b', port: 'param:condition' } },
    ],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

function trigger(id: string, kind: string): GraphTriggerSnapshot {
  return { id, kind, kindLabel: kind, summary: `${kind} summary`, enabled: true } as GraphTriggerSnapshot;
}

function actions(nodes: readonly FlowNode[]): ActionFlowNode[] {
  return nodes.filter((item): item is ActionFlowNode => item.type === 'action');
}

describe('graph flow model', () => {
  it('draws every node with the name the page gives it and keeps the file node', () => {
    const flow = toFlow(document(), (type) => `名称:${type}`);
    const nodes = actions(flow.nodes);

    expect(nodes.map((item) => item.id)).toEqual(['a', 'b']);
    expect(nodes[0]?.data.title).toBe('名称:control.delay');
    expect(nodes[1]?.data.title).toBe('判断');
    expect(nodes[0]?.data.node.params['ms']).toBe(100);
    expect(nodes[1]?.position).toEqual({ x: 220, y: 40 });
  });

  it('carries each edge over as the handles the file already names', () => {
    const flow = toFlow(document());

    expect(flow.edges[0]).toMatchObject({
      id: 'e1', source: 'a', target: 'b', sourceHandle: 'exec-out', targetHandle: 'exec-in', type: 'smoothstep',
    });
    expect(flow.edges[1]).toMatchObject({
      id: 'd1', source: 'a', target: 'b', sourceHandle: 'result:ended', targetHandle: 'param:condition', data: { kind: 'data' },
    });
  });

  it('marks the node the graph starts at, and only that one', () => {
    const nodes = actions(toFlow(document()).nodes);

    expect(nodes.map((item) => item.data.start)).toEqual([true, false]);
    expect(actions(toFlow({ ...document(), entry: '' }).nodes).map((item) => item.data.start)).toEqual([false, false]);
  });

  it('draws the trigger entries in front of the start, with a line to it', () => {
    const flow = toFlow(document(), undefined, undefined, [trigger('t1', 'Key'), trigger('t2', 'Menu')]);
    const drawn = flow.nodes.filter((item) => item.type === 'trigger');

    expect(drawn.map((item) => item.id)).toEqual(['trigger:t1', 'trigger:t2']);
    expect(drawn[0]).toMatchObject({
      position: { x: -240, y: 0 },
      draggable: false,
      deletable: false,
      connectable: false,
    });
    expect(drawn[1]?.position).toEqual({ x: -240, y: 64 });
    expect(flow.edges.slice(2).map((edge) => edge.id)).toEqual(['trigger:t1>a', 'trigger:t2>a']);
    expect(flow.edges[2]).toMatchObject({ source: 'trigger:t1', target: 'a', selectable: false, deletable: false });
  });

  it('draws the entries alone when the graph has no node to start at', () => {
    const flow = toFlow({ entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 } },
      undefined, undefined, [trigger('t1', 'Key')]);

    expect(flow.nodes).toHaveLength(1);
    expect(flow.nodes[0]).toMatchObject({ id: 'trigger:t1', type: 'trigger', position: { x: 0, y: 80 } });
    expect(flow.edges).toEqual([]);
  });

  it('offers the ports the catalogue declares and any an edge already uses', () => {
    const graph = document();
    const delay = graph.nodes[0]!;
    const branch = graph.nodes[1]!;

    expect(inputPorts(delay, graph.edges)).toEqual(['ms']);
    expect(outputPorts(delay, graph.edges)).toEqual(['ended']);
    expect(inputPorts(branch, graph.edges)).toEqual(['condition']);
    expect(outputPorts(branch, graph.edges)).toEqual([]);
    expect(childLists(branch)).toEqual(['then', 'else']);
  });

  it('pins only the parameters some action of the catalogue can return a value for', () => {
    // ms is a Number and control.waitUntil returns one, so the pin stays.
    expect([...pinnedPorts(node('d', 'control.delay', { ms: 100 }), [])]).toEqual(['ms']);

    // A row table and a child list are shapes no action returns: they are rows without a pin.
    const repeat = node('r', 'control.repeat', { times: 2, intervalMs: 10 });
    expect([...pinnedPorts(repeat, [])]).toEqual(['times', 'intervalMs']);
    expect(takesAReturn('Steps')).toBe(false);
    expect(takesAReturn('Rows')).toBe(false);
    expect(takesAReturn('Date')).toBe(false);

    // The three shapes that are themselves written as a record take one: actions return Record.
    expect([...pinnedPorts(node('m', 'input.mouseMove'), [])])
      .toEqual(['inputMode', 'window', 'x', 'y', 'place', 'durationMs', 'style']);
    expect([...pinnedPorts(node('w', 'window.move'), [])])
      .toEqual(['window', 'x', 'y', 'width', 'height', 'rect']);
    expect([...pinnedPorts(node('p', 'process.waitFor'), [])]).toEqual(['window']);
  });

  it('shows a row without a pin, and keeps the pin an edge of the file already reads', () => {
    const ghost = node('g', 'does.not.exist', { a: 1 });
    expect(inputPorts(ghost, [])).toEqual(['a']);
    expect([...pinnedPorts(ghost, [])]).toEqual([]);

    const read: GraphEdge = {
      id: 'd1', kind: 'data', from: { node: 'x', port: 'result:r' }, to: { node: 'g', port: 'param:a' },
    };
    expect([...pinnedPorts(ghost, [read])]).toEqual(['a']);
  });

  it('reads the flow shapes back without touching what the canvas does not draw', () => {
    const graph = document();
    const flow = toFlow(graph, undefined, undefined, [trigger('t1', 'Key')]);
    const moved = flow.nodes.map((item) => (item.type === 'action'
      ? { ...item, position: { x: 10.4, y: 20.6 } }
      : item));
    const edges: ActionFlowEdge[] = flow.edges.slice(0, 1);

    const back = fromFlow(graph, moved, edges);

    expect(back.nodes).toHaveLength(2);
    expect(back.nodes[0]).toMatchObject({ id: 'a', x: 10, y: 21, params: { ms: 100 } });
    expect(back.nodes[1]?.title).toBe('判断');
    expect(back.edges).toEqual([graph.edges[0]]);
    expect(back.entry).toBe('a');
    expect(back.groups).toEqual([]);
  });

  it('keeps the drawn entries and their lines out of the file', () => {
    const graph = document();
    const flow = toFlow(graph, undefined, undefined, [trigger('t1', 'Key')]);

    const back = fromFlow(graph, flow.nodes, flow.edges);

    expect(back.nodes.map((item) => item.id)).toEqual(['a', 'b']);
    expect(back.edges).toEqual(graph.edges);
  });

  it('says which kind two handles make, and when they make none', () => {
    expect(edgeKind('exec-out', 'exec-in')).toBe('exec');
    expect(edgeKind('result:ended', 'param:ms')).toBe('data');
    expect(edgeKind('exec-out', 'param:ms')).toBe('');
    expect(edgeKind('result:ended', 'exec-in')).toBe('');
    expect(edgeKind(null, null)).toBe('');
  });
});
