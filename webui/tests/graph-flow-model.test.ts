import { describe, expect, it } from 'vitest';
import {
  childLists,
  connectionKind,
  edgeKind,
  fromFlow,
  inputPorts,
  outputPorts,
  pinnedPorts,
  toFlow,
  type ActionFlowEdge,
  type ActionFlowNode,
  type FlowNode,
} from '../src/features/graph/graph-flow-model.js';
import type { GraphDocument, GraphEdge, GraphNode } from '../src/features/graph/graph-model.js';
import { takesAReturn } from '../src/features/graph/graph-pins.js';
import type { GraphTriggerSnapshot } from '../src/shared/bridge/generated/types.js';

function node(id: string, type: string, params: Record<string, unknown> = {}): GraphNode {
  return { id, type, title: '', x: 0, y: 0, params, meta: {}, pins: [], lists: {} };
}

function emptyList(): GraphDocument {
  return { entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 } };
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

/**
 * The same macro with children: the branch holds a step and a second branch in its `then` list,
 * that second branch holds a step of its own, and both `else` lists are empty.
 */
function nested(): GraphDocument {
  const inner: GraphDocument = { ...emptyList(), entry: 'g1', nodes: [node('g1', 'control.delay', { ms: 5 })] };
  const then: GraphDocument = {
    entry: 'c1',
    nodes: [
      { ...node('c1', 'control.delay', { ms: 50 }), x: 10, y: 20 },
      { ...node('c2', 'control.if'), x: 300, y: 0, lists: { then: inner, else: emptyList() } },
    ],
    edges: [{ id: 'ce1', kind: 'exec', from: { node: 'c1', port: 'exec-out' }, to: { node: 'c2', port: 'exec-in' } }],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
  const graph = document();
  return { ...graph, nodes: [graph.nodes[0]!, { ...graph.nodes[1]!, lists: { then, else: emptyList() } }] };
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

  it('draws an error edge as a red edge from the error port to the execution input', () => {
    const graph = document();
    graph.edges = [{ id: 'err', kind: 'error', from: { node: 'a', port: 'error-out' }, to: { node: 'b', port: 'exec-in' } }];

    const flow = toFlow(graph);

    expect(flow.edges[0]).toMatchObject({
      sourceHandle: 'error-out', targetHandle: 'exec-in', className: 'flow-edge error', data: { kind: 'error' },
    });
    expect(edgeKind('error-out', 'exec-in')).toBe('error');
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

  it('draws a container with the steps of its child lists inside its card', () => {
    const graph = nested();
    const flow = toFlow(graph);
    const nodes = actions(flow.nodes);

    // A parent comes before its children, and a container is as large as its areas.
    expect(nodes.map((item) => item.id)).toEqual(['a', 'b', 'b/then/c1', 'b/then/c2', 'b/then/c2/then/g1']);
    expect(nodes[1]).toMatchObject({ width: 640, height: 593 });
    expect(nodes[1]?.parentId).toBeUndefined();
    expect(nodes[0]?.data.path).toEqual([]);
    // The area of `then` starts under the card's own rows and title row: (16, 83 + 28).
    expect(nodes[2]).toMatchObject({
      parentId: 'b', position: { x: 26, y: 131 }, extent: [[16, 111], [624, 465]],
    });
    expect(nodes[3]).toMatchObject({ parentId: 'b', position: { x: 316, y: 111 } });
    expect(nodes[4]).toMatchObject({ parentId: 'b/then/c2', position: { x: 16, y: 111 } });
    expect(nodes[2]?.data.path).toEqual([{ nodeId: 'b', list: 'then' }]);
    expect(nodes[2]?.data.edges).toEqual(graph.nodes[1]?.lists['then']?.edges);
    expect(nodes[2]?.data.addTarget).toBe('');
    expect(flow.edges.map((edge) => edge.id).sort()).toEqual(['b/then/ce1', 'd1', 'e1']);
    expect(flow.edges.find((edge) => edge.id === 'b/then/ce1')).toMatchObject({ source: 'b/then/c1', target: 'b/then/c2' });
  });

  it('keeps the entries in front of the start of a macro that has children', () => {
    const flow = toFlow(nested(), undefined, undefined, [trigger('t1', 'Key')]);
    const drawn = flow.nodes.filter((item) => item.type === 'trigger');

    expect(drawn[0]).toMatchObject({ position: { x: -240, y: 0 } });
    expect(flow.edges.at(-1)).toMatchObject({ id: 'trigger:t1>a', source: 'trigger:t1', target: 'a' });
  });

  it('outlines a running step inside a container, which the run knows by its own id', () => {
    const flow = toFlow(nested(), undefined, new Map([
      ['c1', { nodeId: 'c1', current: true, breakpoint: false, outcome: '', result: '' }],
    ]));
    const nodes = actions(flow.nodes);

    expect(nodes.find((item) => item.id === 'b/then/c1')?.data.highlight).toBe('current');
    expect(nodes.find((item) => item.id === 'b')?.data.highlight).toBe('');
  });

  it('reads a macro with nested and empty lists back as it was', () => {
    const graph = nested();
    const flow = toFlow(graph, undefined, undefined, [trigger('t1', 'Key')]);

    expect(fromFlow(graph, flow.nodes, flow.edges)).toEqual(graph);
  });

  it('moves a child with the card it is drawn on, and keeps it inside the area of its list', () => {
    const graph = nested();
    const flow = toFlow(graph);
    const moved = flow.nodes.map((item) => (item.id === 'b/then/c1'
      ? { ...item, position: { x: item.position.x + 30, y: item.position.y + 20 } }
      : item));
    const expected = nested();
    const step = expected.nodes[1]?.lists['then']?.nodes[0];
    if (step) {
      step.x = 40;
      step.y = 40;
    }

    expect(fromFlow(graph, moved, flow.edges)).toEqual(expected);

    const far = flow.nodes.map((item) => (item.id === 'b/then/c1' ? { ...item, position: { x: 5000, y: 5000 } } : item));
    const pulled = fromFlow(graph, far, flow.edges).nodes[1]?.lists['then']?.nodes[0];

    // The area is 608 wide and 382 high; the card is 222 by 111.
    expect(pulled).toMatchObject({ x: 386, y: 271 });
  });

  it('removes a child, and the step that ran after it starts the list', () => {
    const graph = nested();
    const flow = toFlow(graph);
    const back = fromFlow(graph, flow.nodes.filter((item) => item.id !== 'b/then/c1'), flow.edges);
    const then = back.nodes[1]?.lists['then'];

    expect(then?.nodes.map((item) => item.id)).toEqual(['c2']);
    expect(then?.edges).toEqual([]);
    expect(then?.entry).toBe('c2');
    expect(back.nodes[1]?.lists['else']).toEqual(emptyList());
  });

  it('removes a container with its lists, and drops the steps the flow still draws for it', () => {
    const graph = nested();
    const flow = toFlow(graph);
    const back = fromFlow(graph, flow.nodes.filter((item) => item.id !== 'b'), flow.edges);

    expect(back.nodes.map((item) => item.id)).toEqual(['a']);
    expect(back.edges).toEqual([]);
    expect(back.entry).toBe('a');
  });

  it('refuses a connection that would leave a subgraph', () => {
    const graph = nested();
    const flow = toFlow(graph);
    const exec = { sourceHandle: 'exec-out', targetHandle: 'exec-in' };

    expect(connectionKind(flow.nodes, { source: 'b/then/c1', target: 'b/then/c2', ...exec })).toBe('exec');
    expect(connectionKind(flow.nodes, { source: 'a', target: 'b', sourceHandle: 'result:ended', targetHandle: 'param:condition' })).toBe('data');
    expect(connectionKind(flow.nodes, { source: 'a', target: 'b/then/c1', ...exec })).toBe('');
    expect(connectionKind(flow.nodes, { source: 'b/then/c1', target: 'b/then/c2/then/g1', ...exec })).toBe('');
    expect(connectionKind(flow.nodes, { source: 'a', target: 'b', sourceHandle: 'exec-out', targetHandle: 'param:condition' })).toBe('');

    const across: ActionFlowEdge = {
      id: 'x1', source: 'a', target: 'b/then/c1', sourceHandle: 'exec-out', targetHandle: 'exec-in', data: { kind: 'exec' },
    };
    const back = fromFlow(graph, flow.nodes, [...flow.edges, across]);

    expect(back.edges.map((edge) => edge.id)).toEqual(['e1', 'd1']);
    expect(back.nodes[1]?.lists['then']?.edges).toEqual(graph.nodes[1]?.lists['then']?.edges);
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

  it('pins the parameters the action gives a pin by default', () => {
    // A number, a row table and a child list get no pin of their own, whatever could feed them.
    expect([...pinnedPorts(node('d', 'control.delay', { ms: 100 }), [])]).toEqual([]);
    const repeat = node('r', 'control.repeat', { times: 2, intervalMs: 10 });
    expect([...pinnedPorts(repeat, [])]).toEqual([]);
    expect(takesAReturn({ name: 'ms', shape: 'Number', picker: null })).toBe(true);
    expect(takesAReturn({ name: 'steps', shape: 'Steps', picker: null })).toBe(false);
    expect(takesAReturn({ name: 'images', shape: 'Rows', picker: 'Image' })).toBe(false);
    expect(takesAReturn({ name: 'date', shape: 'Date', picker: null })).toBe(false);

    // A place, a rectangle, a window rule and a region are where a return value usually goes.
    expect([...pinnedPorts(node('m', 'input.mouseMove'), [])]).toEqual(['window', 'place']);
    expect([...pinnedPorts(node('w', 'window.move'), [])]).toEqual(['window', 'rect']);
    expect([...pinnedPorts(node('p', 'process.waitFor'), [])]).toEqual(['window']);
    expect([...pinnedPorts(node('f', 'vision.findImage'), [])]).toEqual(['window', 'region']);

    // The region is drawn like a value; the other row tables are not.
    expect(inputPorts(node('f', 'vision.findImage'), [])).toContain('region');
    expect(inputPorts(node('f', 'vision.findImage'), [])).not.toContain('images');
  });

  it('pins a parameter the node turned on and one a data edge feeds', () => {
    const turnedOn = node('d', 'control.delay', { ms: 100 });
    turnedOn.pins = ['ms'];
    expect([...pinnedPorts(turnedOn, [])]).toEqual(['ms']);

    const fed: GraphEdge = {
      id: 'd1', kind: 'data', from: { node: 'x', port: 'result:elapsed' }, to: { node: 'd', port: 'param:ms' },
    };
    expect([...pinnedPorts(node('d', 'control.delay'), [fed])]).toEqual(['ms']);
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
