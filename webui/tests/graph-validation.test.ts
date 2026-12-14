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
  return { id, type, title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists: {} };
}

function exec(id: string, from: string, to: string): GraphEdge {
  return {
    id,
    kind: 'exec',
    from: { node: from, port: 'exec-out' },
    to: { node: to, port: 'exec-in' },
  };
}

function error(id: string, from: string, to: string): GraphEdge {
  return {
    id,
    kind: 'error',
    from: { node: from, port: 'error-out' },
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

  it('accepts an error edge and reports duplicate error or normal outputs', () => {
    const routed = empty('a');
    routed.nodes = [node('a'), node('b'), node('handler')];
    routed.edges = [exec('e1', 'a', 'b'), error('err', 'a', 'handler'), exec('e2', 'handler', 'b')];
    expect(validateGraph(routed)).toEqual([]);

    const twoErrors = empty('a');
    twoErrors.nodes = [node('a'), node('one'), node('two')];
    twoErrors.edges = [error('e1', 'a', 'one'), error('e2', 'a', 'two')];
    expect(codes(twoErrors)).toContain(GraphProblemCode.ErrorEdgeMultiple);

    const twoNormal = empty('a');
    twoNormal.nodes = [node('a'), node('b'), node('c')];
    twoNormal.edges = [exec('e1', 'a', 'b'), exec('e2', 'a', 'c')];
    expect(codes(twoNormal)).toContain(GraphProblemCode.ExecOutMultiple);
  });

  it('reports an error edge with a normal port and a cycle through an error edge', () => {
    const badPort = empty('a');
    badPort.nodes = [node('a'), node('handler')];
    badPort.edges = [{
      id: 'err', kind: 'error',
      from: { node: 'a', port: 'exec-out' }, to: { node: 'handler', port: 'exec-in' },
    }];
    expect(codes(badPort)).toContain(GraphProblemCode.ErrorPort);

    const cycle = empty('a');
    cycle.nodes = [node('a'), node('b')];
    cycle.edges = [exec('e1', 'a', 'b'), error('err', 'b', 'a')];
    expect(codes(cycle)).toContain(GraphProblemCode.Cycle);
  });

  it('reports a missing entry and an unknown action', () => {
    const graph = empty('');
    graph.nodes = [node('a', 'does.not.exist')];
    expect(codes(graph)).toContain(GraphProblemCode.EntryMissing);
    expect(codes(graph)).toContain(GraphProblemCode.UnknownAction);
  });

  it('reports a required parameter and lets a data edge supply it', () => {
    const missing = empty('press');
    missing.nodes = [node('press', 'input.keyPress')];
    expect(codes(missing)).toContain(GraphProblemCode.MissingParameter);

    const supplied = empty('encode');
    supplied.nodes = [encode('encode'), node('press', 'input.keyPress')];
    supplied.edges = [
      exec('e1', 'encode', 'press'),
      data('d1', 'encode', 'result:encoded', 'press', 'param:key'),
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
    expect(codes(mismatch)).toContain(GraphProblemCode.DataTypeMismatch);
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

  it('lets a hidden action stand only where a child list names it', () => {
    const hidden = { ...node('c1', 'control.case'), params: { values: '1' } };

    const nested = empty('if1');
    const ifNode = { ...node('if1', 'control.if'), params: { condition: 'true' } };
    ifNode.lists['then'] = empty('c1');
    ifNode.lists['then'].nodes = [hidden];
    nested.nodes = [ifNode];
    expect(codes(nested)).toContain(GraphProblemCode.HiddenAction);

    const loose = empty('c1');
    loose.nodes = [hidden];
    expect(codes(loose)).toContain(GraphProblemCode.HiddenAction);

    const named = empty('sw');
    const switchNode = { ...node('sw', 'control.switch'), params: { switchMode: 'value' } };
    switchNode.lists['cases'] = empty('c1');
    switchNode.lists['cases'].nodes = [hidden];
    named.nodes = [switchNode];
    expect(codes(named)).not.toContain(GraphProblemCode.HiddenAction);

    const grouped = empty('a');
    grouped.nodes = [node('a')];
    expect(codes(grouped)).not.toContain(GraphProblemCode.HiddenAction);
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

  it('a data edge back to an earlier node is not a cycle but is out of order', () => {
    const graph = empty('a');
    graph.nodes = [encode('a'), encode('b')];
    graph.edges = [exec('e1', 'a', 'b'), data('d1', 'b', 'result:encoded', 'a', 'param:dataText')];

    const found = codes(graph);
    expect(found).not.toContain(GraphProblemCode.Cycle);
    expect(found).toContain(GraphProblemCode.DataSourceOrder);
  });

  it('a data edge from a branch that does not run first is reported', () => {
    const graph = empty('a');
    graph.nodes = [encode('a'), encode('b'), encode('c')];
    graph.edges = [
      exec('e1', 'a', 'b'),
      exec('e2', 'a', 'c'),
      data('d1', 'c', 'result:encoded', 'b', 'param:dataText'),
    ];

    expect(codes(graph)).toContain(GraphProblemCode.DataSourceOrder);
  });

  it('a data edge reading a result the upstream does not name is reported', () => {
    const graph = empty('a');
    graph.nodes = [encode('a', false), encode('b')];
    graph.edges = [exec('e1', 'a', 'b'), data('d1', 'a', 'result:encoded', 'b', 'param:dataText')];

    expect(codes(graph)).toContain(GraphProblemCode.DataSourceUnnamed);
  });

  it('a data edge between shapes that do not fit is reported', () => {
    const graph = empty('a');
    const delay = node('b', 'control.delay');
    delay.params = { ms: 1 };
    graph.nodes = [encode('a'), delay];
    graph.edges = [exec('e1', 'a', 'b'), data('d1', 'a', 'result:encoded', 'b', 'param:ms')];

    expect(codes(graph)).toContain(GraphProblemCode.DataTypeMismatch);
  });

  it('a named result of a fitting shape that runs first passes', () => {
    const graph = empty('a');
    graph.nodes = [encode('a'), encode('b')];
    graph.edges = [exec('e1', 'a', 'b'), data('d1', 'a', 'result:encoded', 'b', 'param:dataText')];

    expect(validateGraph(graph)).toEqual([]);
  });

  it('a record result flows into a point, a rectangle, a window rule and a region', () => {
    const fitting: [string, string][] = [
      ['input.mouseMove', 'place'], ['window.move', 'rect'], ['process.waitFor', 'window'],
      ['vision.findImage', 'region'],
    ];
    for (const [type, parameter] of fitting) {
      const graph = empty('a');
      graph.nodes = [record('a'), node('b', type)];
      graph.edges = [exec('e1', 'a', 'b'), data('d1', 'a', 'result:program', 'b', `param:${parameter}`)];

      expect(codes(graph)).not.toContain(GraphProblemCode.DataTypeMismatch);
    }
  });

  it('a record result does not flow into a number, a text or another row table', () => {
    const wrong: [string, string][] = [
      ['control.delay', 'ms'], ['control.note', 'note'], ['vision.findImage', 'images'],
    ];
    for (const [type, parameter] of wrong) {
      const graph = empty('a');
      graph.nodes = [record('a'), node('b', type)];
      graph.edges = [exec('e1', 'a', 'b'), data('d1', 'a', 'result:program', 'b', `param:${parameter}`)];

      expect(codes(graph)).toContain(GraphProblemCode.DataTypeMismatch);
    }
  });

  it('a pin on a parameter a result could feed passes', () => {
    const graph = empty('a');
    const start = node('a');
    start.pins = ['label'];
    graph.nodes = [start];

    expect(codes(graph)).not.toContain(GraphProblemCode.PinNotLinkable);
  });

  it('a pin on a parameter no result could feed is reported', () => {
    const graph = empty('a');
    const start = node('a');
    start.pins = ['steps'];
    graph.nodes = [start];

    const found = validateGraph(graph).find((problem) => problem.code === GraphProblemCode.PinNotLinkable);
    expect(found?.nodeId).toBe('a');
    expect(found?.detail).toBe('steps');
  });

  it('a pin on a parameter the action does not have is reported', () => {
    const graph = empty('a');
    const start = node('a');
    start.pins = ['nope'];
    graph.nodes = [start];

    expect(codes(graph)).toContain(GraphProblemCode.PinNotLinkable);
  });

  it('two data edges into one parameter are reported on the second edge', () => {
    const graph = empty('a');
    const delay = node('c', 'control.delay');
    delay.params = { ms: 1 };
    graph.nodes = [encode('a'), encode('b'), delay];
    graph.edges = [
      exec('e1', 'a', 'c'),
      exec('e2', 'b', 'c'),
      data('d1', 'a', 'result:encoded', 'c', 'param:ms'),
      data('d2', 'b', 'result:encoded', 'c', 'param:ms'),
    ];

    const found = validateGraph(graph).filter((problem) => problem.code === GraphProblemCode.DataPortMultiple);
    expect(found.map((problem) => problem.edgeId)).toEqual(['d2']);
  });

  it('a problem inside a child list names the lists to walk into', () => {
    const graph = empty('if1');
    const branch = node('if1', 'control.if');
    branch.params = { condition: 'true' };
    branch.lists['then'] = empty('');
    graph.nodes = [branch, node('b')];

    const found = validateGraph(graph).find((problem) => problem.detail === 'graph/if1/then');

    expect(found?.code).toBe(GraphProblemCode.EntryMissing);
    expect(found?.path).toEqual([{ nodeId: 'if1', list: 'then' }]);
    expect(validateGraph(graph).find((problem) => problem.detail === 'graph')?.path).toEqual([]);
  });
});

function encode(id: string, named = true): GraphNode {
  const params: Record<string, unknown> = { dataText: 'x' };
  if (named) {
    params['returns'] = [{ key: 'encoded', name: 'b64' }];
  }

  return { id, type: 'data.base64Encode', title: '', x: 0, y: 0, params, meta: {}, pins: [], lists: {} };
}

function data(id: string, from: string, fromPort: string, to: string, toPort: string): GraphEdge {
  return { id, kind: 'data', from: { node: from, port: fromPort }, to: { node: to, port: toPort } };
}

/** A node whose named result is a record: the shape a point, a rectangle and a window rule take. */
function record(id: string): GraphNode {
  return {
    id,
    type: 'process.start',
    title: '',
    x: 0,
    y: 0,
    params: { returns: [{ key: 'program', name: 'program' }] },
    meta: {},
    pins: [],
    lists: {},
  };
}
