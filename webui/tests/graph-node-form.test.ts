import { describe, expect, it } from 'vitest';
import { applyNodeForm, feedPort, sameJson } from '../src/features/graph/graph-node-form.js';
import { GraphFormatError, type GraphDocument, type GraphEdge, type GraphNode } from '../src/features/graph/graph-model.js';

function node(id: string, params: Record<string, unknown> = {}): GraphNode {
  return { id, type: 'control.delay', title: '', x: 0, y: 0, params, meta: {}, lists: {} };
}

function dataEdge(id: string, from: string, port: string, to: string, param: string): GraphEdge {
  return { id, kind: 'data', from: { node: from, port }, to: { node: to, port: `param:${param}` } };
}

/** Two sources, one sink fed on `dataText` by `src`; the sink holds its own literal as well. */
function graph(): GraphDocument {
  return {
    entry: 'src',
    nodes: [node('src'), node('other'), node('sink', { dataText: 'old', ms: 5 })],
    edges: [
      { id: 'x1', kind: 'exec', from: { node: 'src', port: 'exec-out' }, to: { node: 'sink', port: 'exec-in' } },
      dataEdge('d1', 'src', 'result:text', 'sink', 'dataText'),
    ],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

function dataEdges(document: GraphDocument): GraphEdge[] {
  return document.edges.filter((edge) => edge.kind === 'data');
}

describe('sameJson', () => {
  it('compares JSON values deeply, whatever order the keys are in', () => {
    expect(sameJson({ a: 1, b: [2, { c: null }] }, { b: [2, { c: null }], a: 1 })).toBe(true);
    expect(sameJson([1, 2], [2, 1])).toBe(false);
    expect(sameJson({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameJson({ a: 1 }, { a: '1' })).toBe(false);
    expect(sameJson(null, {})).toBe(false);
    expect(sameJson(undefined, undefined)).toBe(true);
  });
});

describe('feedPort', () => {
  it('names a feed source with the port the document uses', () => {
    expect(feedPort('encoded')).toBe('result:encoded');
    expect(feedPort('result:encoded')).toBe('result:encoded');
  });
});

describe('applyNodeForm', () => {
  it('replaces params, meta and lists and leaves the page own fields', () => {
    const before = graph();
    const sink = before.nodes[2] as GraphNode;
    sink.title = 'Wait';
    sink.x = 40;
    sink.y = 60;

    const written = applyNodeForm(before, 'sink', {
      node: {
        params: { ms: 9 },
        meta: { enabled: false },
        lists: { then: { nodes: [{ id: 'inner', type: 'control.note' }] } },
      },
      feeds: [],
    });

    expect(written.nodes[2]).toMatchObject({
      id: 'sink', type: 'control.delay', title: 'Wait', x: 40, y: 60, params: { ms: 9 }, meta: { enabled: false },
    });
    expect(written.nodes[2]?.lists['then']?.nodes.map((child) => child.id)).toEqual(['inner']);
    expect(before.nodes[2]?.params).toEqual({ dataText: 'old', ms: 5 });
    expect(before.nodes[2]?.lists).toEqual({});
  });

  it('leaves a document without the node as it is', () => {
    const before = graph();
    expect(applyNodeForm(before, 'nope', { node: { params: { ms: 1 } } })).toBe(before);
  });

  it('refuses a child list that is not a graph', () => {
    expect(() => applyNodeForm(graph(), 'sink', { node: { lists: { then: 5 } } })).toThrow(GraphFormatError);
  });

  it('keeps the edge a feed names and cuts the other edges into that parameter', () => {
    const before = graph();
    before.edges.push(dataEdge('d2', 'other', 'result:text', 'sink', 'dataText'));

    const written = applyNodeForm(before, 'sink', {
      node: { params: { dataText: 'old' } },
      feeds: [{ param: 'dataText', from: { node: 'src', port: 'text' } }],
    });

    expect(dataEdges(written)).toEqual([dataEdge('d1', 'src', 'result:text', 'sink', 'dataText')]);
  });

  it('replaces the edge when a feed names another source', () => {
    const written = applyNodeForm(graph(), 'sink', {
      node: { params: {} },
      feeds: [{ param: 'dataText', from: { node: 'other', port: 'result:encoded' } }],
    });

    expect(dataEdges(written)).toEqual([dataEdge('e2', 'other', 'result:encoded', 'sink', 'dataText')]);
  });

  it('adds the edge of a parameter that had none', () => {
    const written = applyNodeForm(graph(), 'sink', {
      node: { params: { dataText: 'old', ms: 5 } },
      feeds: [{ param: 'ms', from: { node: 'other', port: 'value' } }],
    });

    expect(dataEdges(written)).toEqual([
      dataEdge('d1', 'src', 'result:text', 'sink', 'dataText'),
      dataEdge('e3', 'other', 'result:value', 'sink', 'ms'),
    ]);
  });

  it('lets the last feed of one parameter win', () => {
    const written = applyNodeForm(graph(), 'sink', {
      node: { params: {} },
      feeds: [
        { param: 'dataText', from: { node: 'src', port: 'text' } },
        { param: 'dataText', from: { node: 'other', port: 'text' } },
      ],
    });

    expect(dataEdges(written)).toEqual([dataEdge('e2', 'other', 'result:text', 'sink', 'dataText')]);
  });

  it('gives a new edge an id nothing else holds', () => {
    const before = graph();
    before.edges.push(dataEdge('e2', 'src', 'result:text', 'other', 'dataText'));

    const written = applyNodeForm(before, 'sink', {
      node: { params: {} },
      feeds: [{ param: 'ms', from: { node: 'other', port: 'value' } }],
    });

    expect(written.edges.map((edge) => edge.id)).toEqual(['x1', 'e2', 'e3']);
  });

  it('cuts the edge of a parameter no feed names only when its value changed', () => {
    const same = applyNodeForm(graph(), 'sink', { node: { params: { ms: 5, dataText: 'old' } }, feeds: [] });
    const other = applyNodeForm(graph(), 'sink', { node: { params: { ms: 5, dataText: 'new' } }, feeds: [] });
    const dropped = applyNodeForm(graph(), 'sink', { node: { params: { ms: 5 } }, feeds: [] });

    expect(same.edges).toEqual(graph().edges);
    expect(dataEdges(other)).toEqual([]);
    expect(dataEdges(dropped)).toEqual([]);
  });

  it('leaves every other edge alone', () => {
    const before = graph();
    before.edges.push(dataEdge('d2', 'src', 'result:text', 'other', 'dataText'));

    const written = applyNodeForm(before, 'sink', { node: { params: { dataText: 'new' } }, feeds: [] });

    expect(written.edges).toEqual([before.edges[0], before.edges[2]]);
  });
});
