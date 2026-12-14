import { describe, expect, it } from 'vitest';
import { pointsAt, problemText, problemWords } from '../src/features/graph/graph-problems.js';
import { GraphProblemCode, type GraphProblem } from '../src/features/graph/graph-validation.js';

function problem(overrides: Partial<GraphProblem> & Pick<GraphProblem, 'code'>): GraphProblem {
  return { nodeId: '', edgeId: '', detail: '', path: [], ...overrides };
}

describe('problem wording', () => {
  it('names a node problem by its node and its detail', () => {
    const words = problemWords(problem({
      code: GraphProblemCode.MissingParameter,
      nodeId: 'n1',
      detail: 'ms',
    }));

    expect(words).toEqual({ key: 'Graph.Problem.MissingParameter', args: ['n1', 'ms'] });
  });

  it('names an edge problem by its edge and its detail', () => {
    const words = problemWords(problem({
      code: GraphProblemCode.DataPort,
      edgeId: 'e1',
      detail: 'result:encoded -> param:ms',
    }));

    expect(words).toEqual({ key: 'Graph.Problem.DataPort', args: ['e1', 'result:encoded -> param:ms'] });
  });

  it('leaves a problem with nothing to name unplaced', () => {
    expect(problemWords(problem({ code: GraphProblemCode.EntryMissing })))
      .toEqual({ key: 'Graph.Problem.EntryMissing', args: [] });
    expect(problemWords(problem({ code: GraphProblemCode.Cycle })))
      .toEqual({ key: 'Graph.Problem.Cycle', args: [] });
  });

  it('fills the placeholders of the translated key in order', () => {
    const text = problemText(
      problem({ code: GraphProblemCode.UnknownAction, nodeId: 'n2', detail: 'made.up' }),
      (key) => `${key}: {0} / {1}`,
    );

    expect(text).toBe('Graph.Problem.UnknownAction: n2 / made.up');
  });

  it('knows whether a problem points at something on the canvas', () => {
    expect(pointsAt(problem({ code: GraphProblemCode.NoIncomingExec, nodeId: 'n3' }))).toBe(true);
    expect(pointsAt(problem({ code: GraphProblemCode.DuplicateEdgeId, edgeId: 'e2' }))).toBe(true);
    expect(pointsAt(problem({ code: GraphProblemCode.Cycle }))).toBe(false);
  });
});
