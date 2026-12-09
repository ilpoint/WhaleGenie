import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import type { GraphDocument, GraphNode } from './graph-model.js';
import { updateParams } from './graph-commands.js';

/**
 * The data a parameter panel shows for one node. A parameter fed by a data edge is read-only here:
 * its value comes from the upstream result, not from the local box.
 */
export interface ParamField {
  name: string;
  shape: string;
  required: boolean;
  options: readonly string[];
  connected: boolean;
  value: unknown;
}

export class ConnectedParamError extends Error {
  constructor(name: string) {
    super(`parameter is fed by a data edge: ${name}`);
    this.name = 'ConnectedParamError';
  }
}

/** A child list or a row declaration is not a value: a text box would write something wrong into it. */
const STRUCTURED = new Set(['Steps', 'Rows']);

export function parameterFields(document: GraphDocument, nodeId: string): ParamField[] {
  const node = document.nodes.find((candidate) => candidate.id === nodeId);
  if (!node) {
    return [];
  }

  const action = ACTION_SEMANTICS[node.type];
  if (!action) {
    return [];
  }

  const connected = new Set(
    document.edges
      .filter((edge) => edge.kind === 'data' && edge.to.node === nodeId)
      .map((edge) => (edge.to.port.startsWith('param:') ? edge.to.port.slice('param:'.length) : edge.to.port)),
  );

  return action.parameters
    .filter((parameter) => !STRUCTURED.has(parameter.shape))
    .map((parameter) => ({
      name: parameter.name,
      shape: parameter.shape,
      required: parameter.required,
      options: parameter.options,
      connected: connected.has(parameter.name),
      value: node.params[parameter.name],
    }));
}

/** Applies edited values; a connected parameter is refused instead of silently shadowed. */
export function editNodeParams(
  document: GraphDocument,
  nodeId: string,
  values: Record<string, unknown>,
): GraphDocument {
  const fields = new Map(parameterFields(document, nodeId).map((field) => [field.name, field]));
  for (const name of Object.keys(values)) {
    if (fields.get(name)?.connected) {
      throw new ConnectedParamError(name);
    }
  }

  return updateParams(document, nodeId, values);
}

export function nodeById(document: GraphDocument, nodeId: string): GraphNode | undefined {
  return document.nodes.find((node) => node.id === nodeId);
}
