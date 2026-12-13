import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import type { GraphDocument, GraphNode } from './graph-model.js';
import { typesFit, type PinParameter } from './graph-pins.js';
import { namesResult, runsBefore } from './graph-validation.js';

/**
 * Which upstream results a parameter could take. The node form offers exactly what the validator
 * accepts: a result of a node that execution edges reach before this one, of a type the parameter
 * fits, that the upstream names.
 */

/** One result a parameter could take, with the words for the node it comes from. */
export interface FeedCandidate {
  param: string;
  from: { node: string; port: string };
  source: string;
}

/** What the popup calls a node: its own title, else its action's name. */
export function displayName(node: GraphNode, nameOf: (type: string) => string): string {
  return node.title.length > 0 ? node.title : nameOf(node.type);
}

/** The results of the nodes that run before this one, in document order, that the parameter fits. */
export function feedCandidates(list: GraphDocument, nodeId: string, parameter: PinParameter,
  nameOf: (type: string) => string): FeedCandidate[] {
  const candidates: FeedCandidate[] = [];
  for (const upstream of list.nodes) {
    if (upstream.id === nodeId || !runsBefore(list, upstream.id, nodeId)) {
      continue;
    }

    for (const result of ACTION_SEMANTICS[upstream.type]?.returns ?? []) {
      if (!typesFit(result.type, parameter) || !namesResult(upstream, result.key)) {
        continue;
      }

      candidates.push({
        param: parameter.name,
        from: { node: upstream.id, port: `result:${result.key}` },
        source: displayName(upstream, nameOf),
      });
    }
  }

  return candidates;
}

/** The candidates of every parameter of a node some result of the catalogue could feed. */
export function sourcesOf(list: GraphDocument, node: GraphNode,
  nameOf: (type: string) => string): Record<string, FeedCandidate[]> {
  const sources: Record<string, FeedCandidate[]> = {};
  const ports = new Set(ACTION_SEMANTICS[node.type]?.ports ?? []);
  for (const parameter of ACTION_SEMANTICS[node.type]?.parameters ?? []) {
    if (ports.has(parameter.name)) {
      sources[parameter.name] = feedCandidates(list, node.id, parameter, nameOf);
    }
  }

  return sources;
}
