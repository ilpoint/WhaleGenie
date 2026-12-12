import { ACTION_SEMANTICS, type GeneratedActionSemantics, type GeneratedParameterSemantics } from './action-semantics.generated.js';
import { appliesTo } from './graph-applicability.js';
import type { GraphDocument, GraphEdge, GraphNode, GraphPathStep } from './graph-model.js';
import { takesAReturn, typesFit } from './graph-pins.js';

/**
 * The browser-side counterpart of GraphValidator: same rules, same names. It is a UX gate; the
 * C# validator remains the authority before a save or a run.
 */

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

const EXEC = 'exec';
const DATA = 'data';
const EXEC_IN = 'exec-in';
const EXEC_OUT = 'exec-out';
const PARAM = 'param:';
const RESULT = 'result:';
const SEQUENCE = 'control.sequence';

/** The range a number field gets from its unit when the catalogue gives no narrower one. */
export function unitBounds(unit: string | null): { min: number; max: number } {
  switch (unit) {
    case 'Pixels':
      return { min: -100_000, max: 100_000 };
    case 'Percent':
      return { min: 0, max: 100 };
    case 'Axis':
      return { min: -100, max: 100 };
    case 'Milliseconds':
      return { min: 0, max: 165_600_000 };
    case 'Integer':
      return { min: -1_000_000, max: 1_000_000 };
    default:
      return { min: 0, max: 1_000_000 };
  }
}

/**
 * A value may flow from a result to a parameter only when their shapes agree; `typesFit` in
 * graph-pins.ts holds the rule, the same one the host's GraphPins applies.
 */
export function validateGraph(graph: GraphDocument): GraphProblem[] {
  const problems: GraphProblem[] = [];
  walk(graph, [], problems, []);
  return problems;
}

function problem(code: GraphProblemCodeValue, values: Partial<GraphProblem> = {}): GraphProblem {
  return { code, nodeId: '', edgeId: '', detail: '', path: [], ...values };
}

/** Where a graph sits, as the words a problem carries: `graph/n1/then`. */
function where(path: readonly GraphPathStep[]): string {
  return ['graph', ...path.flatMap((step) => [step.nodeId, step.list])].join('/');
}

function walk(
  graph: GraphDocument,
  path: GraphPathStep[],
  problems: GraphProblem[],
  named: readonly string[],
): void {
  const byId = new Map<string, GraphNode>();
  for (const node of graph.nodes) {
    if (byId.has(node.id)) {
      problems.push(problem(GraphProblemCode.DuplicateNodeId, { nodeId: node.id, detail: where(path), path }));
    } else {
      byId.set(node.id, node);
    }
  }

  if (graph.entry.length === 0) {
    problems.push(problem(GraphProblemCode.EntryMissing, { detail: where(path), path }));
  } else if (!byId.has(graph.entry)) {
    problems.push(problem(GraphProblemCode.EntryNotInGraph, {
      nodeId: graph.entry, detail: where(path), path,
    }));
  }

  const edgeIds = new Set<string>();
  const fedParameters = new Set<string>();
  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) {
      problems.push(problem(GraphProblemCode.DuplicateEdgeId, { edgeId: edge.id, detail: where(path), path }));
    }

    edgeIds.add(edge.id);
    // A parameter has one source: a second link into it would leave which value arrives to chance.
    if (edge.kind === DATA) {
      const target = `${edge.to.node}\0${edge.to.port}`;
      if (fedParameters.has(target)) {
        problems.push(problem(GraphProblemCode.DataPortMultiple, {
          edgeId: edge.id,
          detail: `${edge.to.node} -> ${edge.to.port}`,
          path,
        }));
      }

      fedParameters.add(target);
    }

    checkEdge(edge, byId, graph, problems, path);
  }

  const hasIncoming = new Set(
    graph.edges.filter((edge) => edge.kind === EXEC).map((edge) => edge.to.node),
  );
  if (graph.entry.length > 0 && hasIncoming.has(graph.entry)) {
    problems.push(problem(GraphProblemCode.EntryHasIncoming, {
      nodeId: graph.entry, detail: where(path), path,
    }));
  }

  const dataTargets = new Set(
    graph.edges.filter((edge) => edge.kind === DATA).map((edge) => `${edge.to.node}\0${edge.to.port}`),
  );

  for (const [id, node] of byId) {
    if (id !== graph.entry && !hasIncoming.has(id)) {
      problems.push(problem(GraphProblemCode.NoIncomingExec, { nodeId: id, detail: where(path), path }));
    }

    checkNode(node, dataTargets, problems, path, named);
  }

  if (hasCycle(graph, byId)) {
    problems.push(problem(GraphProblemCode.Cycle, { detail: where(path), path }));
  }
}

