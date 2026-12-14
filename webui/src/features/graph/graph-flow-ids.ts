import type { GraphPathStep } from './graph-model.js';

const escape = (part: string): string => encodeURIComponent(part);

/**
 * The canvas's id for a file node or edge: the steps that lead to the subgraph it lives in, then
 * its own id, joined by '/'. Every part is escaped, so the '/' between parts is the only one and
 * the id can be read back. A node of the macro itself is just its id.
 */
export function flowIdOf(path: readonly GraphPathStep[], id: string): string {
  return [...path.map((step) => `${escape(step.nodeId)}/${escape(step.list)}`), escape(id)].join('/');
}

/** The subgraph path and the file id a canvas id stands for, or null when the id is not one. */
export function parseFlowId(flowId: string): { path: GraphPathStep[]; nodeId: string } | null {
  const parts = flowId.split('/');
  if (parts.length % 2 === 0) {
    return null;
  }

  const path: GraphPathStep[] = [];
  for (let index = 0; index + 1 < parts.length; index += 2) {
    path.push({ nodeId: decodeURIComponent(parts[index] ?? ''), list: decodeURIComponent(parts[index + 1] ?? '') });
  }

  return { path, nodeId: decodeURIComponent(parts[parts.length - 1] ?? '') };
}
