import { describe, expect, it } from 'vitest';
import { currentNodeId, highlightFromSteps, highlightKind } from '../src/features/graph/run-highlight.js';
import type { RunNode } from '../src/shared/bridge/generated/types.js';

function step(id: string, overrides: Partial<RunNode> = {}): RunNode {
  return {
    id,
    nodeId: id,
    label: id,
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
    hitTimes: 0,
    expression: '',
    outcome: '',
    result: '',
    hasLook: false,
    outcomeKind: '',
    ...overrides,
  } as RunNode;
}

describe('run highlight', () => {
  it('maps rows to nodes by id, keeping the run state', () => {
    const highlights = highlightFromSteps([
      step('a', { current: true }),
      step('b', { breakpoint: true, outcome: 'ok', result: '5' }),
    ]);

    expect(highlights.get('a')).toMatchObject({ current: true, breakpoint: false });
    expect(highlights.get('b')).toMatchObject({ breakpoint: true, outcome: 'ok', result: '5' });
  });

  it('finds the current node', () => {
    expect(currentNodeId([step('a'), step('b', { current: true })])).toBe('b');
    expect(currentNodeId([])).toBeNull();
    expect(currentNodeId(null)).toBeNull();
  });

  it('chooses the outline: running first, then breakpoint', () => {
    expect(highlightKind({ nodeId: 'a', current: true, breakpoint: true, outcome: '', result: '' })).toBe('current');
    expect(highlightKind({ nodeId: 'a', current: false, breakpoint: true, outcome: '', result: '' })).toBe('breakpoint');
    expect(highlightKind({ nodeId: 'a', current: false, breakpoint: false, outcome: '', result: '' })).toBeNull();
    expect(highlightKind(undefined)).toBeNull();
  });
});