function checkNode(
  node: GraphNode,
  dataTargets: Set<string>,
  problems: GraphProblem[],
  path: GraphPathStep[],
  named: readonly string[],
): void {
  const action = ACTION_SEMANTICS[node.type];
  if (!action) {
    problems.push(problem(GraphProblemCode.UnknownAction, { nodeId: node.id, detail: node.type, path }));
    return;
  }

  checkHiddenAction(node, action, named, problems, path);
  checkPins(node, action, problems, path);

  for (const parameter of action.parameters) {
    if (!parameter.required || !appliesTo(parameter, node) || !mustBeSupplied(parameter)) {
      continue;
    }

    const supplied = Object.hasOwn(node.params, parameter.name)
      || dataTargets.has(`${node.id}\0${PARAM}${parameter.name}`);
    if (!supplied) {
      problems.push(problem(GraphProblemCode.MissingParameter, {
        nodeId: node.id, detail: parameter.name, path,
      }));
    }
  }

  checkParameterValues(node, action, problems, path);

  const lists = new Map(
    action.parameters.filter((parameter) => parameter.shape === 'Steps').map((parameter) => [parameter.name, parameter]),
  );
  for (const [name, child] of Object.entries(node.lists)) {
    const list = lists.get(name);
    if (!list) {
      problems.push(problem(GraphProblemCode.UnknownChildList, { nodeId: node.id, detail: name, path }));
    } else if (list.children.length > 0) {
      for (const childNode of child.nodes) {
        if (!list.children.includes(childNode.type)) {
          problems.push(problem(GraphProblemCode.ChildActionNotAllowed, {
            nodeId: childNode.id,
            detail: `${name}:${childNode.type}`,
            path,
          }));
        }
      }
    }

    walk(child, [...path, { nodeId: node.id, list: name }], problems, list?.children ?? []);
  }
}

/**
 * Whether a node has to write the parameter down for the graph to run. A parameter the catalogue
 * answers for it — it starts with a default, or an empty cell means something — runs on that
 * answer, so leaving it out is no gap: this is the engine's own rule in
 * ActionParameterSemantics.MissingValue. A row table is still asked for, since a table nobody
 * filled is a step with nothing to look for; a switch and a list of steps are never asked for.
 * The host's GraphValidator decides the same way from the same catalogue.
 */
function mustBeSupplied(parameter: GeneratedParameterSemantics): boolean {
  return parameter.default.length === 0
    && parameter.emptyMeans === null
    && parameter.shape !== 'Bool'
    && parameter.shape !== 'Steps';
}

/**
 * A pin the node turned on has to be on a parameter some result of the catalogue could feed.
 */
function checkPins(
  node: GraphNode,
  action: GeneratedActionSemantics,
  problems: GraphProblem[],
  path: GraphPathStep[],
): void {
  for (const name of node.pins) {
    const parameter = action.parameters.find((candidate) => candidate.name === name);
    if (!parameter || !takesAReturn(parameter)) {
      problems.push(problem(GraphProblemCode.PinNotLinkable, { nodeId: node.id, detail: name, path }));
    }
  }
}

/**
 * A hidden action stands only where a child list names it; the grouping container the editor writes
 * is the one exception. A list that names its children already says so through ChildActionNotAllowed,
 * so this is for the lists that name none and for the graph itself.
 */
function checkHiddenAction(
  node: GraphNode,
  action: GeneratedActionSemantics,
  named: readonly string[],
  problems: GraphProblem[],
  path: GraphPathStep[],
): void {
  if (action.hidden && named.length === 0 && node.type !== SEQUENCE) {
    problems.push(problem(GraphProblemCode.HiddenAction, { nodeId: node.id, detail: node.type, path }));
  }
}

function checkParameterValues(
  node: GraphNode,
  action: GeneratedActionSemantics,
  problems: GraphProblem[],
  path: GraphPathStep[],
): void {
  for (const parameter of action.parameters) {
    if (!Object.hasOwn(node.params, parameter.name)) {
      continue;
    }

    const value = node.params[parameter.name];
    if (parameter.options.length > 0
      && !parameter.allowsUnknownOption
      && typeof value === 'string'
      && !parameter.options.includes(value)) {
      problems.push(problem(GraphProblemCode.BadOption, {
        nodeId: node.id, detail: parameter.name, path,
      }));
    }

    if (parameter.shape === 'Number' && typeof value === 'number') {
      const bounds = unitBounds(parameter.unit);
      const minimum = parameter.minimum ?? bounds.min;
      const maximum = parameter.maximum ?? bounds.max;
      if (value < minimum || value > maximum) {
        problems.push(problem(GraphProblemCode.BadNumber, {
          nodeId: node.id, detail: parameter.name, path,
        }));
      }
    }
  }
}

function checkEdge(
  edge: GraphEdge,
  byId: Map<string, GraphNode>,
  graph: GraphDocument,
  problems: GraphProblem[],
  path: GraphPathStep[],
): void {
  if (!byId.has(edge.from.node) || !byId.has(edge.to.node)) {
    problems.push(problem(GraphProblemCode.EdgeEndpointMissing, {
      edgeId: edge.id,
      detail: `${edge.from.node} -> ${edge.to.node}`,
      path,
    }));
    return;
  }

  if (edge.kind === EXEC) {
    checkExecEdge(edge, problems, path);
    return;
  }

  if (edge.kind === DATA) {
    checkDataEdge(edge, byId, graph, problems, path);
    return;
  }

  problems.push(problem(GraphProblemCode.UnknownEdgeKind, { edgeId: edge.id, detail: edge.kind, path }));
}

