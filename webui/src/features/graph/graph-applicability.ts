import type { GeneratedParameterSemantics } from './action-semantics.generated.js';
import type { GraphNode } from './graph-model.js';

/**
 * Whether a parameter is asked for, given what the node says. A conditional parameter is asked
 * for only while the settings it follows say so — the rule the engine's StepChecks applies before
 * a step runs, and the rule the action form draws by.
 */

/** The answer that stands for "the controlling field holds anything at all". */
const ANY_VALUE = '*';

/** The answer a controlling field holds, as the step reads it. */
function answerOf(node: GraphNode, name: string): string {
  const value = node.params[name];
  if (typeof value === 'string') {
    return value.trim();
  }

  return typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
}

/** Whether an answer is one the parameter applies to: any when none is named, a named one, or anything at all. */
function answers(values: readonly string[], said: string): boolean {
  if (values.length === 0) {
    return true;
  }

  const lowered = said.toLowerCase();
  return values.some((value) => value.toLowerCase() === lowered)
    || (said.length > 0 && values.includes(ANY_VALUE));
}

export function appliesTo(parameter: GeneratedParameterSemantics, node: GraphNode): boolean {
  if (!parameter.conditional || parameter.appliesWhen.length === 0) {
    return true;
  }

  return answers(parameter.appliesWhenValues, answerOf(node, parameter.appliesWhen))
    && (parameter.appliesWhenAlso.length === 0
      || answers(parameter.appliesWhenAlsoValues, answerOf(node, parameter.appliesWhenAlso)));
}
