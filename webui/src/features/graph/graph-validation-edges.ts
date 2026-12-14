import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import type { GraphDocument, GraphEdge, GraphNode, GraphPathStep } from './graph-model.js';
import { typesFit } from './graph-pins.js';
import { GraphProblemCode, problem, where, type GraphProblem } from './graph-validation-types.js';

const EXEC = 'exec';
const DATA = 'data';
const ERROR = 'error';
const EXEC_IN = 'exec-in';
const EXEC_OUT = 'exec-out';
const ERROR_OUT = 'error-out';
const PARAM = 'param:';
const RESULT = 'result:';

/** The edge-side rules shared by the page's save gate and the node form. */
export function checkEdges(
  graph: GraphDocument,
  byId: Map<string, GraphNode>,
  problems: GraphProblem[],
  path: GraphPathStep[],
): void {
  const edgeIds = new Set<string>();
  const fedParameters = new Set<string>();
  const execSources = new Set<string>();
  const errorSources = new Set<string>();
  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) {
      problems.push(problem(GraphProblemCode.DuplicateEdgeId, { edgeId: edge.id, detail: where(path), path }));
    }

    edgeIds.add(edge.id);
    if (edge.kind === EXEC && !execSources.has(edge.from.node)) {
      execSources.add(edge.from.node);
    } else if (edge.kind === EXEC) {
      problems.push(problem(GraphProblemCode.ExecOutMultiple, {
        edgeId: edge.id, detail: edge.from.node, path,
      }));
    }

    if (edge.kind === ERROR && !errorSources.has(edge.from.node)) {
      errorSources.add(edge.from.node);
    } else if (edge.kind === ERROR) {
      problems.push(problem(GraphProblemCode.ErrorEdgeMultiple, {
        edgeId: edge.id, detail: edge.from.node, path,
      }));
    }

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

  if (edge.kind === ERROR) {
    checkErrorEdge(edge, problems, path);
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

function checkErrorEdge(edge: GraphEdge, problems: GraphProblem[], path: GraphPathStep[]): void {
  if (edge.from.port !== ERROR_OUT || edge.to.port !== EXEC_IN) {
    problems.push(problem(GraphProblemCode.ErrorPort, {
      edgeId: edge.id,
      detail: `${edge.from.port} -> ${edge.to.port}`,
      path,
    }));
  }
}

// eslint-disable-next-line complexity -- one branch per data-edge rule, kept together for reading.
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

  // A data edge does not order anything, so the upstream has to be reached by control edges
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

  if (!targetAction?.ports.includes(parameterName)) {
    problems.push(problem(GraphProblemCode.DataEdgeIntoNonPort, {
      edgeId: edge.id,
      detail: parameterName,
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

/** Whether normal or error edges lead from one node to the other. The node form offers the same. */
export function runsBefore(graph: GraphDocument, from: string, to: string): boolean {
  const seen = new Set<string>([from]);
  const queue = [from];
  while (queue.length > 0) {
    const current = queue.shift() as string;
    for (const edge of graph.edges) {
      if ((edge.kind !== EXEC && edge.kind !== ERROR) || edge.from.node !== current || seen.has(edge.to.node)) {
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

export function hasCycle(graph: GraphDocument, byId: Map<string, GraphNode>): boolean {
  const outgoing = new Map<string, string[]>();
  for (const id of byId.keys()) {
    outgoing.set(id, []);
  }

  // Normal and error edges both move the one token, so either kind can make an order impossible.
  for (const edge of graph.edges) {
    if (edge.kind !== EXEC && edge.kind !== ERROR) {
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