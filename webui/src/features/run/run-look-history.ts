import type { RunLook, RunState } from '../../shared/bridge/protocol.js';

/** Merge a newly pushed frame into the page's copy of the run without dropping its steps. */
export function keepRunLook(run: RunState, look: RunLook, limit: number): RunState {
  const kept = [...(run.looks ?? []).filter((item) => item.stepId !== look.stepId), look]
    .slice(-limit);
  const withLook = new Set(kept.map((item) => item.stepId));
  return {
    ...run,
    look,
    activeLook: look.stepId,
    looks: kept,
    steps: (run.steps ?? []).map((step) => ({ ...step, hasLook: withLook.has(step.id) })),
  };
}