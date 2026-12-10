import { describe, expect, it } from 'vitest';
import { GraphWorkbench, breakpointState, type WorkbenchCanvas } from '../src/features/graph/graph-workbench.js';
import type { GraphDocument } from '../src/features/graph/graph-model.js';
import type { NodeHighlight } from '../src/features/graph/run-highlight.js';
import type { RunNode } from '../src/shared/bridge/generated/types.js';

class FakeCanvas implements WorkbenchCanvas {
  synced: GraphDocument | null = null;
  highlights: Map<string, NodeHighlight> | null = null;
  handler: ((document: GraphDocument) => void) | null = null;
  selectHandler: ((nodeId: string | null) => void) | null = null;
  gestureHandler: ((active: boolean) => void) | null = null;
  focused: string | null = null;
  disposed = false;

  sync(document: GraphDocument): void {
    this.synced = document;
  }

  onChange(handler: ((document: GraphDocument) => void) | null): void {
    this.handler = handler;
  }

  onSelect(handler: ((nodeId: string | null) => void) | null): void {
    this.selectHandler = handler;
  }

  onGesture(handler: ((active: boolean) => void) | null): void {
    this.gestureHandler = handler;
  }

  focus(nodeId: string): void {
    this.focused = nodeId;
  }

  setRunHighlights(highlights: Map<string, NodeHighlight>): void {
    this.highlights = highlights;
  }

  dispose(): void {
    this.disposed = true;
    this.handler = null;
    this.selectHandler = null;
  }

  emit(document: GraphDocument): void {
    this.handler?.(document);
  }

  select(nodeId: string | null): void {
    this.selectHandler?.(nodeId);
  }

  gesture(active: boolean): void {
    this.gestureHandler?.(active);
  }
}

function graph(times = 2): GraphDocument {
  return {
    entry: 'repeat',
    nodes: [
      { id: 'repeat', type: 'control.repeat', title: '', x: 0, y: 0, params: { times, intervalMs: 10 }, meta: {}, lists: {} },
      { id: 'delay', type: 'control.delay', title: '', x: 120, y: 0, params: {}, meta: {}, lists: {} },
    ],
    edges: [
      { id: 'e1', kind: 'exec', from: { node: 'repeat', port: 'exec-out' }, to: { node: 'delay', port: 'exec-in' } },
    ],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

describe('graph workbench', () => {
  it('shows the initial document on the canvas', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());

    expect(canvas.synced).toBe(workbench.document);
    expect(workbench.canUndo).toBe(false);
  });

  it('leaves the canvas alone when the edit came from the canvas', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());
    const shown = canvas.synced;

    canvas.emit(graph(5));

    expect(workbench.document.nodes[0]?.params['times']).toBe(5);
    expect(canvas.synced).toBe(shown);
  });

  it('records a canvas edit in history and tells the host', () => {
    const canvas = new FakeCanvas();
    const seen: GraphDocument[] = [];
    const workbench = new GraphWorkbench(canvas, graph(), { changed: (document) => seen.push(document) });

    const edited = graph(5);
    canvas.emit(edited);

    expect(workbench.document).toBe(edited);
    expect(workbench.canUndo).toBe(true);
    expect(seen).toContain(edited);
  });

  it('undoes and redoes between documents', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());
    const edited = graph(5);
    canvas.emit(edited);

    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes[0]?.params['times']).toBe(2);
    expect(workbench.canRedo).toBe(true);

    expect(workbench.redo()).toBe(true);
    expect(workbench.document.nodes[0]?.params['times']).toBe(5);
  });

  it('lists the selected node parameters', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());

    const fields = workbench.select('repeat');

    expect(workbench.selected).toBe('repeat');
    expect(fields.map((field) => field.name)).toContain('times');
    expect(workbench.select(null)).toEqual([]);
  });

  it('opens the parameters of the node the canvas selects', () => {
    const canvas = new FakeCanvas();
    const seen: Array<string | null> = [];
    const workbench = new GraphWorkbench(canvas, graph(), { selected: (nodeId) => seen.push(nodeId) });

    canvas.select('delay');

    expect(workbench.selected).toBe('delay');
    expect(workbench.params.map((field) => field.name)).toEqual(['ms']);
    expect(seen).toEqual(['delay']);
  });

  it('applies a panel edit to the selected node and tells the canvas', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());
    canvas.select('repeat');

    workbench.applyParams('repeat', { times: 7 });

    expect(workbench.params.find((field) => field.name === 'times')?.value).toBe(7);
    expect(canvas.synced).toBe(workbench.document);
  });

  it('brings a node the problem list points at into view and selects it', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());

    workbench.focus('delay');

    expect(workbench.selected).toBe('delay');
    expect(canvas.focused).toBe('delay');
  });

  it('keeps one undo step for a whole drag gesture', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());

    canvas.gesture(true);
    canvas.emit(graph(3));
    canvas.emit(graph(4));
    canvas.emit(graph(5));
    canvas.gesture(false);

    expect(workbench.document.nodes[0]?.params['times']).toBe(5);
    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes[0]?.params['times']).toBe(2);
    expect(workbench.canUndo).toBe(false);
  });

  it('starts a new undo step for the next edit after a gesture', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());

    canvas.gesture(true);
    canvas.emit(graph(3));
    canvas.gesture(false);
    canvas.emit(graph(4));

    workbench.undo();
    expect(workbench.document.nodes[0]?.params['times']).toBe(3);
    workbench.undo();
    expect(workbench.document.nodes[0]?.params['times']).toBe(2);
  });

  it('applies parameter edits onto an undoable document', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());

    workbench.applyParams('repeat', { times: 7 });
    expect(workbench.document.nodes[0]?.params['times']).toBe(7);

    workbench.undo();
    expect(workbench.document.nodes[0]?.params['times']).toBe(2);
  });

  it('projects run rows onto the canvas highlights', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());
    const rows = [{ id: 'repeat', current: true, breakpoint: false, outcome: '', result: '' }] as unknown as RunNode[];

    workbench.setRun(rows);

    expect(canvas.highlights?.get('repeat')?.current).toBe(true);
  });

  it('reports the validation problems of the current graph', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());
    canvas.emit({
      ...graph(),
      nodes: [{ id: 'x', type: 'missing.action', title: '', x: 0, y: 0, params: {}, meta: {}, lists: {} }],
      entry: 'x',
      edges: [],
    });

    expect(workbench.problems.some((entry) => entry.code === 'UnknownAction')).toBe(true);
  });

  it('adds an action node and makes it the entry of an empty graph', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, {
      entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 },
    });

    workbench.addNode('control.delay', 'Delay');

    expect(workbench.document.nodes).toHaveLength(1);
    expect(workbench.document.nodes[0]).toMatchObject({ type: 'control.delay', title: 'Delay' });
    expect(workbench.document.entry).toBe(workbench.document.nodes[0]?.id);
  });

  it('leaves a node the author has not named without a title', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, {
      entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 },
    });

    workbench.addNode('control.delay');

    expect(workbench.document.nodes[0]?.title).toBe('');
  });
});

