import { ACTION_SEMANTICS, type GeneratedParameterSemantics } from './action-semantics.generated.js';

/**
 * What a new node of an action starts with. The catalogue says what each parameter starts at and
 * how long a step of a waiting action may take. The editor before the graph put both into a new
 * step; a node that starts empty makes the person type every default before its form will save.
 *
 * Text is left out on purpose: a text default may be written in the interface language by the
 * host — the skeleton a script step begins with is — and the form shows that one for a field the
 * node leaves empty. Writing the catalogue's own words here would replace it with another language.
 */

/** The shapes a default is written as here. Text is the form's; rows and step lists start empty. */
const PREFILLED = new Set(['Number', 'Bool', 'Choice']);

/** A number as the file writes one: digits and a decimal point, nothing else. */
const DECIMAL = /^[+-]?\d+(\.\d+)?$/;

/** The value a parameter starts at, or undefined when the catalogue gives it none. */
function startValue(parameter: GeneratedParameterSemantics): unknown {
  const text = parameter.default.trim();
  if (text.length === 0 || !PREFILLED.has(parameter.shape)) {
    return undefined;
  }

  switch (parameter.shape) {
    case 'Number':
      // A default that is not a plain number is an expression the step works out at run time; it
      // is kept as the text it is rather than turned into a number it never was.
      return DECIMAL.test(text) ? Number(text) : text;
    case 'Bool':
      return text.toLowerCase() === 'true';
    default:
      // Only a default the action really offers: the form picks the first option for anything
      // else, and a new node is not the place to decide which that is.
      return parameter.options.includes(text) ? text : undefined;
  }
}

/** The parameters a new node of the action starts with, as the file writes them. */
export function defaultParams(type: string): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  for (const parameter of ACTION_SEMANTICS[type]?.parameters ?? []) {
    const value = startValue(parameter);
    if (value !== undefined) {
      params[parameter.name] = value;
    }
  }

  return params;
}

/**
 * The settings a new node of the action starts with: the editor policy of asking the person when
 * the step fails, plus the timeout the catalogue suggests. The file's bare StepMeta defaults to
 * Stop, so a node made here must say Ask explicitly or it would silently change that policy.
 */
export function defaultMeta(type: string): Record<string, unknown> {
  const timeout = ACTION_SEMANTICS[type]?.stepTimeoutMs ?? 0;
  return timeout > 0 ? { onError: 'ask', timeoutMs: timeout } : { onError: 'ask' };
}
