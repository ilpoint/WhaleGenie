import type { GraphPathStep } from './graph-model.js';

/** The names a graph problem is known by; the save and run gates agree on them. */
export const GraphProblemCode = {
  EntryMissing: 'EntryMissing',
  EntryNotInGraph: 'EntryNotInGraph',
  EntryHasIncoming: 'EntryHasIncoming',
  DuplicateNodeId: 'DuplicateNodeId',
  DuplicateEdgeId: 'DuplicateEdgeId',
  UnknownAction: 'UnknownAction',
  MissingParameter: 'MissingParameter',
  UnknownChildList: 'UnknownChildList',
  ChildActionNotAllowed: 'ChildActionNotAllowed',
  HiddenAction: 'HiddenAction',
  EdgeEndpointMissing: 'EdgeEndpointMissing',
  ExecPort: 'ExecPort',
  ErrorPort: 'ErrorPort',
  ExecOutMultiple: 'ExecOutMultiple',
  ErrorEdgeMultiple: 'ErrorEdgeMultiple',
  DataPort: 'DataPort',
  UnknownEdgeKind: 'UnknownEdgeKind',
  NoIncomingExec: 'NoIncomingExec',
  Cycle: 'Cycle',
  BadOption: 'BadOption',
  BadNumber: 'BadNumber',
  DataSourceOrder: 'DataSourceOrder',
  DataSourceUnnamed: 'DataSourceUnnamed',
  DataTypeMismatch: 'DataTypeMismatch',
  DataPortMultiple: 'DataPortMultiple',
  DataEdgeIntoNonPort: 'DataEdgeIntoNonPort',
  PinNotLinkable: 'PinNotLinkable',
} as const;

export type GraphProblemCodeValue = typeof GraphProblemCode[keyof typeof GraphProblemCode];

export interface GraphProblem {
  code: GraphProblemCodeValue;
  nodeId: string;
  edgeId: string;
  detail: string;
  /** The child lists to walk into before the node or edge is on the canvas; empty at the top level. */
  path: GraphPathStep[];
}

export function problem(code: GraphProblemCodeValue, values: Partial<GraphProblem> = {}): GraphProblem {
  return { code, nodeId: '', edgeId: '', detail: '', path: [], ...values };
}

/** Where a graph sits, as the words a problem carries: `graph/n1/then`. */
export function where(path: readonly GraphPathStep[]): string {
  return ['graph', ...path.flatMap((step) => [step.nodeId, step.list])].join('/');
}