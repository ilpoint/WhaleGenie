import { describe, expect, it } from 'vitest';
import type { GraphDocument } from '../src/features/graph/graph-model.js';
import {
  ConnectedParamError,
  editNodeParams,
  parameterFields,
} from '../src/features/graph/node-params.js';

function document(): GraphDocument {
  return {
    entry: 'repeat',
    nodes: [
      {
        id: 'repeat',
        type: 'control.repeat',
        title: '',
        x: 0,
        y: 0,
        params: { times: 2, intervalMs: 10 },
        meta: {},
        pins: [],
        lists: {},
      },
      { id: 'delay', type: 'control.delay', title: '', x: 100, y: 0, params: {}, meta: {}, pins: [], lists: {} },
    ],
    edges: [
      { id: 'e1', kind: 'exec', from: { node: 'repeat', port: 'exec-out' }, to: { node: 'delay', port: 'exec-in' } },
      { id: 'e2', kind: 'data', from: { node: 'repeat', port: 'result:ended' }, to: { node: 'delay', port: 'param:ms' } },
    ],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

describe('node parameter panel model', () => {
  it('lists the value fields of the node and the rows that name its results', () => {
    const fields = parameterFields(document(), 'repeat');

    // `body` is a child list: it is a row that opens a graph of its own, not a value a box can hold.
    expect(fields.map((field) => field.name)).toEqual(['times', 'intervalMs', 'returns', 'body']);
    expect(fields[0]).toMatchObject({ shape: 'Number', required: true, value: 2, valued: true });
    expect(fields[2]).toMatchObject({ shape: 'Rows', rows: 'returns', resultKeys: ['ended'], valued: false });
    expect(fields[3]).toMatchObject({ shape: 'Steps', child: true, valued: false });
  });

  it('offers no result rows for an action that hands nothing back', () => {
    const fields = parameterFields(document(), 'delay');

    expect(fields.map((field) => field.name)).toEqual(['ms']);
  });

  it('marks a parameter fed by a data edge as connected', () => {
    const ms = parameterFields(document(), 'delay').find((field) => field.name === 'ms');
    expect(ms?.connected).toBe(true);
  });

  it('edits a local parameter without touching the original document', () => {
    const original = document();
    const edited = editNodeParams(original, 'repeat', { times: 5 });

    expect(original.nodes[0]?.params['times']).toBe(2);
    expect(edited.nodes[0]?.params['times']).toBe(5);
  });

  it('refuses to edit a connected parameter', () => {
    expect(() => editNodeParams(document(), 'delay', { ms: 10 })).toThrow(ConnectedParamError);
  });

  it('offers the desktop picker a whole value can be picked with', () => {
    const fields = parameterFields({
      ...document(),
      entry: 'act',
      nodes: [{ id: 'act', type: 'window.activate', title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists: {} }],
    }, 'act');

    expect(fields.find((field) => field.name === 'window'))
      .toMatchObject({ shape: 'WindowRule', valued: false, picker: 'Window' });
    expect(fields.filter((field) => field.name !== 'window').map((field) => field.picker))
      .toEqual(fields.filter((field) => field.name !== 'window').map(() => undefined));
  });
});