function checkExecEdge(edge: GraphEdge, problems: GraphProblem[], path: GraphPathStep[]): void {
  if (edge.from.port !== EXEC_OUT || edge.to.port !== EXEC_IN) {
    problems.push(problem(GraphProblemCode.ExecPort, {
      edgeId: edge.id,
      detail: `${edge.from.port} -> ${edge.to.port}`,
      path,
    }));
  }
}

function checkDataEdge(
  edge: GraphEdge,
  byId: Map<string, GraphNode>,
  graph: GraphDocument,
  problems: GraphProblem[],
  path: GraphPathStep[],
): void {
  if (!edge.from.port.startsWith(RESULT) || !edge.to.port.startsWith(PARAM)) {
    problems.push(problem(GraphProblemCode.DataPort, {
      edgeId: edge.id,
      detail: `${edge.from.port} -> ${edge.to.port}`,
      path,
    }));
    return;
  }

  const sourceNode = byId.get(edge.from.node);
  const sourceAction = ACTION_SEMANTICS[sourceNode?.type ?? ''];
  const targetAction = ACTION_SEMANTICS[byId.get(edge.to.node)?.type ?? ''];
  const resultKey = edge.from.port.slice(RESULT.length);
  const parameterName = edge.to.port.slice(PARAM.length);
  const sourceReturn = sourceAction?.returns.find((result) =>
    result.key.toLowerCase() === resultKey.toLowerCase());
  const targetParameter = targetAction?.parameters.find((parameter) =>
    parameter.name === parameterName);
  if (sourceReturn === undefined || targetParameter === undefined) {
    problems.push(problem(GraphProblemCode.DataPort, {
      edgeId: edge.id,
      detail: `${edge.from.port} -> ${edge.to.port}`,
      path,
    }));
    return;
  }

  // A data edge does not order anything, so the upstream has to be reached by execution edges
  // first; otherwise the downstream reads a value nothing has written yet.
  if (!runsBefore(graph, edge.from.node, edge.to.node)) {
    problems.push(problem(GraphProblemCode.DataSourceOrder, {
      edgeId: edge.id,
      detail: `${edge.from.node} -> ${edge.to.node}`,
      path,
    }));
  }

  // The upstream has to say where the result goes: without a name there is nothing to read.
  if (sourceNode !== undefined && !namesResult(sourceNode, resultKey)) {
    problems.push(problem(GraphProblemCode.DataSourceUnnamed, {
      nodeId: sourceNode.id,
      edgeId: edge.id,
      detail: resultKey,
      path,
    }));
  }

  if (!typesFit(sourceReturn.type, targetParameter)) {
    problems.push(problem(GraphProblemCode.DataTypeMismatch, {
      edgeId: edge.id,
      detail: `${sourceReturn.type} -> ${targetParameter.shape}`,
      path,
    }));
  }
}

/** Whether execution edges lead from one node to the other. The node form offers the same. */
export function runsBefore(graph: GraphDocument, from: string, to: string): boolean {
  const seen = new Set<string>([from]);
  const queue = [from];
  while (queue.length > 0) {
    const current = queue.shift() as string;
    for (const edge of graph.edges) {
      if (edge.kind !== EXEC || edge.from.node !== current || seen.has(edge.to.node)) {
        continue;
      }

      if (edge.to.node === to) {
        return true;
      }

      seen.add(edge.to.node);
      queue.push(edge.to.node);
    }
  }

  return false;
}

/** Whether the node's own return rows name where that result goes. The node form offers the same. */
export function namesResult(node: GraphNode, key: string): boolean {
  const rows = node.params['returns'];
  if (!Array.isArray(rows)) {
    return false;
  }

  return rows.some((row) => {
    const record = row as { key?: unknown; name?: unknown };
    return typeof record.name === 'string' && record.name.length > 0
      && typeof record.key === 'string'
      && record.key.toLowerCase() === key.toLowerCase();
  });
}

function hasCycle(graph: GraphDocument, byId: Map<string, GraphNode>): boolean {
  const outgoing = new Map<string, string[]>();
  for (const id of byId.keys()) {
    outgoing.set(id, []);
  }

  // Only execution edges order the run, so only they can make an order impossible.
  for (const edge of graph.edges) {
    if (edge.kind !== EXEC) {
      continue;
    }

    if (outgoing.has(edge.from.node) && byId.has(edge.to.node)) {
      outgoing.get(edge.from.node)?.push(edge.to.node);
    }
  }

  const state = new Map<string, number>();
  const visit = (id: string): boolean => {
    const current = state.get(id) ?? 0;
    if (current === 1) {
      return true;
    }

    if (current === 2) {
      return false;
    }

    state.set(id, 1);
    for (const next of outgoing.get(id) ?? []) {
      if (visit(next)) {
        return true;
      }
    }

    state.set(id, 2);
    return false;
  };

  return [...byId.keys()].some(visit);
}
