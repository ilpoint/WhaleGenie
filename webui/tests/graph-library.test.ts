import { describe, expect, it, vi } from 'vitest';
import { GraphBridge } from '../src/features/graph/graph-bridge.js';
import { GraphLibrary, type LibraryHost } from '../src/features/graph/graph-library.js';
import { CALL_ACTION, type DropPoint } from '../src/features/graph/graph-drop.js';
import type { GraphDocument } from '../src/features/graph/graph-model.js';
import type { GraphRecordCommand, GraphSubflowsSnapshot } from '../src/shared/bridge/generated/types.js';

/** The command that asks how a recording is going. */
const STATE: GraphRecordCommand = { kind: 'state', field: null, value: null };

/** What the page was asked to do, in the order it was asked. */
class FakePage implements LibraryHost {
  readonly added: { type: string; title: string; params: Record<string, unknown>; at: DropPoint | null }[] = [];
  readonly merged: GraphDocument[] = [];
  readonly notices: string[] = [];
  changes = 0;

  constructor(private readonly log: string[] = []) {}

  addNode(type: string, title: string, params: Record<string, unknown>, at: DropPoint | null): void {
    this.log.push('add');
    this.added.push({ type, title, params, at });
  }

  mergeNodes(recorded: GraphDocument): number | null {
    this.log.push('merge');
    this.merged.push(recorded);
    return recorded.nodes.length;
  }

  notice(message: string): void {
    this.notices.push(message);
  }

  changed(): void {
    this.changes += 1;
  }
}

/** A bridge that answers every recording command the same way and keeps the commands it was sent. */
function recorder(answer: (command: GraphRecordCommand) => unknown) {
  const commands: GraphRecordCommand[] = [];
  const graphs = new GraphBridge(async (_method, params) => {
    commands.push(params as GraphRecordCommand);
    return answer(params as GraphRecordCommand);
  });
  return { commands, graphs };
}

/** Lets every promise the library started settle. */
async function flush(): Promise<void> {
  for (let tick = 0; tick < 8; tick += 1) {
    await Promise.resolve();
  }
}

const snapshot: GraphSubflowsSnapshot = {
  macro: 'demo',
  workflows: [{ name: '整理桌面', description: '', group: '', parameters: 0, results: 0 }],
  public: [],
};

