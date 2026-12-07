import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GraphFormatError, parseGraph, serializeGraph } from '../src/features/graph/graph-model.js';

function fixture(): unknown {
  return JSON.parse(readFileSync('tests/fixtures/graph/two-node.json', 'utf8')) as unknown;
}

describe('graph model', () => {
  it('reads the fixed fixture field by field', () => {
    const graph = parseGraph(fixture());

    expect(graph.entry).toBe('if1');
    expect(graph.viewport).toEqual({ tx: 12, ty: -8, zoom: 1.25 });
    expect(graph.nodes).toHaveLength(2);
    expect(graph.nodes[0]?.lists['then']?.nodes[0]?.lists['body']?.entry).toBe('a1');
    expect(graph.edges).toHaveLength(2);
    expect(graph.edges[1]?.kind).toBe('data');
    expect(graph.groups[0]?.label).toBe('前处理');
  });

  it('writes back the same shape it read', () => {
    const original = fixture();
    const graph = parseGraph(original);

    expect(serializeGraph(graph)).toEqual(original);
  });

  it('omits optional fields that are empty', () => {
    const written = serializeGraph(parseGraph({
      entry: 'n1',
      nodes: [{ id: 'n1', type: 'control.delay' }],
      edges: [],
    })) as Record<string, unknown>;

    expect(written['nodes']).toEqual([{ id: 'n1', type: 'control.delay', x: 0, y: 0 }]);
    expect(written).not.toHaveProperty('groups');
  });

  it('rejects a known-wrong edge kind instead of guessing', () => {
    expect(() => parseGraph({
      entry: 'a',
      nodes: [],
      edges: [{ id: 'e', kind: 'flow', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' } }],
    })).toThrow(GraphFormatError);
  });
});
