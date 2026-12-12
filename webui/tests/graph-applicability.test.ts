import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTION_SEMANTICS, type GeneratedParameterSemantics } from '../src/features/graph/action-semantics.generated.js';
import { appliesTo } from '../src/features/graph/graph-applicability.js';
import type { GraphNode } from '../src/features/graph/graph-model.js';
import { validateGraph } from '../src/features/graph/graph-validation.js';

/**
 * When a parameter is asked for, read from the fixture the host's own tests read, so the two sides
 * cannot drift: which answers of the settings a parameter follows make it apply.
 */
interface ConditionsFixture {
  cases: { action: string; parameter: string; controls: Record<string, unknown>; applies: boolean }[];
  requiredConditionalCount: number;
}

const fixture = JSON.parse(readFileSync('tests/fixtures/graph/conditions.json', 'utf8')) as ConditionsFixture;

function node(type: string, params: Record<string, unknown>): GraphNode {
  return { id: 'n', type, title: '', x: 0, y: 0, params, meta: {}, pins: [], lists: {} };
}

function parameter(action: string, name: string): GeneratedParameterSemantics {
  const found = ACTION_SEMANTICS[action]?.parameters.find((candidate) => candidate.name === name);
  if (!found) {
    throw new Error(`the catalogue has no ${action}.${name}`);
  }

  return found;
}

describe('when a parameter applies', () => {
  it('is what the fixture says, for every case it names', () => {
    for (const row of fixture.cases) {
      const where = `${row.action}.${row.parameter} ${JSON.stringify(row.controls)}`;
      expect(appliesTo(parameter(row.action, row.parameter), node(row.action, row.controls)), where).toBe(row.applies);
    }
  });

  it('counts as many required conditional parameters as the fixture does', () => {
    const count = Object.values(ACTION_SEMANTICS)
      .flatMap((action) => action.parameters)
      .filter((entry) => entry.required && entry.conditional).length;

    expect(count).toBe(fixture.requiredConditionalCount);
  });

  it('asks for a parameter that names no answer whatever the control says, and for one without a condition', () => {
    const any = { ...parameter('control.delay', 'ms'), conditional: true, appliesWhen: 'mode', appliesWhenValues: [] };

    expect(appliesTo(any, node('control.delay', {}))).toBe(true);
    expect(appliesTo(any, node('control.delay', { mode: 'anything' }))).toBe(true);
    expect(appliesTo(parameter('control.delay', 'ms'), node('control.delay', {}))).toBe(true);
  });
});

describe('the missing-parameter problem', () => {
  const problems = (params: Record<string, unknown>) => validateGraph({
    entry: 'n', nodes: [node('browser.readText', params)], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 },
  }).map((problem) => `${problem.code}:${problem.detail}`);

  it('names a required parameter only while it applies', () => {
    expect(problems({ readWhat: 'text' })).not.toContain('MissingParameter:matchIndex');
    expect(problems({ readWhat: 'text', pageSelector: 'css=a' })).toContain('MissingParameter:matchIndex');
  });
});