describe('graph library', () => {
  it('asks the host how the recording is going until the page is gone', async () => {
    const { commands, graphs } = recorder(() => ({ recording: true, captured: 1, options: null }));
    const library = new GraphLibrary(graphs, new FakePage());
    vi.useFakeTimers();
    try {
      await library.send({ kind: 'start', field: null, value: null });
      expect(commands).toEqual([{ kind: 'start', field: null, value: null }]);

      await vi.advanceTimersByTimeAsync(500);
      expect(commands).toEqual([{ kind: 'start', field: null, value: null }, STATE]);
      await vi.advanceTimersByTimeAsync(500);
      expect(commands).toHaveLength(3);

      library.dispose();
      await vi.advanceTimersByTimeAsync(1500);
      expect(commands).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks once when the panel opens for the first time, and not again', async () => {
    const { commands, graphs } = recorder(() => ({ recording: false, captured: 0, options: null }));
    const library = new GraphLibrary(graphs, new FakePage());

    library.toggleRecordingPanel();
    await flush();
    expect(commands).toEqual([STATE]);
    expect(library.view.recordOpen).toBe(true);

    library.toggleRecordingPanel();
    library.toggleRecordingPanel();
    await flush();
    expect(commands).toEqual([STATE]);
    expect(library.view.recordOpen).toBe(true);
  });

  it('hands the graph a stopped recording caught to the page once, as one step', async () => {
    const graph = {
      entry: 'r1',
      nodes: [{ id: 'r1', type: 'control.delay' }, { id: 'r2', type: 'input.mouseMove' }],
      edges: [
        { id: 'e1', kind: 'exec', from: { node: 'r1', port: 'exec-out' }, to: { node: 'r2', port: 'exec-in' } },
      ],
    };
    const { commands, graphs } = recorder((command) => (command.kind === 'stop'
      ? { captured: 2, steps: 2, graph }
      : { recording: true, captured: 2, options: null }));
    const page = new FakePage();
    const library = new GraphLibrary(graphs, page);
    vi.useFakeTimers();
    try {
      await library.send({ kind: 'start', field: null, value: null });
      await library.send({ kind: 'stop', field: null, value: null });
      // Nothing asks the host again once the recording is over.
      await vi.advanceTimersByTimeAsync(1500);
    } finally {
      vi.useRealTimers();
    }

    expect(commands).toEqual([{ kind: 'start', field: null, value: null }, { kind: 'stop', field: null, value: null }]);
    expect(page.merged).toHaveLength(1);
    expect(page.merged[0]?.nodes.map((node) => node.id)).toEqual(['r1', 'r2']);
    expect(page.merged[0]?.edges.map((edge) => [edge.from.node, edge.to.node])).toEqual([['r1', 'r2']]);
    expect(page.notices).toEqual(['']);
    expect(library.view.recording).toEqual({ recording: false, captured: 2, options: null });
  });

  it('says so when the recording caught no step, and merges nothing', async () => {
    const { graphs } = recorder(() => ({ captured: 0, steps: 0, graph: { entry: '', nodes: [], edges: [] } }));
    const page = new FakePage();

    await new GraphLibrary(graphs, page).send({ kind: 'stop', field: null, value: null });

    expect(page.merged).toEqual([]);
    expect(page.notices).toEqual(['Editor.RecordEmpty']);
  });

  it('stops asking when the host refuses the recording', async () => {
    const { commands, graphs } = recorder(() => {
      throw Object.assign(new Error('another program holds the hook'), { code: 'BadArgument' });
    });
    const page = new FakePage();
    const library = new GraphLibrary(graphs, page);
    vi.useFakeTimers();
    try {
      await library.send({ kind: 'start', field: null, value: null });
      await vi.advanceTimersByTimeAsync(1500);
    } finally {
      vi.useRealTimers();
    }

    expect(commands).toHaveLength(1);
    expect(page.notices).toEqual(['another program holds the hook']);
  });

  it('reads the workflows a call node may name, and nothing when the host refuses', async () => {
    const page = new FakePage();
    const lists = new GraphBridge(async () => snapshot);
    const refused = new GraphBridge(async () => {
      throw new Error('no project');
    });

    const library = new GraphLibrary(lists, page);
    await library.loadSubflows();
    expect(library.view.subflows).toEqual(snapshot);

    const empty = new GraphLibrary(refused, page);
    await empty.loadSubflows();
    expect(empty.view.subflows).toBeNull();
  });

  it('adds a call node naming a workflow of the project without asking the host', async () => {
    const order: string[] = [];
    const graphs = new GraphBridge(async (method) => {
      order.push(method);
      throw new Error('the host must not be asked');
    });
    const page = new FakePage(order);

    await new GraphLibrary(graphs, page).addCall({ name: '登录助手' }, null);

    expect(order).toEqual(['add']);
    expect(page.added).toEqual([{
      type: CALL_ACTION,
      title: '登录助手',
      params: { macro: '登录助手' },
      at: null,
    }]);
    expect(page.notices).toEqual([]);
  });

  it('copies a public Subflow into the project first, then adds a call node naming the copy', async () => {
    const order: string[] = [];
    const graphs = new GraphBridge(async (method) => {
      order.push(method);
      return { name: '整理桌面', subflows: snapshot };
    });
    const page = new FakePage(order);
    const library = new GraphLibrary(graphs, page);
    const at: DropPoint = { path: [{ nodeId: 'if1', list: 'then' }], place: { x: 10, y: 20 } };

    await library.addCall({ id: 'public.tidy', version: 3, source: 'local' }, at);

    expect(order).toEqual(['graph.subflow', 'add']);
    expect(library.view.subflows).toEqual(snapshot);
    expect(page.added).toEqual([{
      type: CALL_ACTION,
      title: '整理桌面',
      params: { macro: '整理桌面' },
      at,
    }]);
  });

  it('says what the host said when it refused the import, and adds nothing', async () => {
    const graphs = new GraphBridge(async () => {
      throw Object.assign(new Error('the public library has no Subflow tidy'), { code: 'BadArgument' });
    });
    const page = new FakePage();

    await new GraphLibrary(graphs, page).addCall({ id: 'tidy', version: 1, source: 'local' }, null);

    expect(page.added).toEqual([]);
    expect(page.notices).toEqual(['the public library has no Subflow tidy']);
  });
});
