import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTION_SEMANTICS } from '../src/features/graph/action-semantics.generated.js';
import type { GraphEdge, GraphNode } from '../src/features/graph/graph-model.js';
import {
  hasDefaultPin,
  linkableParameters,
  pinnedNames,
  resultKeyOf,
  takesAReturn,
  typesFit,
} from '../src/features/graph/graph-pins.js';

/**
 * The pin rules, read from the fixture the host's own pin tests read, so the two sides cannot
 * drift: the parameters that carry a pin by default, and which results may flow into which
 * parameters.
 */
interface PinsFixture {
  defaultPins: Record<string, string[]>;
  fits: { result: string; action: string; parameter: string; fits: boolean }[];
  defaultPinCount: number;
}

const fixture = JSON.parse(readFileSync('tests/fixtures/graph/pins.json', 'utf8')) as PinsFixture;

function parameter(action: string, name: string) {
  const found = ACTION_SEMANTICS[action]?.parameters.find((candidate) => candidate.name === name);
  if (!found) {
    throw new Error(`the catalogue has no ${action}.${name}`);
  }

  return found;
}

describe('the pin rules', () => {
  it('give the actions the default pins the fixture names', () => {
    for (const [action, expected] of Object.entries(fixture.defaultPins)) {
      const names = ACTION_SEMANTICS[action]?.parameters.filter(hasDefaultPin).map((entry) => entry.name);
      expect(names, action).toEqual(expected);
    }
  });

  it('let the results the fixture names flow into the parameters it names', () => {
    for (const row of fixture.fits) {
      const fits = typesFit(row.result, parameter(row.action, row.parameter));
      expect(fits, `${row.result} -> ${row.action}.${row.parameter}`).toBe(row.fits);
    }
  });

  it('give the catalogue the number of default pins the fixture counts', () => {
    const count = Object.values(ACTION_SEMANTICS)
      .filter((action) => !action.hidden)
      .flatMap((action) => action.parameters)
      .filter(hasDefaultPin).length;

    expect(count).toBe(fixture.defaultPinCount);
  });

  it('take a return for a parameter any result could feed, and none for the others', () => {
    expect(takesAReturn(parameter('control.delay', 'ms'))).toBe(true);
    expect(takesAReturn(parameter('control.repeat', 'body'))).toBe(false);
    expect(takesAReturn(parameter('vision.findImage', 'images'))).toBe(false);
    expect(takesAReturn(parameter('vision.findImage', 'region'))).toBe(true);
  });
});

function node(type: string, pins: string[] = []): GraphNode {
  return { id: 'n', type, title: '', x: 0, y: 0, params: {}, meta: {}, pins, lists: {} };
}

describe('the pins of a node', () => {
  it('are the default ones, the ones the node turned on and the ones an edge feeds', () => {
    expect([...pinnedNames(node('input.mouseClick'), [])]).toEqual(['window', 'place']);
    expect([...pinnedNames(node('control.delay'), [])]).toEqual([]);
    expect([...pinnedNames(node('control.delay', ['ms']), [])]).toEqual(['ms']);

    const fed: GraphEdge = {
      id: 'd1', kind: 'data', from: { node: 'x', port: 'result:elapsed' }, to: { node: 'n', port: 'param:ms' },
    };
    expect([...pinnedNames(node('control.delay'), [fed])]).toEqual(['ms']);
  });
});

describe('the parameters a result may be wired into', () => {
  it('are the ones its type fits that no edge feeds yet', () => {
    expect(linkableParameters('vision.findImage', 'match', node('input.mouseClick'), []).map((entry) => entry.name))
      .toEqual(['window', 'place']);
    expect(linkableParameters('control.waitUntil', 'elapsed', node('control.delay'), []).map((entry) => entry.name))
      .toEqual(['ms']);
    expect(linkableParameters('vision.findImage', 'match', node('control.delay'), []).map((entry) => entry.name))
      .toEqual([]);
    expect(linkableParameters('vision.findImage', 'nope', node('input.mouseClick'), []).map((entry) => entry.name))
      .toEqual([]);
  });

  it('leave out a parameter another edge already feeds', () => {
    const fed: GraphEdge = {
      id: 'd1', kind: 'data', from: { node: 'x', port: 'result:match' }, to: { node: 'n', port: 'param:place' },
    };

    expect(linkableParameters('vision.findImage', 'match', node('input.mouseClick'), [fed]).map((entry) => entry.name))
      .toEqual(['window']);
  });
});

describe('resultKeyOf', () => {
  it('names the result a source handle stands for, and nothing for any other handle', () => {
    expect(resultKeyOf('result:elapsed')).toBe('elapsed');
    expect(resultKeyOf('exec-out')).toBe('');
    expect(resultKeyOf(null)).toBe('');
  });
});
