import { bridge } from '../../shared/bridge/bridge.js';
import type { EditorValueOutcome, EditorValueSnapshot } from '../../shared/bridge/protocol.js';

/** The picker command family for a run breakpoint condition; the run owns no editor document. */
export function openBreakpointValue(stepId: string): Promise<EditorValueSnapshot> {
  return bridge.value.call<EditorValueSnapshot>('run.breakpointValue', {
    kind: 'open',
    step: stepId,
    parameter: 'breakpoint',
  });
}

export function sendBreakpointValueCommand(action: string,
  params: Record<string, unknown>): Promise<EditorValueSnapshot> {
  return bridge.value.call<EditorValueSnapshot>('run.breakpointValue', {
    kind: 'command',
    action,
    ...params,
  });
}

export function confirmBreakpointValue(): Promise<EditorValueOutcome> {
  return bridge.value.call<EditorValueOutcome>('run.breakpointValue', { kind: 'confirm' });
}

export function cancelBreakpointValue(): Promise<EditorValueOutcome> {
  return bridge.value.call<EditorValueOutcome>('run.breakpointValue', { kind: 'cancel' });
}