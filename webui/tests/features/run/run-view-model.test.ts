import { describe, expect, it } from 'vitest';
import type { RunLine, RunState } from '../../../src/shared/bridge/protocol.js';
import {
  filterLogs,
  shortcutCommand,
  statusClass,
  stepStateClass,
} from '../../../src/features/run/run-view-model.js';
import { isTextEntryTarget } from '../../../src/shared/input/typing.js';
import type { RunNode } from '../../../src/shared/bridge/protocol.js';

function state(overrides: Partial<RunState> = {}): RunState {
  return {
    loaded: 'demo',
    status: '',
    statusKind: 'Ready',
    busy: false,
    paused: false,
    canRun: true,
    canStep: true,
    canStop: false,
    question: '',
    wantsTypedAnswer: false,
    answerText: '',
    isAskingUser: false,
    isAsking: false,
    arguments: [],
    look: null,
    globals: [],
    locals: [],
    steps: [],
    log: [],
    logFrom: 0,
    inputRate: 0,
    inputRateOwner: '',
    swapNote: '',
    triggers: [],
    watches: [],
    looks: [],
    activeLook: '',
    breakpointChoices: [],
    lookPinned: false,
    ...overrides,
  };
}

function step(overrides: Partial<RunNode> = {}): RunNode {
  return {
    id: 's1',
    nodeId: 's1',
    label: 'Step',
    detail: '',
    depth: 0,
    shown: true,
    container: false,
    current: false,
    breakpoint: false,
    canBreak: true,
    time: '',
    failure: '',
    condition: '',
    hitTimes: 1,
    expression: '',
    outcome: '',
    result: '',
    hasLook: false,
    outcomeKind: '',
    ...overrides,
  };
}

describe('run view model', () => {
  it('maps run and step kinds to stable classes', () => {
    expect(statusClass('Running')).toBe('is-running');
    expect(statusClass('failed')).toBe('is-failed');
    expect(statusClass('')).toBe('is-ready');
    expect(stepStateClass(step({ outcomeKind: 'ok' }))).toBe('is-done');
    expect(stepStateClass(step({ failure: 'bad', outcomeKind: 'failed' }))).toBe('is-failed');
    expect(stepStateClass(step({ outcomeKind: 'skipped' }))).toBe('is-skipped');
    expect(stepStateClass(step({ current: true }))).toBe('is-current');
  });

  it('filters log lines by level and text', () => {
    const lines: RunLine[] = [
      { time: '12:00:01', level: 'Info', text: 'started' },
      { time: '12:00:02', level: 'Warn', text: 'waiting' },
      { time: '12:00:03', level: 'Error', text: 'stopped' },
    ];
    expect(filterLogs(lines, 'warn', '')).toHaveLength(1);
    expect(filterLogs(lines, 'all', 'stop')).toHaveLength(1);
    expect(filterLogs(lines, 'all', '')).toHaveLength(3);
  });

  it('turns F5/F10/Shift+F5 into commands without stealing typing', () => {
    const run = state({ paused: false, canStop: true });
    expect(shortcutCommand(new KeyboardEvent('keydown', { key: 'F5' }), run)).toBe('run');
    expect(shortcutCommand(new KeyboardEvent('keydown', { key: 'F10' }), run)).toBe('step');
    expect(shortcutCommand(new KeyboardEvent('keydown', { key: 'F5', shiftKey: true }), run)).toBe('stop');
    expect(shortcutCommand(new KeyboardEvent('keydown', { key: 'F5' }), state({ paused: true }))).toBe('continue');
    expect(shortcutCommand(new KeyboardEvent('keydown', { key: 'F5', ctrlKey: true }), run)).toBeNull();

    const input = document.createElement('input');
    expect(isTextEntryTarget(input)).toBe(true);
    expect(isTextEntryTarget(document.createElement('div'))).toBe(false);
  });
});