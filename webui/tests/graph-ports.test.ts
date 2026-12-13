import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTION_SEMANTICS } from '../src/features/graph/action-semantics.generated.js';

interface PortContract { ports: string[]; outputs: string[]; summary: string[] }
const fixture = JSON.parse(readFileSync('../tests/fixtures/graph/ports.json', 'utf8')) as Record<string, PortContract>;

describe('the shared port contract', () => {
  it('matches the generated editor catalogue action by action', () => {
    for (const [key, contract] of Object.entries(fixture)) {
      expect(ACTION_SEMANTICS[key]?.ports, key + '.ports').toEqual(contract.ports);
      expect(ACTION_SEMANTICS[key]?.outputs, key + '.outputs').toEqual(contract.outputs);
      expect(ACTION_SEMANTICS[key]?.summary, key + '.summary').toEqual(contract.summary);
    }
    expect(Object.keys(fixture)).toHaveLength(Object.keys(ACTION_SEMANTICS).length);
  });
});
