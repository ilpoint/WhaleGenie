import { describe, expect, it, vi } from 'vitest';
import { GraphBridge, GraphBridgeMethods, type GraphSnapshot } from '../src/features/graph/graph-bridge.js';
import { WorkflowEditorSession } from '../src/features/graph/workflow-editor-session.js';
import { parseGraph } from '../src/features/graph/graph-model.js';

function graph() {
  return parseGraph({ entry: 'n1', nodes: [{ id: 'n1', type: 'control.delay' }], edges: [] });
}

function snapshot(macro: string, packagePath: string): GraphSnapshot {
  return {
    documentId: macro || 'graph',
    revision: 1,
    graph: graph(),
    macro,
    packagePath,
  };
}

/** A host that answers the file dialog and records what the session asked it. */
function host(picked: string | null) {
  const asked: string[] = [];
  const call = async (method: string): Promise<unknown> => {
    asked.push(method);
    return picked;
  };
  return { asked, call };
}

describe('graph session', () => {
  it('writes back to the package the macro came from', async () => {
    const sent: unknown[] = [];
    const graphs = new GraphBridge(async (method, params) => {
      sent.push({ method, params });
      return { revision: 2, macro: '演示宏', path: 'C:/macros/demo.wgmacro' };
    });
    const session = new WorkflowEditorSession(graph(), graphs, host(null).call);
    session.adopt(snapshot('演示宏', 'C:/macros/demo.wgmacro'));

    await session.saveMacro(graph());

    expect(session.locator).toBe('C:/macros/demo.wgmacro');
    expect(sent[0]).toMatchObject({
      method: GraphBridgeMethods.SaveMacro,
      params: { path: 'C:/macros/demo.wgmacro' },
    });
  });

  it('asks where a macro that was never filed goes', async () => {
    const sent: unknown[] = [];
    const graphs = new GraphBridge(async (method, params) => {
      sent.push({ method, params });
      return { revision: 1, macro: 'fresh', path: 'C:/macros/fresh.wgmacro' };
    });
    const dialog = host('C:/macros/fresh.wgmacro');
    const session = new WorkflowEditorSession(graph(), graphs, dialog.call);
    session.adopt(snapshot('', ''));

    await session.saveMacro(graph());

    expect(dialog.asked).toEqual(['dialog.pickSavePackage']);
    expect(sent[0]).toMatchObject({
      method: GraphBridgeMethods.SaveMacro,
      params: { path: 'C:/macros/fresh.wgmacro' },
    });
    expect(session.locator).toBe('C:/macros/fresh.wgmacro');
  });

  it('writes nothing when the dialog is dismissed', async () => {
    const sent: string[] = [];
    const graphs = new GraphBridge(async (method) => {
      sent.push(method);
      return { revision: 1 };
    });
    const session = new WorkflowEditorSession(graph(), graphs, host(null).call);
    session.adopt(snapshot('', ''));

    await session.saveMacro(graph());

    expect(sent).toEqual([]);
  });

  it('asks again when the host says the macro has no path yet', async () => {
    const sent: unknown[] = [];
    let attempt = 0;
    const graphs = new GraphBridge(async (method, params) => {
      sent.push({ method, params });
      attempt++;
      if (attempt === 1) {
        throw { code: 'NeedsPath', message: 'Saving a macro needs somewhere to write.' };
      }
      return { revision: 3, macro: '演示宏', path: 'C:/macros/demo.wgmacro' };
    });
    const dialog = host('C:/macros/demo.wgmacro');
    const session = new WorkflowEditorSession(graph(), graphs, dialog.call);
    session.adopt(snapshot('演示宏', ''));

    await session.saveMacro(graph());

    expect(dialog.asked).toEqual(['dialog.pickSavePackage']);
    expect(sent).toHaveLength(2);
    expect(session.locator).toBe('C:/macros/demo.wgmacro');
  });

  it('lets a refusal that is not about a path through', async () => {
    const graphs = new GraphBridge(async () => {
      throw { code: 'PackageSaveFailed', message: 'Could not save.' };
    });
    const session = new WorkflowEditorSession(graph(), graphs, host(null).call);
    session.adopt(snapshot('演示宏', 'C:/macros/demo.wgmacro'));

    await expect(session.saveMacro(graph())).rejects.toMatchObject({ code: 'PackageSaveFailed' });
  });

  it('tells the host what the page shows once the changes have settled', async () => {
    vi.useFakeTimers();
    try {
      const sent: unknown[] = [];
      const graphs = new GraphBridge(async (method, params) => {
        sent.push({ method, params });
        return { revision: 1 };
      });
      const session = new WorkflowEditorSession(graph(), graphs, host(null).call);
      session.adopt(snapshot('', ''));

      session.pushHost(graph());
      session.pushHost(graph());
      await vi.advanceTimersByTimeAsync(399);
      expect(sent).toEqual([]);

      await vi.advanceTimersByTimeAsync(1);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ method: GraphBridgeMethods.Current });
    } finally {
      vi.useRealTimers();
    }
  });

  it('counts the page as holding unsaved work from the first change until it is written', async () => {
    const graphs = new GraphBridge(async () => ({ revision: 1, macro: '演示宏', path: 'C:/macros/demo.wgmacro' }));
    const session = new WorkflowEditorSession(graph(), graphs, host(null).call);
    session.adopt(snapshot('演示宏', 'C:/macros/demo.wgmacro'));
    expect(session.dirty).toBe(false);

    session.pushHost(graph());
    expect(session.dirty).toBe(true);

    await session.saveMacro(graph());
    expect(session.dirty).toBe(false);
  });

  it('forgets the unsaved work when another document is opened', () => {
    const graphs = new GraphBridge(async () => ({ revision: 1 }));
    const session = new WorkflowEditorSession(graph(), graphs, host(null).call);
    session.adopt(snapshot('', ''));
    session.pushHost(graph());
    expect(session.dirty).toBe(true);

    session.adopt(snapshot('别的宏', ''));

    expect(session.dirty).toBe(false);
  });
});
