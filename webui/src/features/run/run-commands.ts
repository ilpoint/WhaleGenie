import { bridge } from '../../shared/bridge/bridge.js';
import type { RunState } from '../../shared/bridge/protocol.js';

/** The small run commands: the page owns the reply, the bridge owns the call. */
export function loadRunMacro(name: string): Promise<RunState> {
  return bridge.value.call<RunState>('run.load', { name });
}

export function sendRunCommand(command: string): Promise<RunState> {
  return bridge.value.call<RunState>('run.command', { command });
}

export function setRunArgument(name: string, value: string): Promise<RunState> {
  return bridge.value.call<RunState>('run.argument', { name, value });
}

export function answerRun(kind: string, choice: string, text: string): Promise<RunState> {
  return bridge.value.call<RunState>('run.answer', { kind, choice, text });
}

export function toggleRunBreakpoint(id: string): Promise<RunState> {
  return bridge.value.call<RunState>('run.breakpoint', { id });
}

export function setRunBreakpointRule(id: string, hitTimes: number,
  expression: string | null): Promise<RunState> {
  return bridge.value.call<RunState>('run.breakpointRule',
    expression === null ? { id, hitTimes } : { id, hitTimes, expression });
}

export function selectRunLook(stepId: string): Promise<RunState> {
  return bridge.value.call<RunState>('run.lookSelect', { stepId });
}

export function latestRunLook(): Promise<RunState> {
  return bridge.value.call<RunState>('run.lookLatest');
}