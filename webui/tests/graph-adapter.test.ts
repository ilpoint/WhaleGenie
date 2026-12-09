import { describe, expect, it } from 'vitest';
import { canvasPort, filePort, fromCanvasGraph, toCanvasGraph } from '../src/features/graph/graph-adapter.js';
import type { CanvasGraph } from '../src/features/graph/graph-adapter.js';
import type { GraphDocument, GraphNode } from '../src/features/graph/graph-model.js';

function node(overrides: Partial<GraphNode> & Pick<GraphNode, 'id' | 'type'>): GraphNode {
  return {
    title: '',
    x: 0,
    y: 0,
    params: {},
    meta: {},
    lists: {},
    ...overrides,
  };
}

function document(nodes: GraphNode[], edges: GraphDocument['edges'] = []): GraphDocument {
  return {
    entry: nodes[0]?.id ?? '',
    nodes,
    edges,
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

/** What the canvas reports back after showing a document, minus anything the page itself changed. */
function shown(original: GraphDocument, edit: (canvas: CanvasGraph) => void = () => {}): CanvasGraph {
  const canvas = toCanvasGraph(original);
  edit(canvas);
  return canvas;
}

describe('graph adapter ports', () => {
  it('gives every declared parameter an input port and every declared result an output port', () => {
    const canvas = toCanvasGraph(document([
      node({ id: 'encode', type: 'data.base64Encode' }),
      node({ id: 'wait', type: 'control.delay' }),
    ]));

    expect(canvas.nodes[0]?.items).toEqual([
      { id: 'param:dataText', label: 'dataText', value: undefined, input: true, data: { param: 'dataText' } },
      { id: 'result:encoded', label: 'encoded', output: true, data: { result: 'encoded' } },
    ]);
    expect(canvas.nodes[1]?.items.map((item) => item.id)).toEqual(['param:ms']);
  });

  it('leaves a child list and a row declaration without a value port', () => {
    const canvas = toCanvasGraph(document([
      node({ id: 'branch', type: 'control.if', params: { condition: 'x > 1' } }),
      node({ id: 'loop', type: 'control.repeat' }),
    ]));

    expect(canvas.nodes[0]?.items.map((item) => item.id)).toEqual(['param:condition']);
    expect(canvas.nodes[1]?.items.map((item) => item.id)).toEqual(['param:times', 'param:intervalMs', 'result:ended']);
  });

  it('keeps a port for a result an existing edge uses even when the action does not declare it', () => {
    const canvas = toCanvasGraph(document(
      [node({ id: 'a', type: 'control.delay' }), node({ id: 'b', type: 'control.delay' })],
      [{ id: 'd1', kind: 'data', from: { node: 'a', port: 'result:custom' }, to: { node: 'b', port: 'param:ms' } }],
    ));

    expect(canvas.nodes[0]?.items.map((item) => item.id)).toContain('result:custom');
  });

  it('keeps a port for a parameter an existing edge feeds', () => {
    const canvas = toCanvasGraph(document(
      [node({ id: 'a', type: 'control.delay' }), node({ id: 'b', type: 'control.if' })],
      [{ id: 'd1', kind: 'data', from: { node: 'a', port: 'result:ms' }, to: { node: 'b', port: 'param:then' } }],
    ));

    expect(canvas.nodes[1]?.items.map((item) => item.id)).toContain('param:then');
  });

  it('maps exec and data edges to header and item ports', () => {
    const canvas = toCanvasGraph(document(
      [node({ id: 'a', type: 'control.repeat' }), node({ id: 'b', type: 'control.delay' })],
      [
        { id: 'e1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' } },
        { id: 'e2', kind: 'data', from: { node: 'a', port: 'result:ended' }, to: { node: 'b', port: 'param:ms' } },
      ],
    ));

    expect(canvas.edges[0]).toMatchObject({ sourcePort: 'out', targetPort: 'in' });
    expect(canvas.edges[1]).toMatchObject({
      sourcePort: 'item:result:ended:out',
      targetPort: 'item:param:ms:in',
    });
  });
});

describe('graph adapter round trip', () => {
  it('brings a flat document back exactly as it went out', () => {
    const original = document(
      [
        node({ id: 'a', type: 'control.repeat', title: 'Loop', x: 10, y: 20, params: { times: 2, intervalMs: 10 }, meta: { enabled: true } }),
        node({ id: 'b', type: 'control.delay', x: 200, y: 40 }),
      ],
      [
        { id: 'e1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' } },
        { id: 'e2', kind: 'data', from: { node: 'a', port: 'result:ended' }, to: { node: 'b', port: 'param:ms' } },
      ],
    );
    original.groups = [{ id: 'g1', label: '组', x: 0, y: 0, width: 300, height: 160 }];

    expect(fromCanvasGraph(original, toCanvasGraph(original))).toEqual(original);
  });

  it('keeps a parameter the canvas cannot show', () => {
    const original = document([
      node({
        id: 'encode',
        type: 'data.base64Encode',
        params: {
          dataText: '你好',
          returns: [{ key: 'encoded', name: 'b64' }],
          tuning: { retries: 2 },
        },
      }),
    ]);

    expect(fromCanvasGraph(original, toCanvasGraph(original)).nodes[0]?.params).toEqual(original.nodes[0]?.params);
  });

  it('keeps a parameter the action does not declare', () => {
    const original = document([node({ id: 'a', type: 'control.delay', params: { ms: 5, legacy: 'kept' } })]);

    expect(fromCanvasGraph(original, toCanvasGraph(original)).nodes[0]?.params).toEqual({ ms: 5, legacy: 'kept' });
  });

  it('removes a parameter the user cleared instead of writing its name', () => {
    const original = document([node({ id: 'wait', type: 'control.delay', params: { ms: 500 } })]);

    const back = fromCanvasGraph(original, shown(original, (canvas) => {
      delete canvas.nodes[0]!.items[0]!.value;
    }));

    expect(back.nodes[0]?.params).toEqual({});
  });

  it('writes a value the user typed into a port the action does not declare', () => {
    const original = document([node({ id: 'a', type: 'control.delay', params: { ms: 5, legacy: 'old' } })]);

    const back = fromCanvasGraph(original, shown(original, (canvas) => {
      canvas.nodes[0]!.items.push({ id: 'param:legacy', label: 'legacy', value: 'new', input: true, data: { param: 'legacy' } });
    }));

    expect(back.nodes[0]?.params).toEqual({ ms: 5, legacy: 'new' });
  });

  it('does not write back the type it showed for a node with no title', () => {
    const original = document([node({ id: 'wait', type: 'control.delay' })]);

    expect(toCanvasGraph(original).nodes[0]?.title).toBe('control.delay');
    expect(fromCanvasGraph(original, toCanvasGraph(original)).nodes[0]?.title).toBe('');
  });

  it('shows the name the host gives an action for a node with no title, and keeps the title empty', () => {
    const original = document([node({ id: 'wait', type: 'control.delay' })]);

    const canvas = toCanvasGraph(original, (type) => (type === 'control.delay' ? '延时' : type));

    expect(canvas.nodes[0]?.title).toBe('延时');
    expect(fromCanvasGraph(original, canvas).nodes[0]?.title).toBe('');
  });

  it('keeps a title the user typed on the canvas', () => {
    const original = document([node({ id: 'wait', type: 'control.delay', title: 'Pause' })]);

    const back = fromCanvasGraph(original, shown(original, (canvas) => {
      canvas.nodes[0]!.title = 'Long pause';
    }));

    expect(back.nodes[0]?.title).toBe('Long pause');
  });

  it('keeps a port name that contains a colon', () => {
    const original = document(
      [node({ id: 'a', type: 'custom.action', params: { 'a:b': 1 } }), node({ id: 'b', type: 'custom.action' })],
      [{ id: 'd1', kind: 'data', from: { node: 'a', port: 'result:x:y' }, to: { node: 'b', port: 'param:a:b' } }],
    );

    const canvas = toCanvasGraph(original);
    expect(canvas.edges[0]?.targetPort).toBe('item:param:a:b:in');
    expect(fromCanvasGraph(original, canvas).edges).toEqual(original.edges);
  });

  it('reads the kind of an edge the canvas created from its ports', () => {
    const original = document([node({ id: 'a', type: 'control.repeat' }), node({ id: 'b', type: 'control.delay' })]);

    const back = fromCanvasGraph(original, shown(original, (canvas) => {
      canvas.edges.push({ id: 'new', source: 'a', sourcePort: 'item:result:ended:out', target: 'b', targetPort: 'item:param:ms:in' });
      canvas.edges.push({ id: 'run', source: 'a', sourcePort: 'out', target: 'b', targetPort: 'in' });
    }));

    expect(back.edges).toEqual([
      { id: 'new', kind: 'data', from: { node: 'a', port: 'result:ended' }, to: { node: 'b', port: 'param:ms' } },
      { id: 'run', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' } },
    ]);
  });

  it('takes the viewport and the groups the canvas reports', () => {
    const original = document([node({ id: 'a', type: 'control.delay' })]);

    const back = fromCanvasGraph(original, shown(original, (canvas) => {
      canvas.viewport = { tx: 40, ty: -12, zoom: 1.5 };
      canvas.groups = [{ id: 'g1', label: '组', x: 1, y: 2, width: 30, height: 40 }];
    }));

    expect(back.viewport).toEqual({ tx: 40, ty: -12, zoom: 1.5 });
    expect(back.groups).toEqual([{ id: 'g1', label: '组', x: 1, y: 2, width: 30, height: 40 }]);
  });

  it('keeps the file port spelling stable', () => {
    expect(canvasPort('param:x', false)).toBe('item:param:x:in');
    expect(canvasPort('result:x', true)).toBe('item:result:x:out');
    expect(filePort('item:param:x:in', false)).toBe('param:x');
    expect(filePort('item:result:x:out', true)).toBe('result:x');
    expect(canvasPort('exec-out', true)).toBe('out');
    expect(filePort('in', false)).toBe('exec-in');
  });
});
