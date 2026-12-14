import { describe, expect, it } from 'vitest';
import {
  GraphTriggers,
  isTriggerNodeId,
  triggerNodeId,
  triggerOfNodeId,
  triggerPosition,
} from '../src/features/graph/graph-triggers.js';
import type { GraphTriggerSnapshot } from '../src/shared/bridge/generated/types.js';

describe('graph triggers client', () => {
  it('reads the entries and sends one edit through the two bridge calls', async () => {
    const calls: Array<[string, unknown]> = [];
    const snapshot = { macro: 'demo', editable: true, kinds: [], entries: [] };
    const client = new GraphTriggers(async (method, params) => {
      calls.push([method, params]);
      return snapshot;
    });

    expect(await client.read()).toBe(snapshot);
    expect(await client.send({ kind: 'add', triggerKind: 'Key' })).toBe(snapshot);
    expect(calls).toEqual([
      ['graph.triggers', undefined],
      ['graph.trigger', { kind: 'add', triggerKind: 'Key' }],
    ]);
  });
});

describe('drawn trigger entries', () => {
  const entries = [{ id: 'a' }, { id: 'b' }] as GraphTriggerSnapshot[];

  it('names a drawn node after its entry and tells it from a node of the file', () => {
    expect(triggerNodeId('abc')).toBe('trigger:abc');
    expect(isTriggerNodeId('trigger:abc')).toBe(true);
    expect(isTriggerNodeId('n1')).toBe(false);
  });

  it('stands the entries in a column in front of the node the graph starts at', () => {
    expect(triggerPosition(0, { x: 500, y: 80 })).toEqual({ x: 260, y: 80 });
    expect(triggerPosition(1, { x: 500, y: 80 })).toEqual({ x: 260, y: 144 });
    // A graph with no start yet puts the column where its first action will land.
    expect(triggerPosition(0, undefined)).toEqual({ x: 0, y: 80 });
    expect(triggerPosition(1, undefined)).toEqual({ x: 0, y: 144 });
  });

  it('finds the entry a drawn node stands for, and nothing for any other node', () => {
    expect(triggerOfNodeId('trigger:b', entries)?.id).toBe('b');
    expect(triggerOfNodeId('trigger:z', entries)).toBeNull();
    expect(triggerOfNodeId('n1', entries)).toBeNull();
  });
});
