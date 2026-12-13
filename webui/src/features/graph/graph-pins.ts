import { ACTION_SEMANTICS, type GeneratedParameterSemantics } from './action-semantics.generated.js';
import type { GraphEdge, GraphNode } from './graph-model.js';

/**
 * Which parameters of a node carry an input pin, and which may. A pin is where another action's
 * return value arrives. The catalogue decides both: a place, a rectangle, a window rule and a
 * region carry one by default; any other parameter a result of the catalogue could feed may be
 * given one. The host's GraphPins decides the same way from the same catalogue.
 */

/** The facts about a parameter the pin rules read. */
export type PinParameter = Pick<GeneratedParameterSemantics, 'name' | 'shape' | 'picker'>;

const PARAM = 'param:';
const RESULT = 'result:';

/** The shapes that are themselves written as a record, so a record result may flow into them. */
const RECORD_SHAPES = new Set(['Point', 'Rect', 'WindowRule']);

/** A region: a row table the region picker fills, which reads a record the way a rectangle does. */
export function isRegionRow(parameter: PinParameter): boolean {
  return parameter.shape === 'Rows' && parameter.picker === 'Region';
}

/** Whether the parameter carries an input pin without the node asking for one. */
export function hasDefaultPin(parameter: PinParameter): boolean {
  return RECORD_SHAPES.has(parameter.shape) || isRegionRow(parameter);
}

/**
 * Whether a value of this result type may flow into the parameter. Shapes agree, a text and a
 * choice stand in for each other, and a record may flow into the shapes that are themselves
 * written as a record — a point, a rectangle, a window rule and a region — because whether one
 * fits is only known from the fields it carries, and those are read when the macro runs.
 */
export function typesFit(returnType: string, parameter: PinParameter): boolean {
  return returnType === parameter.shape
    || (returnType === 'Text' && parameter.shape === 'Choice')
    || (returnType === 'Choice' && parameter.shape === 'Text')
    || (returnType === 'Record' && (RECORD_SHAPES.has(parameter.shape) || isRegionRow(parameter)));
}

/** Every type a result in the catalogue hands back, whichever action declares it. */
const RETURN_TYPES = [...new Set(
  Object.values(ACTION_SEMANTICS).flatMap((action) => action.returns.map((result) => result.type)),
)];

/** Whether any result of the catalogue could feed the parameter: what a pin may be turned on for. */
export function takesAReturn(parameter: PinParameter): boolean {
  return RETURN_TYPES.some((type) => typesFit(type, parameter));
}

/**
 * Which of a node's inputs carry a pin: the ones the action gives by default, the ones the node
 * turned on, and the ones a data edge already feeds. An edge keeps its pin even when nothing fits
 * it, so a file the validator refuses still opens with its shape intact.
 */
export function pinnedNames(node: GraphNode, edges: readonly GraphEdge[]): Set<string> {
  const action = ACTION_SEMANTICS[node.type];
  const pins = new Set<string>(action?.ports ?? []);
  for (const name of node.pins) {
    pins.add(name);
  }

  for (const edge of edges) {
    if (edge.kind === 'data' && edge.to.node === node.id && edge.to.port.startsWith(PARAM)) {
      pins.add(edge.to.port.slice(PARAM.length));
    }
  }

  return pins;
}

/**
 * The parameters of a node a result may be wired into: the ones its type fits that no edge feeds
 * yet. This is what a wire let go over the card offers; the chosen parameter gets its pin from
 * the edge itself.
 */
export function linkableParameters(sourceType: string, resultKey: string, node: GraphNode,
  edges: readonly GraphEdge[]): GeneratedParameterSemantics[] {
  const result = ACTION_SEMANTICS[sourceType]?.returns.find((candidate) => candidate.key === resultKey);
  if (!result) {
    return [];
  }

  const fed = new Set(edges
    .filter((edge) => edge.kind === 'data' && edge.to.node === node.id && edge.to.port.startsWith(PARAM))
    .map((edge) => edge.to.port.slice(PARAM.length)));
  const ports = new Set(ACTION_SEMANTICS[node.type]?.ports ?? []);
  return (ACTION_SEMANTICS[node.type]?.parameters ?? [])
    .filter((parameter) => ports.has(parameter.name)
      && !fed.has(parameter.name) && typesFit(result.type, parameter));
}

/** The result key a source handle stands for, or empty when the handle is not a result. */
export function resultKeyOf(handle: string | null | undefined): string {
  return handle?.startsWith(RESULT) === true ? handle.slice(RESULT.length) : '';
}
