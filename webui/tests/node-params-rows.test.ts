import { describe, expect, it } from 'vitest';
import type { GraphDocument } from '../src/features/graph/graph-model.js';
import { parameterFields } from '../src/features/graph/node-params.js';

function graph(type: string, params: Record<string, unknown> = {}): GraphDocument {
  return {
    entry: 'n1',
    nodes: [{ id: 'n1', type, title: '', x: 0, y: 0, params, meta: {}, pins: [], lists: {} }],
    edges: [],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

describe('row table parameters', () => {
  it('offers the columns the action declares for every row table', () => {
    const fields = parameterFields(graph('control.runMacro'), 'n1');

    const args = fields.find((field) => field.name === 'arguments');
    expect(args?.columns?.map((column) => column.name)).toEqual(['name', 'value', 'given']);
    expect(args?.columns?.map((column) => column.role)).toEqual(['Name', 'Value', 'Flag']);
    // The rows that name the node's results keep the editor that picks a result key.
    expect(fields.find((field) => field.name === 'returns')?.rows).toBe('returns');
  });

  it('carries the rows the node already has', () => {
    const rows = [{ text: 'ok', x: 1, y: 2, width: 3, height: 4 }];
    const fields = parameterFields(graph('vision.findImage', { region: rows }), 'n1');

    const region = fields.find((field) => field.name === 'region');
    expect(region?.columns?.map((column) => column.role)).toEqual(['Text', 'Number', 'Number', 'Number', 'Number']);
    expect(region?.value).toEqual(rows);
  });

  it('leaves a parameter that is not a row table alone', () => {
    const fields = parameterFields(graph('control.delay', { ms: 5 }), 'n1');

    expect(fields.find((field) => field.name === 'ms')?.columns).toBeUndefined();
  });
});
