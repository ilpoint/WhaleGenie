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
  /** True when the shared value window can edit this field: it holds one whole value. */
  valued: boolean;
  /** The desktop picker this field offers, when one can be put up for a whole value. */
  picker?: ParamPicker;
  /** Set on a child list of a container: it is opened as a graph of its own, not edited here. */
  child?: true;
  /** Set on the rows that name a node's results: they are edited as rows, not as a text box. */
  rows?: 'returns';
  /** The result keys the node can hand back, for those rows. */
  resultKeys?: readonly string[];
  /** Set on every other row table: the columns the action declares, edited one row at a time. */
  columns?: readonly ParamColumn[];
}

/** One column of a row table, as the catalogue declares it. */
export interface ParamColumn {
  name: string;
  role: string;
  required: boolean;
}

export class ConnectedParamError extends Error {
  constructor(name: string) {
    super(`parameter is fed by a data edge: ${name}`);
    this.name = 'ConnectedParamError';
  }
}

/** The rows that say where a node's results go; every other row table is edited by its columns. */
const RETURNS = 'returns';

/**
 * The shapes the value window writes. Rows, step lists, window rules, pictures, points and
 * rectangles are edited in shapes of their own, so the host refuses them here as well.
 */
const VALUED = new Set(['Text', 'Number', 'Bool', 'Choice']);

/** The desktop pickers the page can put up for a whole value; a row table is picked row by row. */
export type ParamPicker = 'Window' | 'Color' | 'Element' | 'Browser';

const PICKERS = new Set<string>(['Window', 'Color', 'Element', 'Browser']);
const PICKED = new Set(['Text', 'WindowRule']);

/** Whether the shared value window writes a field of this shape. */
export function isValued(shape: string): boolean {
  return VALUED.has(shape);
}

/** Whether a field of this shape and picker gets a desktop picker on the page. */
export function isPicked(shape: string, picker: string | null): boolean {
  return PICKERS.has(picker ?? '') && PICKED.has(shape);
}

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
    .map((parameter) => ({
      name: parameter.name,
      shape: parameter.shape,
      required: parameter.required,
      options: parameter.options,
      connected: connected.has(parameter.name),
      value: node.params[parameter.name],
      valued: isValued(parameter.shape),
      ...(isPicked(parameter.shape, parameter.picker)
        ? { picker: parameter.picker as ParamPicker }
        : {}),
      ...(parameter.shape === 'Steps' ? { child: true as const } : {}),
      ...(parameter.shape === 'Rows' && parameter.name === RETURNS
        ? { rows: 'returns' as const, resultKeys: action.returns.map((result) => result.key) }
        : {}),
      ...(parameter.shape === 'Rows' && parameter.name !== RETURNS
        ? { columns: parameter.columns.map((column) => ({ ...column })) }
        : {}),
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
