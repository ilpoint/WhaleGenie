import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTION_SEMANTICS, ACTION_SEMANTICS_SHA256 } from '../src/features/graph/action-semantics.generated.js';
import type { GraphDocument, GraphEdge, GraphNode } from '../src/features/graph/graph-model.js';
import { GraphProblemCode, validateGraph } from '../src/features/graph/graph-validation.js';

function empty(entry: string): GraphDocument {
  return { entry, nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 } };
}

function node(id: string, type = 'control.sequence'): GraphNode {
  return { id, type, title: '', x: 0, y: 0, params: {}, meta: {}, lists: {} };
}

function exec(id: string, from: string, to: string): GraphEdge {
  return {
    id,
    kind: 'exec',
    from: { node: from, port: 'exec-out' },
    to: { node: to, port: 'exec-in' },
  };
}

function codes(graph: GraphDocument): string[] {
  return validateGraph(graph).map((item) => item.code);
}

describe('graph validation', () => {
  it('the generated catalogue matches its source file', () => {
    const raw = readFileSync('../core/src/WhaleGenie.Core/Execution/ActionSemantics.json', 'utf8');
    const hash = createHash('sha256').update(raw).digest('hex');
    expect(ACTION_SEMANTICS_SHA256).toBe(hash);
    expect(Object.keys(ACTION_SEMANTICS).length).toBeGreaterThan(100);
  });

  it('accepts a linear sequence', () => {
    const graph = empty('a');
    graph.nodes = [node('a'), node('b')];
    graph.edges = [exec('e1', 'a', 'b')];
    expect(validateGraph(graph)).toEqual([]);
  });

  it('reports a missing entry and an unknown action', () => {
    const graph = empty('');
    graph.nodes = [node('a', 'does.not.exist')];
    expect(codes(graph)).toContain(GraphProblemCode.EntryMissing);
    expect(codes(graph)).toContain(GraphProblemCode.UnknownAction);
  });

  it('reports a required parameter and lets a data edge supply it', () => {
    const missing = empty('delay');
    missing.nodes = [node('delay', 'control.delay')];
    expect(codes(missing)).toContain(GraphProblemCode.MissingParameter);

    const supplied = empty('repeat');
    supplied.nodes = [
      { ...node('repeat', 'control.repeat'), params: { times: 2, intervalMs: 10 } },
      node('label', 'control.sequence'),
    ];
    supplied.edges = [
      exec('e1', 'repeat', 'label'),
      { id: 'e2', kind: 'data', from: { node: 'repeat', port: 'result:ended' }, to: { node: 'label', port: 'param:label' } },
    ];
    expect(codes(supplied)).not.toContain(GraphProblemCode.MissingParameter);
  });

  it('reports a bad option, an out-of-range number and a type-mismatched data edge', () => {
    const badOption = empty('sw');
    badOption.nodes = [{ ...node('sw', 'control.switch'), params: { switchMode: 'bogus' } }];
    expect(codes(badOption)).toContain(GraphProblemCode.BadOption);

    const badNumber = empty('delay');
    badNumber.nodes = [{ ...node('delay', 'control.delay'), params: { ms: -5 } }];
    expect(codes(badNumber)).toContain(GraphProblemCode.BadNumber);

    const mismatch = empty('repeat');
    mismatch.nodes = [
      { ...node('repeat', 'control.repeat'), params: { times: 2, intervalMs: 10 } },
      node('delay', 'control.delay'),
    ];
    mismatch.edges = [
      exec('e1', 'repeat', 'delay'),
      { id: 'e2', kind: 'data', from: { node: 'repeat', port: 'result:ended' }, to: { node: 'delay', port: 'param:ms' } },
    ];
    expect(codes(mismatch)).toContain(GraphProblemCode.DataPort);
  });

  it('reports unknown child lists and disallowed child actions', () => {
    const unknown = empty('if1');
    const ifNode = { ...node('if1', 'control.if'), params: { condition: 'true' } };
    ifNode.lists['bogus'] = empty('c');
    ifNode.lists['bogus'].nodes = [node('c')];
    unknown.nodes = [ifNode];
    expect(codes(unknown)).toContain(GraphProblemCode.UnknownChildList);

    const disallowed = empty('sw');
    const switchNode = { ...node('sw', 'control.switch'), params: { switchMode: 'value' } };
    switchNode.lists['cases'] = empty('c');
    switchNode.lists['cases'].nodes = [node('c')];
    disallowed.nodes = [switchNode];
    expect(codes(disallowed)).toContain(GraphProblemCode.ChildActionNotAllowed);
  });

  it('reports endpoint, exec-port and cycle problems', () => {
    const missing = empty('a');
    missing.nodes = [node('a')];
    missing.edges = [exec('e1', 'a', 'ghost')];
    expect(codes(missing)).toContain(GraphProblemCode.EdgeEndpointMissing);

    const wrongPort = empty('a');
    wrongPort.nodes = [node('a'), node('b')];
    wrongPort.edges = [{ id: 'e1', kind: 'exec', from: { node: 'a', port: 'result:x' }, to: { node: 'b', port: 'exec-in' } }];
    expect(codes(wrongPort)).toContain(GraphProblemCode.ExecPort);

    const cycle = empty('a');
    cycle.nodes = [node('a'), node('b')];
    cycle.edges = [exec('e1', 'a', 'b'), exec('e2', 'b', 'a')];
    expect(codes(cycle)).toContain(GraphProblemCode.Cycle);
  });
});
