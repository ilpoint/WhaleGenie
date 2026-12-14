import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GraphNode } from '../src/features/graph/graph-model.js';
import { unitBounds, validateGraph } from '../src/features/graph/graph-validation.js';

/**
 * What a node holds has to be a value the catalogue allows, read from the fixture the host's own
 * tests read, so the two sides cannot drift: the range a number's unit gives it, and the options
 * a choice offers.
 */
interface RangesFixture {
  units: Record<string, { min: number; max: number }>;
  numbers: { action: string; parameter: string; value: number; inRange: boolean }[];
  options: { action: string; parameter: string; value: string; allowed: boolean }[];
}

const fixture = JSON.parse(readFileSync('tests/fixtures/graph/ranges.json', 'utf8')) as RangesFixture;

function problems(type: string, params: Record<string, unknown>): string[] {
  const node: GraphNode = { id: 'n', type, title: '', x: 0, y: 0, params, meta: {}, pins: [], lists: {} };
  return validateGraph({
    entry: 'n', nodes: [node], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 },
  }).map((problem) => `${problem.code}:${problem.detail}`);
}

describe('the range a unit gives a number', () => {
  it('is the one the fixture names', () => {
    for (const [unit, range] of Object.entries(fixture.units)) {
      expect(unitBounds(unit === 'default' ? null : unit), unit).toEqual(range);
    }
  });
});

describe('a number a node holds', () => {
  it('is in range as the fixture says', () => {
    for (const row of fixture.numbers) {
      const found = problems(row.action, { [row.parameter]: row.value });
      expect(found.includes(`BadNumber:${row.parameter}`), `${row.action}.${row.parameter} = ${row.value}`)
        .toBe(!row.inRange);
    }
  });
});

describe('an option a node holds', () => {
  it('is allowed as the fixture says', () => {
    for (const row of fixture.options) {
      const found = problems(row.action, { [row.parameter]: row.value });
      expect(found.includes(`BadOption:${row.parameter}`), `${row.action}.${row.parameter} = ${row.value}`)
        .toBe(!row.allowed);
    }
  });
});
