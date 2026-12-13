import { ACTION_SEMANTICS, type GeneratedActionSemantics, type GeneratedParameterSemantics } from './action-semantics.generated.js';
import { appliesTo } from './graph-applicability.js';
import type { GraphDocument, GraphNode, GraphPathStep } from './graph-model.js';
import { takesAReturn } from './graph-pins.js';
import { checkEdges, hasCycle, namesResult, runsBefore } from './graph-validation-edges.js';
import {
  GraphProblemCode,
  problem,
  where,
  type GraphProblem,
  type GraphProblemCodeValue,
} from './graph-validation-types.js';

export { GraphProblemCode, type GraphProblem, type GraphProblemCodeValue, namesResult, runsBefore };

const EXEC = 'exec';
const DATA = 'data';
const ERROR = 'error';
const PARAM = 'param:';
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

  checkEdges(graph, byId, problems, path);

  const hasIncoming = new Set(
    graph.edges.filter((edge) => edge.kind === EXEC || edge.kind === ERROR).map((edge) => edge.to.node),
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
