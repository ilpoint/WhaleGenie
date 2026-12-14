import { describe, expect, it } from 'vitest';
import {
  applyOutcome,
  GraphBridge,
  GraphBridgeMethods,
} from '../src/features/graph/graph-bridge.js';
import { parseGraph, type GraphDocument } from '../src/features/graph/graph-model.js';

function graph(): GraphDocument {
  return parseGraph({
    entry: 'n1',
    nodes: [{ id: 'n1', type: 'control.delay' }],
    edges: [],
  });
}

describe('graph bridge', () => {
  it('asks the host to open a document and parses its graph', async () => {
    const calls: string[] = [];
    const bridge = new GraphBridge(async (method) => {
      calls.push(method);
      return {
        documentId: 'd1',
        revision: 3,
        graph: { entry: 'n1', nodes: [{ id: 'n1', type: 'control.delay' }], edges: [] },
        macro: '演示宏',
        packagePath: 'C:/macros/demo.wgmacro',
      };
    });

    const snapshot = await bridge.snapshot();

    expect(calls).toEqual([GraphBridgeMethods.Snapshot]);
    expect(snapshot.documentId).toBe('d1');
    expect(snapshot.revision).toBe(3);
    expect(snapshot.graph.nodes[0]?.id).toBe('n1');
    expect(snapshot.macro).toBe('演示宏');
    expect(snapshot.packagePath).toBe('C:/macros/demo.wgmacro');
  });

  it('treats a snapshot without a macro as a loose graph file', async () => {
    const bridge = new GraphBridge(async () => ({
      documentId: 'graph',
      revision: 1,
      graph: { entry: '', nodes: [], edges: [] },
    }));

    const snapshot = await bridge.snapshot();

    expect(snapshot.macro).toBe('');
    expect(snapshot.packagePath).toBe('');
  });

  it('sends the serialized document when saving and returns the new revision', async () => {
    let sent: unknown = null;
    const bridge = new GraphBridge(async (method, params) => {
      if (method === GraphBridgeMethods.Save) {
        sent = params;
      }

      return { revision: 5 };
    });

    const revision = await bridge.save(graph(), 'd1');

    expect(revision).toBe(5);
    expect(sent).toMatchObject({ documentId: 'd1', graph: { entry: 'n1' } });
  });

  it('reads a snapshot returned as the answer to project.open', async () => {
    const bridge = new GraphBridge(async () => ({
      documentId: 'd2',
      revision: 9,
      graph: { entry: 'n1', nodes: [{ id: 'n1', type: 'control.delay' }], edges: [] },
    }));

    const snapshot = await bridge.open('macro-a');

    expect(snapshot.documentId).toBe('d2');
    expect(snapshot.revision).toBe(9);
  });

  it('opens a macro body by name and by package path', async () => {
    const calls: { method: string; params?: unknown }[] = [];
    const bridge = new GraphBridge(async (method, params) => {
      calls.push({ method, params });
      return {
        documentId: 'd4',
        revision: 1,
        graph: { entry: 'n1', nodes: [{ id: 'n1', type: 'control.delay' }], edges: [] },
      };
    });

    await bridge.openMacro('演示宏');
    await bridge.openMacro('C:/macros/demo.wgmacro');

    expect(calls[0]).toEqual({ method: GraphBridgeMethods.OpenMacro, params: { name: '演示宏' } });
    expect(calls[1]).toEqual({
      method: GraphBridgeMethods.OpenMacro,
      params: { path: 'C:/macros/demo.wgmacro' },
    });
  });

  it('writes the edited graph back to the macro body it came from', async () => {
    let sent: unknown = null;
    const bridge = new GraphBridge(async (method, params) => {
      if (method === GraphBridgeMethods.SaveMacro) {
        sent = params;
      }

      return { revision: 7, macro: '演示宏', path: 'C:/macros/demo.wgmacro' };
    });

    const saved = await bridge.saveMacro(graph(), '演示宏');

    expect(saved).toEqual({ revision: 7, macro: '演示宏', path: 'C:/macros/demo.wgmacro' });
    expect(sent).toMatchObject({ name: '演示宏', graph: { entry: 'n1' } });
  });

  it('says where a saved macro went even when the host answers with the revision alone', async () => {
    const bridge = new GraphBridge(async () => ({ revision: 2 }));

    expect(await bridge.saveMacro(graph(), 'C:/macros/demo.wgmacro'))
      .toEqual({ revision: 2, macro: '', path: '' });
  });

  it('rejects a malformed graph instead of drawing half of it', async () => {
    const bridge = new GraphBridge(async () => ({
      documentId: 'd3',
      revision: 1,
      graph: { entry: 'n1', nodes: [{ id: 'n1', type: 'control.delay' }], edges: [{ id: 'e', kind: 'flow' }] },
    }));

    await expect(bridge.snapshot()).rejects.toThrow();
  });

  it('separates applied, cancelled and conflicting drafts', () => {
    expect(applyOutcome(4, 4, true)).toEqual({ status: 'applied', revision: 4 });
    expect(applyOutcome(5, 4, true)).toEqual({ status: 'conflict', revision: 5 });
    expect(applyOutcome(4, 4, false)).toEqual({ status: 'cancelled', revision: 4 });
  });
  it('reads how a recording stands and the nodes a stop answers with', async () => {
    const calls: { method: string; params?: unknown }[] = [];
    const bridge = new GraphBridge(async (method, params) => {
      calls.push({ method, params });
      return (params as { kind: string }).kind === 'stop'
        ? { captured: 2, steps: 1, graph: { entry: 'r1', nodes: [{ id: 'r1', type: 'control.note' }], edges: [] } }
        : { recording: true, captured: 2, options: null };
    });

    const state = await bridge.record({ kind: 'state', field: null, value: null });
    const stopped = await bridge.record({ kind: 'stop', field: null, value: null });

    expect(state).toEqual({ recording: true, captured: 2, options: null });
    expect(stopped).toEqual({
      captured: 2,
      steps: 1,
      graph: {
        entry: 'r1',
        nodes: [{ id: 'r1', type: 'control.note', title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists: {} }],
        edges: [],
        groups: [],
        viewport: { tx: 0, ty: 0, zoom: 1 },
      },
    });
    expect(calls).toEqual([
      { method: GraphBridgeMethods.Record, params: { kind: 'state', field: null, value: null } },
      { method: GraphBridgeMethods.Record, params: { kind: 'stop', field: null, value: null } },
    ]);
  });

  it('reads the workflows a call node may name and imports a public Subflow', async () => {
    const calls: { method: string; params?: unknown }[] = [];
    const snapshot = {
      macro: 'demo',
      workflows: [{ name: 'other', description: '', group: '', parameters: 0, results: 0 }],
      public: [{ id: 'p1', version: 2, name: 'Tidy', description: '', source: 'local' }],
    };
    const bridge = new GraphBridge(async (method, params) => {
      calls.push({ method, params });
      return method === GraphBridgeMethods.Subflows ? snapshot : { name: 'Tidy', subflows: snapshot };
    });

    expect(await bridge.subflows()).toEqual(snapshot);
    expect(await bridge.subflow({ kind: 'import', id: 'p1', version: 2, source: 'local' }))
      .toEqual({ name: 'Tidy', subflows: snapshot });
    expect(calls).toEqual([
      { method: GraphBridgeMethods.Subflows, params: undefined },
      { method: GraphBridgeMethods.Subflow, params: { kind: 'import', id: 'p1', version: 2, source: 'local' } },
    ]);
  });
});
