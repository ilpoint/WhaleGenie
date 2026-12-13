import {
  GraphProblemCode,
  type GraphProblem,
  type GraphProblemCodeValue,
} from './graph-validation.js';

/** Which string key words a problem, and what fills its placeholders in order. */
export interface ProblemWords {
  key: string;
  args: string[];
}

/** What a problem names: nothing, a node, an edge, or one of those plus its detail. */
type Shape = 'none' | 'node' | 'edge' | 'nodeDetail' | 'edgeDetail';

const SHAPES: Record<GraphProblemCodeValue, Shape> = {
  [GraphProblemCode.EntryMissing]: 'none',
  [GraphProblemCode.Cycle]: 'none',
  [GraphProblemCode.EntryNotInGraph]: 'node',
  [GraphProblemCode.EntryHasIncoming]: 'node',
  [GraphProblemCode.DuplicateNodeId]: 'node',
  [GraphProblemCode.NoIncomingExec]: 'node',
  [GraphProblemCode.DuplicateEdgeId]: 'edge',
  [GraphProblemCode.UnknownAction]: 'nodeDetail',
  [GraphProblemCode.MissingParameter]: 'nodeDetail',
  [GraphProblemCode.UnknownChildList]: 'nodeDetail',
  [GraphProblemCode.ChildActionNotAllowed]: 'nodeDetail',
  [GraphProblemCode.HiddenAction]: 'nodeDetail',
  [GraphProblemCode.BadOption]: 'nodeDetail',
  [GraphProblemCode.BadNumber]: 'nodeDetail',
  [GraphProblemCode.EdgeEndpointMissing]: 'edgeDetail',
  [GraphProblemCode.ExecPort]: 'edgeDetail',
  [GraphProblemCode.ErrorPort]: 'edgeDetail',
  [GraphProblemCode.ExecOutMultiple]: 'edgeDetail',
  [GraphProblemCode.ErrorEdgeMultiple]: 'edgeDetail',
  [GraphProblemCode.DataPort]: 'edgeDetail',
  [GraphProblemCode.DataSourceOrder]: 'edge',
  [GraphProblemCode.DataSourceUnnamed]: 'nodeDetail',
  [GraphProblemCode.DataTypeMismatch]: 'edgeDetail',
  [GraphProblemCode.DataPortMultiple]: 'edgeDetail',
  [GraphProblemCode.DataEdgeIntoNonPort]: 'edgeDetail',
  [GraphProblemCode.PinNotLinkable]: 'nodeDetail',
  [GraphProblemCode.UnknownEdgeKind]: 'edgeDetail',
};

/**
 * The wording of one problem. Every code has a key of its own; the arguments are the ids and the
 * detail the validator recorded, so the page never has to build a sentence itself.
 */
export function problemWords(problem: GraphProblem): ProblemWords {
  const key = `Graph.Problem.${problem.code}`;
  switch (SHAPES[problem.code]) {
    case 'node':
      return { key, args: [problem.nodeId] };
    case 'edge':
      return { key, args: [problem.edgeId] };
    case 'nodeDetail':
      return { key, args: [problem.nodeId, problem.detail] };
    case 'edgeDetail':
      return { key, args: [problem.edgeId, problem.detail] };
    default:
      return { key, args: [] };
  }
}

/** The sentence a person reads for one problem. */
export function problemText(problem: GraphProblem, translate: (key: string) => string): string {
  const { key, args } = problemWords(problem);
  return args.reduce((text, arg, index) => text.replace(`{${index}}`, arg), translate(key));
}

/** Whether a problem names something the canvas can bring into view. */
export function pointsAt(problem: GraphProblem): boolean {
  return problem.nodeId.length > 0 || problem.edgeId.length > 0;
}
