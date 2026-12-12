import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTION_SEMANTICS } from '../src/features/graph/action-semantics.generated.js';
import type { GraphNode } from '../src/features/graph/graph-model.js';
import { GraphProblemCode, validateGraph } from '../src/features/graph/graph-validation.js';

/**
 * When a parameter counts as missing, read from the fixture the host's own tests read, so the two
 * sides cannot drift: a parameter the catalogue answers for a node is not a gap, and what the
 * recorder writes is complete as it stands.
 */
interface MissingFixture {
  cases: { action: string; parameter: string; controls: Record<string, unknown>; missing: boolean }[];
  recorded: { kind: string; action: string; parameters: string[]; missing: string[] }[];
  counts: { required: number; asked: number };
}

const fixture = JSON.parse(readFileSync('tests/fixtures/graph/missing.json', 'utf8')) as MissingFixture;

function missing(type: string, params: Record<string, unknown>): string[] {
  const node: GraphNode = { id: 'n', type, title: '', x: 0, y: 0, params, meta: {}, pins: [], lists: {} };
  return validateGraph({
    entry: 'n', nodes: [node], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 },
  })
    .filter((problem) => problem.code === GraphProblemCode.MissingParameter)
    .map((problem) => problem.detail);
}

describe('a required parameter a node left out', () => {
  it('is missing as the fixture says', () => {
    for (const row of fixture.cases) {
      const where = `${row.action}.${row.parameter} ${JSON.stringify(row.controls)}`;
      expect(missing(row.action, row.controls).includes(row.parameter), where).toBe(row.missing);
    }
  });

  it('is missing when a parameter the catalogue answers nothing for is left out', () => {
    // The four the page used to report on every recorded click, and the one it still reports.
    expect(missing('input.mouseClick', {})).toEqual([]);
    expect(missing('input.keyPress', {})).toEqual(['key']);
  });
});

describe('what the recorder writes', () => {
  it('is complete as it stands', () => {
    for (const row of fixture.recorded) {
      const params = Object.fromEntries(row.parameters.map((name) => [name, 'x']));
      expect(missing(row.action, params), row.kind).toEqual(row.missing);
    }
  });
});

describe('the catalogue', () => {
  it('asks for as many parameters as the fixture counts', () => {
    const required = Object.values(ACTION_SEMANTICS)
      .flatMap((action) => action.parameters)
      .filter((parameter) => parameter.required);

    expect(required.length).toBe(fixture.counts.required);
    expect(required.filter((parameter) => parameter.default.length === 0
      && parameter.emptyMeans === null
      && parameter.shape !== 'Bool'
      && parameter.shape !== 'Steps').length).toBe(fixture.counts.asked);
  });
});