describe('node clipboard', () => {
  it('copies the selected node with its values and pastes it as one undoable step', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph(7));
    workbench.select('repeat');

    expect(workbench.copySelected()).toBe(true);
    expect(workbench.canPaste).toBe(true);
    expect(workbench.paste()).toBe(true);

    const nodes = workbench.document.nodes;
    expect(nodes).toHaveLength(3);
    const copy = nodes[2]!;
    expect(copy.type).toBe('control.repeat');
    expect(copy.params).toEqual({ times: 7, intervalMs: 10 });
    expect(copy.x).toBe(40);
    expect(workbench.selected).toBe(copy.id);

    // The pasted node is its own: editing the original leaves it alone.
    workbench.applyParams('repeat', { times: 9 });
    expect(workbench.document.nodes[2]!.params['times']).toBe(7);

    // One paste is one step: undo takes the param edit back, not the paste.
    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes).toHaveLength(3);
    expect(workbench.document.nodes[0]!.params['times']).toBe(7);
  });

  it('has nothing to paste before anything was copied', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());

    expect(workbench.canPaste).toBe(false);
    expect(workbench.paste()).toBe(false);
  });

  it('cuts the selected node: it leaves the graph and can be pasted back', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());
    workbench.select('delay');

    expect(workbench.cutSelected()).toBe(true);
    expect(workbench.document.nodes.map((node) => node.id)).toEqual(['repeat']);
    expect(workbench.document.edges).toHaveLength(0);
    expect(workbench.selected).toBeNull();

    expect(workbench.paste()).toBe(true);
    expect(workbench.document.nodes.map((node) => node.type))
      .toEqual(['control.repeat', 'control.delay']);
  });

  it('duplicates the selected node in one step', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());
    workbench.select('delay');

    expect(workbench.duplicateSelected()).toBe(true);
    expect(workbench.document.nodes).toHaveLength(3);
    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes).toHaveLength(2);
  });

  it('removes the selected node with its edges and hands the entry to the step after it', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());
    workbench.select('repeat');

    expect(workbench.removeSelected()).toBe(true);
    expect(workbench.document.nodes.map((node) => node.id)).toEqual(['delay']);
    expect(workbench.document.edges).toHaveLength(0);
    expect(workbench.document.entry).toBe('delay');
  });

  it('does nothing when no node is selected', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());

    expect(workbench.copySelected()).toBe(false);
    expect(workbench.removeSelected()).toBe(false);
    expect(workbench.document.nodes).toHaveLength(2);
  });
});

