import { describe, expect, it } from 'vitest';
import { canvasPort, filePort, fromCanvasGraph, toCanvasGraph } from '../src/features/graph/graph-adapter.js';
import type { GraphDocument } from '../src/features/graph/graph-model.js';

function document(): GraphDocument {
  return {
    entry: 'a',
    nodes: [
      {
        id: 'a',
        type: 'control.repeat',
        title: 'Loop',
        x: 10,
        y: 20,
        params: { times: 2, intervalMs: 10 },
        meta: { enabled: true },
        lists: {},
      },
      {
        id: 'b',
        type: 'control.delay',
        title: '',
        x: 200,
        y: 40,
        params: {},
        meta: {},
        lists: {},
      },
    ],
    edges: [
      { id: 'e1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' } },
      { id: 'e2', kind: 'data', from: { node: 'a', port: 'result:ended' }, to: { node: 'b', port: 'param:ms' } },
    ],
    groups: [{ id: 'g1', label: '组', x: 0, y: 0, width: 300, height: 160 }],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

describe('graph adapter', () => {
  it('maps parameters to input ports and used results to output ports', () => {
    const canvas = toCanvasGraph(document());
    const a = canvas.nodes[0];

    expect(a?.items.map((item) => item.label)).toEqual(['times', 'intervalMs', 'ended']);
    expect(a?.items[0]?.data).toEqual({ param: 'times' });
    expect(a?.items[2]?.data).toEqual({ result: 'ended' });
  });

  it('maps exec and data edges to header and item ports', () => {
    const canvas = toCanvasGraph(document());

    expect(canvas.edges[0]).toMatchObject({ sourcePort: 'out', targetPort: 'in' });
    expect(canvas.edges[1]).toMatchObject({ sourcePort: 'item:out:ended:out', targetPort: 'item:in:ms:in' });
    expect(canvas.edges[1]?.data).toEqual({ kind: 'data' });
  });

  it('round-trips the flat document', () => {
    const original = document();
    const back = fromCanvasGraph(original, toCanvasGraph(original));

    expect(back.nodes.map((node) => ({ id: node.id, params: node.params, meta: node.meta })))
      .toEqual(original.nodes.map((node) => ({ id: node.id, params: node.params, meta: node.meta })));
    expect(back.edges).toEqual(original.edges);
    expect(back.groups).toEqual(original.groups);
  });

  it('keeps the file port spelling stable', () => {
    expect(canvasPort('param:x', false)).toBe('item:in:x:in');
    expect(filePort('item:in:x:in', false)).toBe('param:x');
    expect(canvasPort('exec-out', true)).toBe('out');
    expect(filePort('in', false)).toBe('exec-in');
  });
});
