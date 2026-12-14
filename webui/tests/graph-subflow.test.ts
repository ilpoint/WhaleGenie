import { describe, expect, it } from 'vitest';
import { fromFlow, toFlow } from '../src/features/graph/graph-flow-model.js';
import { parseGraph, type GraphDocument, type GraphPathStep } from '../src/features/graph/graph-model.js';

function parent(): GraphDocument {
  return parseGraph({
    entry: 'if1',
    nodes: [{
      id: 'if1',
      type: 'control.if',
      x: 10,
      y: 20,
      params: { condition: 'true' },
      lists: { then: { entry: 'delay', nodes: [{ id: 'delay', type: 'control.delay', x: 30, y: 40, params: { ms: 1000 } }], edges: [] } },
    }],
    edges: [],
  });
}

const THEN: GraphPathStep[] = [{ nodeId: 'if1', list: 'then' }];

describe('a flat subflow canvas', () => {
  it('draws only the parent graph and keeps the child as a list', () => {
    const flow = toFlow(parent(), undefined, undefined, [], []);

    expect(flow.nodes.map((node) => node.id)).toEqual(['if1']);
    expect(flow.edges).toEqual([]);
  });

  it('draws one child graph at the canvas root when given its path', () => {
    const flow = toFlow(parent(), undefined, undefined, [], THEN);

    expect(flow.nodes.map((node) => node.id)).toEqual(['if1/then/delay']);
    expect(flow.nodes[0]?.position).toEqual({ x: 30, y: 40 });
  });

  it('writes a move back into the open child graph and preserves its parent', () => {
    const document = parent();
    const flow = toFlow(document, undefined, undefined, [], THEN);
    const moved = flow.nodes.map((node) => ({ ...node, position: { x: 70, y: 80 } }));
    const rebuilt = fromFlow(document, moved, flow.edges, THEN);

    expect(rebuilt.nodes[0]?.x).toBe(10);
    expect(rebuilt.nodes[0]?.lists['then']?.nodes[0]?.x).toBe(70);
    expect(rebuilt.nodes[0]?.lists['then']?.nodes[0]?.y).toBe(80);
  });
});
