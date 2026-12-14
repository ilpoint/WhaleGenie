import type { RunNode } from '../../shared/bridge/generated/types.js';

/** What the graph should show for one node during a run. */
export interface NodeHighlight {
  nodeId: string;
  current: boolean;
  breakpoint: boolean;
  outcome: string;
  result: string;
}

/**
 * Projects the run panel's step rows onto graph nodes. The row id is the node id, so the graph
 * highlight needs no second identity; a row without a graph node is simply not drawn.
 */
export function highlightFromSteps(steps: readonly RunNode[] | null | undefined): Map<string, NodeHighlight> {
  const highlights = new Map<string, NodeHighlight>();
  for (const step of steps ?? []) {
    highlights.set(step.id, {
      nodeId: step.id,
      current: step.current,
      breakpoint: step.breakpoint,
      outcome: step.outcome,
      result: step.result,
    });
  }

  return highlights;
}

export function currentNodeId(steps: readonly RunNode[] | null | undefined): string | null {
  return steps?.find((step) => step.current)?.id ?? null;
}

export type HighlightKind = 'current' | 'breakpoint' | null;

/** Which outline a node gets: the running node wins over an armed breakpoint. */
export function highlightKind(highlight: NodeHighlight | undefined): HighlightKind {
  if (!highlight) {
    return null;
  }

  if (highlight.current) {
    return 'current';
  }

  return highlight.breakpoint ? 'breakpoint' : null;
}
