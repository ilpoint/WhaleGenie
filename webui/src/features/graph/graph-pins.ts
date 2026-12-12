import { ACTION_SEMANTICS, type GeneratedParameterSemantics } from './action-semantics.generated.js';

/**
 * Which parameters of a node carry an input pin, and which may. A pin is where another action's
 * return value arrives. The catalogue decides both: a place, a rectangle, a window rule and a
 * region carry one by default; any other parameter a result of the catalogue could feed may be
 * given one. The host's GraphPins decides the same way from the same catalogue.
 */

/** The facts about a parameter the pin rules read. */
export type PinParameter = Pick<GeneratedParameterSemantics, 'name' | 'shape' | 'picker'>;

/** The shapes that are themselves written as a record, so a record result may flow into them. */
const RECORD_SHAPES = new Set(['Point', 'Rect', 'WindowRule']);

/** A region: a row table the region picker fills, which reads a record the way a rectangle does. */
function isRegion(parameter: PinParameter): boolean {
  return parameter.shape === 'Rows' && parameter.picker === 'Region';
}

/** Whether the parameter carries an input pin without the node asking for one. */
export function hasDefaultPin(parameter: PinParameter): boolean {
  return RECORD_SHAPES.has(parameter.shape) || isRegion(parameter);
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
    || (returnType === 'Record' && (RECORD_SHAPES.has(parameter.shape) || isRegion(parameter)));
}

/** Every type a result in the catalogue hands back, whichever action declares it. */
const RETURN_TYPES = [...new Set(
  Object.values(ACTION_SEMANTICS).flatMap((action) => action.returns.map((result) => result.type)),
)];

/** Whether any result of the catalogue could feed the parameter: what a pin may be turned on for. */
export function takesAReturn(parameter: PinParameter): boolean {
  return RETURN_TYPES.some((type) => typesFit(type, parameter));
}
