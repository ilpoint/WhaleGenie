import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTION_SEMANTICS } from '../src/features/graph/action-semantics.generated.js';
import { hasDefaultPin, takesAReturn, typesFit } from '../src/features/graph/graph-pins.js';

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
