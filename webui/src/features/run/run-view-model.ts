import type { IconName } from '../../shared/icons.js';
import type { MacroEntry, RunLine, RunState, RunNode } from '../../shared/bridge/protocol.js';

/** The five states the run model reports, as the classes the page paints them with. */
export function statusClass(kind: string): string {
  switch ((kind ?? '').toLowerCase()) {
    case 'running':
      return 'is-running';
    case 'done':
      return 'is-done';
    case 'failed':
      return 'is-failed';
    case 'paused':
      return 'is-paused';
    default:
      return 'is-ready';
  }
}

export function statusIcon(kind: string): IconName {
  switch ((kind ?? '').toLowerCase()) {
    case 'running':
      return 'bug-play';
    case 'done':
      return 'check';
    case 'failed':
      return 'triangle-alert';
    case 'paused':
      return 'pause';
    default:
      return 'play';
  }
}

export type LogFilter = 'all' | 'info' | 'warn' | 'error';

export function logLevelClass(level: string): string {
  switch ((level ?? '').toLowerCase()) {
    case 'warn':
    case 'warning':
      return 'is-warn';
    case 'error':
    case 'fatal':
      return 'is-error';
    case 'info':
      return 'is-info';
    default:
      return 'is-other';
  }
}

export function logLevelKey(level: string): string {
  switch ((level ?? '').toLowerCase()) {
    case 'warn':
    case 'warning':
      return 'Run.LogFilterWarn';
    case 'error':
    case 'fatal':
      return 'Run.LogFilterError';
    default:
      return '';
  }
}

export function filterLogs(lines: RunLine[], filter: LogFilter, query: string): RunLine[] {
  const wanted = query.trim().toLowerCase();
  return lines.filter((line) => {
    if (filter !== 'all' && logLevelClass(line.level) !== `is-${filter}`) {
      return false;
    }

    return wanted.length === 0
      || line.text.toLowerCase().includes(wanted)
      || line.level.toLowerCase().includes(wanted)
      || line.time.toLowerCase().includes(wanted);
  });
}

export function logText(lines: RunLine[], filter: LogFilter, query: string): string {
  return filterLogs(lines, filter, query)
    .map((line) => `${line.time} ${line.level} ${line.text}`)
    .join('\n');
}

export function macroMatches(macro: MacroEntry, query: string): boolean {
  const wanted = query.trim().toLowerCase();
  if (wanted.length === 0) {
    return true;
  }

  return [macro.name, macro.group, macro.description, macro.triggerSummary]
    .some((text) => text.toLowerCase().includes(wanted));
}

export function stepMatches(step: RunNode, query: string): boolean {
  const wanted = query.trim().toLowerCase();
  if (wanted.length === 0) {
    return true;
  }

  return [step.label, step.detail, step.outcome, step.result, step.failure, step.condition]
    .some((text) => text.toLowerCase().includes(wanted));
}

/** A stable class for a step's ending; the text remains the accessible answer. */
export function stepStateClass(step: RunNode): string {
  if (step.current) {
    return 'is-current';
  }

  if (step.failure.length > 0 || step.outcomeKind === 'failed') {
    return 'is-failed';
  }

  if (step.outcomeKind === 'skipped') {
    return 'is-skipped';
  }

  if (step.outcome.length > 0 || step.outcomeKind === 'ok') {
    return 'is-done';
  }

  return 'is-pending';
}



export function shortcutCommand(event: KeyboardEvent, run: RunState | null): string | null {
  if (run === null || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) {
    return null;
  }

  if (event.key === 'F5') {
    if (event.shiftKey) {
      return run.canStop ? 'stop' : null;
    }

    return run.paused ? 'continue' : (run.canRun ? 'run' : null);
  }

  if (event.key === 'F10') {
    return event.shiftKey ? null : (run.canStep ? 'step' : null);
  }

  return null;
}