describe('breakpoint state', () => {
  const row = (over: Partial<RunNode> = {}) => ({
    id: 'n1', breakpoint: false, canBreak: true, current: false, outcome: '', result: '',
    ...over,
  }) as unknown as RunNode;

  it('follows the run row of the macro this page edits', () => {
    expect(breakpointState([row({ breakpoint: true })], 'Macro 1', 'macro 1', 'n1'))
      .toEqual({ armed: true, canBreak: true, holds: true });
    expect(breakpointState([row()], 'Macro 1', 'Macro 1', 'n1'))
      .toEqual({ armed: false, canBreak: true, holds: true });
  });

  it('leaves a row of the same id in somebody else\'s macro alone', () => {
    expect(breakpointState([row({ breakpoint: true })], 'Macro 2', 'Macro 1', 'n1'))
      .toEqual({ armed: false, canBreak: false, holds: false });
    expect(breakpointState([row({ breakpoint: true })], '', '', 'n1'))
      .toEqual({ armed: false, canBreak: false, holds: false });
  });

  it('says no for a row that cannot break, a node the run does not list and no node at all', () => {
    expect(breakpointState([row({ canBreak: false })], 'Macro 1', 'Macro 1', 'n1'))
      .toEqual({ armed: false, canBreak: false, holds: true });
    expect(breakpointState([row()], 'Macro 1', 'Macro 1', 'n9'))
      .toEqual({ armed: false, canBreak: false, holds: true });
    expect(breakpointState([row()], 'Macro 1', 'Macro 1', null))
      .toEqual({ armed: false, canBreak: false, holds: true });
  });
});

function container(): GraphDocument {
  return {
    entry: 'if1',
    nodes: [
      {
        id: 'if1', type: 'control.if', title: '', x: 0, y: 0,
        params: { condition: 'true' }, meta: {}, lists: {},
      },
    ],
    edges: [],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

describe('subgraph views', () => {
  it('opens a child list the node does not have yet and starts it empty', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, container());
    canvas.select('if1');

    expect(workbench.enter('if1', 'then')).toBe(true);
    expect(workbench.trail).toEqual([{ nodeId: 'if1', list: 'then' }]);
    expect(workbench.shown.nodes).toEqual([]);
    expect(canvas.synced).toBe(workbench.shown);
    expect(workbench.canUndo).toBe(true);
    expect(workbench.selected).toBeNull();
  });

  it('refuses a list the action does not declare', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());

    expect(workbench.enter('if1', 'otherwise')).toBe(false);
    expect(workbench.trail).toEqual([]);
    expect(workbench.canUndo).toBe(false);
  });

  it('writes an edit made inside a child list back into the macro', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, container());
    workbench.enter('if1', 'then');

    workbench.addNode('control.delay');

    const branch = workbench.document.nodes[0]?.lists['then'];
    expect(branch?.nodes.map((node) => node.type)).toEqual(['control.delay']);
    expect(branch?.entry).toBe(branch?.nodes[0]?.id);
    expect(workbench.document.nodes).toHaveLength(1);
  });

  it('takes a canvas edit inside a child list as an edit of the macro', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, container());
    workbench.enter('if1', 'then');
    const edited: GraphDocument = {
      ...workbench.shown,
      entry: 'x',
      nodes: [{ id: 'x', type: 'control.note', title: '', x: 0, y: 0, params: {}, meta: {}, lists: {} }],
    };

    canvas.emit(edited);

    expect(workbench.document.nodes[0]?.lists['then']).toBe(edited);
  });

  it('goes back up to the macro and comes down again', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, container());
    workbench.enter('if1', 'then');
    workbench.addNode('control.delay');

    workbench.goTo(0);

    expect(workbench.trail).toEqual([]);
    expect(workbench.shown).toBe(workbench.document);
    expect(canvas.synced).toBe(workbench.document);
    expect(workbench.enter('if1', 'then')).toBe(true);
    expect(workbench.shown.nodes).toHaveLength(1);
  });

  it('falls back to the level that is still there when undo takes the list away', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    workbench.enter('if1', 'then');
    workbench.addNode('control.delay');

    expect(workbench.undo()).toBe(true);
    expect(workbench.trail).toHaveLength(1);
    expect(workbench.undo()).toBe(true);
    expect(workbench.trail).toEqual([]);
    expect(workbench.shown).toBe(workbench.document);
  });

  it('opens the list a problem inside it points at', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, container());
    workbench.enter('if1', 'then');
    workbench.addNode('control.delay');
    const id = workbench.shown.nodes[0]?.id ?? '';
    workbench.goTo(0);

    workbench.focus(id, [{ nodeId: 'if1', list: 'then' }]);

    expect(workbench.trail).toEqual([{ nodeId: 'if1', list: 'then' }]);
    expect(workbench.selected).toBe(id);
    expect(canvas.focused).toBe(id);
  });
});
