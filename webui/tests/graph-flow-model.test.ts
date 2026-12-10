import { describe, expect, it } from 'vitest';
import {
  childLists,
  edgeKind,
  fromFlow,
  inputPorts,
  outputPorts,
  toFlow,
  type ActionFlowEdge,
  type ActionFlowNode,
} from '../src/features/graph/graph-flow-model.js';
import type { GraphDocument, GraphNode } from '../src/features/graph/graph-model.js';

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

describe('graph flow model', () => {
  it('draws every node with the name the page gives it and keeps the file node', () => {
    const flow = toFlow(document(), (type) => `名称:${type}`);

    expect(flow.nodes.map((item) => item.id)).toEqual(['a', 'b']);
    expect(flow.nodes[0]?.data.title).toBe('名称:control.delay');
    expect(flow.nodes[1]?.data.title).toBe('判断');
    expect(flow.nodes[0]?.data.node.params['ms']).toBe(100);
    expect(flow.nodes[1]?.position).toEqual({ x: 220, y: 40 });
  });

  it('carries each edge over as the handles the file already names', () => {
    const flow = toFlow(document());

    expect(flow.edges[0]).toMatchObject({
      id: 'e1', source: 'a', target: 'b', sourceHandle: 'exec-out', targetHandle: 'exec-in', type: 'smoothstep',
    });
    expect(flow.edges[1]).toMatchObject({
      id: 'd1', sourceHandle: 'result:ended', targetHandle: 'param:condition', data: { kind: 'data' },
    });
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

  it('reads the flow shapes back without touching what the canvas does not draw', () => {
    const graph = document();
    const flow = toFlow(graph);
    const moved: ActionFlowNode[] = flow.nodes.map((item) => ({ ...item, position: { x: 10.4, y: 20.6 } }));
    const edges: ActionFlowEdge[] = flow.edges.slice(0, 1);

    const back = fromFlow(graph, moved, edges);

    expect(back.nodes[0]).toMatchObject({ id: 'a', x: 10, y: 21, params: { ms: 100 } });
    expect(back.nodes[1]?.title).toBe('判断');
    expect(back.edges).toEqual([graph.edges[0]]);
    expect(back.groups).toEqual([]);
  });

  it('says which kind two handles make, and when they make none', () => {
    expect(edgeKind('exec-out', 'exec-in')).toBe('exec');
    expect(edgeKind('result:ended', 'param:ms')).toBe('data');
    expect(edgeKind('exec-out', 'param:ms')).toBe('');
    expect(edgeKind('result:ended', 'exec-in')).toBe('');
    expect(edgeKind(null, null)).toBe('');
  });
});
