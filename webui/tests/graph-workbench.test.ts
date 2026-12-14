import { describe, expect, it } from 'vitest';
import { GraphWorkbench, breakpointState, type WorkbenchCanvas } from '../src/features/graph/graph-workbench.js';
import { cardSize } from '../src/features/graph/graph-card-size.js';
import type { GraphDocument, GraphPathStep } from '../src/features/graph/graph-model.js';
import type { NodeHighlight } from '../src/features/graph/run-highlight.js';
import type { GraphNodeFormResult } from '../src/features/graph/popup/popup-types.js';
import type { RunNode } from '../src/shared/bridge/generated/types.js';

class FakeCanvas implements WorkbenchCanvas {
  synced: GraphDocument | null = null;
  viewPath: readonly GraphPathStep[] = [];
  highlights: Map<string, NodeHighlight> | null = null;
  handler: ((document: GraphDocument) => void) | null = null;
  selectHandler: ((nodeId: string | null) => void) | null = null;
  gestureHandler: ((active: boolean) => void) | null = null;
  focused: string | null = null;
  disposed = false;

  sync(document: GraphDocument): void {
    this.synced = document;
  }

  setViewPath(path: readonly GraphPathStep[]): void {
    this.viewPath = path;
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
      { id: 'repeat', type: 'control.repeat', title: '', x: 0, y: 0, params: { times, intervalMs: 10 }, meta: {}, pins: [], lists: {} },
      { id: 'delay', type: 'control.delay', title: '', x: 120, y: 0, params: {}, meta: {}, pins: [], lists: {} },
    ],
    edges: [
      { id: 'e1', kind: 'exec', from: { node: 'repeat', port: 'exec-out' }, to: { node: 'delay', port: 'exec-in' } },
    ],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

/** A macro of one container that has no child list in the file yet. */
function container(): GraphDocument {
  return {
    entry: 'if1',
    nodes: [
      {
        id: 'if1', type: 'control.if', title: '', x: 0, y: 0,
        params: { condition: 'true' }, meta: {}, pins: [], lists: {},
      },
    ],
    edges: [],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

/** The path into the container's `then` list. */
const THEN: GraphPathStep[] = [{ nodeId: 'if1', list: 'then' }];

describe('graph workbench', () => {
  it('shows the initial document on the canvas', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());

    expect(canvas.synced).toBe(workbench.document);
  });

  it('enters a child list and returns to the parent canvas', () => {
    const canvas = new FakeCanvas();
    const document = container();
    document.nodes[0]!.lists['then'] = graph();
    const workbench = new GraphWorkbench(canvas, document);

    expect(workbench.enterList('if1', 'then')).toBe(true);
    expect(workbench.path).toEqual([{ nodeId: 'if1', list: 'then' }]);
    expect(canvas.viewPath).toEqual([{ nodeId: 'if1', list: 'then' }]);

    expect(workbench.back()).toBe(true);
    expect(workbench.path).toEqual([]);
    expect(canvas.viewPath).toEqual([]);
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

  it('picks a node and reports it to the host', () => {
    const canvas = new FakeCanvas();
    const seen: Array<string | null> = [];
    const workbench = new GraphWorkbench(canvas, graph(), { selected: (nodeId) => seen.push(nodeId) });

    workbench.select('repeat');
    expect(workbench.selected).toBe('repeat');
    workbench.select(null);

    expect(workbench.selected).toBeNull();
    expect(seen).toEqual(['repeat', null]);
  });

  it('takes the node the canvas selects', () => {
    const canvas = new FakeCanvas();
    const seen: Array<string | null> = [];
    const workbench = new GraphWorkbench(canvas, graph(), { selected: (nodeId) => seen.push(nodeId) });

    canvas.select('delay');

    expect(workbench.selected).toBe('delay');
    expect(seen).toEqual(['delay']);
  });

  it('applies a panel edit to the selected node and tells the canvas', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());
    canvas.select('repeat');

    workbench.applyParams('repeat', { times: 7 });

    expect(workbench.document.nodes[0]?.params['times']).toBe(7);
    expect(canvas.synced).toBe(workbench.document);
  });

  it('leaves the document alone for a parameter edit on a node it does not hold', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());
    const before = workbench.document;

    workbench.applyParams('nope', { times: 7 });
    workbench.applyParams('repeat/then/n1', { times: 7 });

    expect(workbench.document).toBe(before);
    expect(workbench.canUndo).toBe(false);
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
      nodes: [{ id: 'x', type: 'missing.action', title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists: {} }],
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

    const id = workbench.addNode('control.delay', 'Delay');

    expect(id).toBe('n1');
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

  it('places a new card clear of the others, so facing pins never cover each other', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, {
      entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 },
    });
    for (let index = 0; index < 7; index++) {
      workbench.addNode('control.delay');
    }
    workbench.addNode('vision.getPixel');

    const boxes = workbench.document.nodes.map((node) => ({ ...cardSize(node.type), x: node.x, y: node.y }));
    for (let left = 0; left < boxes.length; left++) {
      for (let right = left + 1; right < boxes.length; right++) {
        const a = boxes[left];
        const b = boxes[right];
        if (!a || !b) {
          throw new Error('a card is missing');
        }
        const apart = a.x + a.width + 60 <= b.x || b.x + b.width + 60 <= a.x
          || a.y + a.height + 60 <= b.y || b.y + b.height + 60 <= a.y;
        expect(apart).toBe(true);
      }
    }
  });

  it('does not put a new card where a moved card already sits', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, {
      entry: 'a',
      nodes: [{ id: 'a', type: 'control.delay', title: '', x: 240, y: 80, params: {}, meta: {}, pins: [], lists: {} }],
      edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 },
    });

    workbench.addNode('control.delay');

    const added = workbench.document.nodes[1];
    expect(added).toBeDefined();
    expect(added?.x === 240 && added?.y === 80).toBe(false);
  });
});

/** The macro with a data edge that feeds the delay's `ms` from the repeat's `times` result. */
function fedGraph(): GraphDocument {
  const document = graph();
  document.nodes[1]!.params = { ms: 5 };
  document.edges.push({
    id: 'd1', kind: 'data', from: { node: 'repeat', port: 'result:times' }, to: { node: 'delay', port: 'param:ms' },
  });
  return document;
}

/** What the host answers when a node form is confirmed: the whole node as the form leaves it. */
function confirmed(id: string, over: Partial<GraphNodeFormResult['node']> = {},
  feeds: GraphNodeFormResult['feeds'] = [], cut: GraphNodeFormResult['cut'] = [],
  pins: GraphNodeFormResult['pins'] = []): GraphNodeFormResult {
  return {
    isNew: false,
    node: { id, type: 'control.delay', params: {}, meta: {}, lists: {}, ...over },
    feeds,
    cut,
    pins,
  };
}

describe('node form results', () => {
  it('replaces params, meta and lists as one undo step', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, graph());
    const before = workbench.document;

    const written = workbench.applyFormResult('delay', confirmed('delay', {
      params: { ms: 30 },
      meta: { comment: 'wait' },
      lists: { then: { nodes: [{ id: 'inner', type: 'control.note' }] } },
    }));

    expect(written).toBe(true);
    expect(workbench.document.nodes[1]).toMatchObject({
      id: 'delay', type: 'control.delay', title: '', x: 120, y: 0, meta: { comment: 'wait' },
    });
    expect(workbench.document.nodes[1]?.params).toEqual({ ms: 30 });
    expect(workbench.document.nodes[1]?.lists['then']?.nodes.map((node) => node.id)).toEqual(['inner']);
    expect(canvas.synced).toBe(workbench.document);

    // One confirm is one step: a single undo takes the whole form back.
    expect(workbench.undo()).toBe(true);
    expect(workbench.document).toBe(before);
    expect(workbench.canUndo).toBe(false);
  });

  it('keeps the edge of a parameter the form feeds from the source it already has', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), fedGraph());
    const before = workbench.document;

    workbench.applyFormResult('delay',
      confirmed('delay', { params: { ms: 5 } }, [{ param: 'ms', from: { node: 'repeat', port: 'times' } }]));

    expect(workbench.document.edges).toEqual(before.edges);
    expect(workbench.document.edges[1]).toBe(before.edges[1]);
  });

  it('keeps the value a fed parameter holds, whatever the form answers for it', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), fedGraph());

    workbench.applyFormResult('delay',
      confirmed('delay', { params: { ms: 1000 } }, [{ param: 'ms', from: { node: 'repeat', port: 'times' } }]));

    expect(workbench.document.nodes[1]?.params).toEqual({ ms: 5 });
    expect(workbench.document.edges.map((edge) => edge.id)).toEqual(['e1', 'd1']);
  });

  it('cuts the edge of a parameter the form cut, whatever value it holds', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), fedGraph());

    workbench.applyFormResult('delay', confirmed('delay', { params: { ms: 9 } }, [], ['ms']));

    expect(workbench.document.nodes[1]?.params).toEqual({ ms: 9 });
    expect(workbench.document.edges.map((edge) => edge.id)).toEqual(['e1']);
  });

  it('replaces the edge when the form feeds the parameter from another result', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), fedGraph());

    workbench.applyFormResult('delay',
      confirmed('delay', { params: { ms: 5 } }, [{ param: 'ms', from: { node: 'repeat', port: 'intervalMs' } }]));

    expect(workbench.document.edges).toEqual([
      { id: 'e1', kind: 'exec', from: { node: 'repeat', port: 'exec-out' }, to: { node: 'delay', port: 'exec-in' } },
      {
        id: 'e2', kind: 'data', from: { node: 'repeat', port: 'result:intervalMs' },
        to: { node: 'delay', port: 'param:ms' },
      },
    ]);
  });

  it('leaves the edge of a parameter the form says nothing about alone', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), fedGraph());
    const before = workbench.document;

    workbench.applyFormResult('delay', confirmed('delay', { params: { ms: 9 } }));

    expect(workbench.document.edges).toEqual(before.edges);
    expect(workbench.document.edges[1]?.id).toBe('d1');
  });

  it('leaves the document alone for a node the macro does not hold', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), fedGraph());
    const before = workbench.document;

    expect(workbench.applyFormResult('nope', confirmed('delay', { params: { ms: 5 } }))).toBe(false);
    expect(workbench.applyFormResult('repeat/then/n1', confirmed('n1', { params: { ms: 5 } }))).toBe(false);

    expect(workbench.document).toBe(before);
    expect(workbench.canUndo).toBe(false);
  });

  it('writes a node inside a child list back into the macro', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, container());
    const id = workbench.addNode('control.delay', '', THEN) ?? '';

    const written = workbench.applyFormResult(id, confirmed('n1', { params: { ms: 30 } }));

    expect(written).toBe(true);
    expect(workbench.document.nodes).toHaveLength(1);
    expect(workbench.document.nodes[0]?.lists['then']?.nodes[0]?.params).toEqual({ ms: 30 });
    expect(canvas.synced).toBe(workbench.document);

    // Each write is one step: undo takes the form back, the next the list and its node.
    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes[0]?.lists['then']?.nodes[0]?.params).toEqual({ ms: 1000 });
    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes[0]?.lists['then']).toBeUndefined();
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

  it('copies a node of a child list and pastes it into the same list', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const id = workbench.addNode('control.delay', '', THEN) ?? '';
    workbench.select(id);
    workbench.applyParams(id, { ms: 5 });

    expect(workbench.copySelected()).toBe(true);
    expect(workbench.paste()).toBe(true);

    const branch = workbench.document.nodes[0]?.lists['then'];
    expect(branch?.nodes.map((node) => node.id)).toEqual(['n1', 'n2']);
    expect(branch?.nodes[1]?.params).toEqual({ ms: 5 });
    expect(branch?.nodes[1]?.x).toBe(branch!.nodes[0]!.x + 40);
    expect(branch?.nodes[1]?.y).toBe(branch!.nodes[0]!.y + 40);
    expect(workbench.selected).toBe('if1/then/n2');
    expect(workbench.document.nodes).toHaveLength(1);
  });

  it('pastes at the top level when the list a node was copied from is gone', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const id = workbench.addNode('control.delay', '', THEN) ?? '';
    workbench.select(id);
    workbench.copySelected();
    workbench.select('if1');
    workbench.removeSelected();

    expect(workbench.paste()).toBe(true);

    expect(workbench.document.nodes.map((node) => node.type)).toEqual(['control.delay']);
    expect(workbench.selected).toBe('n1');
  });

  it('does nothing for a selection the macro no longer holds', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const id = workbench.addNode('control.delay', '', THEN) ?? '';
    workbench.select(id);
    workbench.undo();

    expect(workbench.removeSelected()).toBe(false);
    expect(workbench.copySelected()).toBe(false);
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

describe('child lists', () => {
  it('adds into a list the file does not have yet, as one undoable step', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, container());
    const before = workbench.document;

    const id = workbench.addNode('control.delay', '', THEN);

    expect(id).toBe('if1/then/n1');
    const branch = workbench.document.nodes[0]?.lists['then'];
    expect(branch?.nodes.map((node) => node.type)).toEqual(['control.delay']);
    expect(branch?.entry).toBe('n1');
    expect(workbench.document.nodes).toHaveLength(1);
    expect(canvas.synced).toBe(workbench.document);

    // One add is one step: a single undo takes the list and its first node away together.
    expect(workbench.undo()).toBe(true);
    expect(workbench.document).toBe(before);
    expect(workbench.document.nodes[0]?.lists['then']).toBeUndefined();
  });

  it('refuses a list the container does not declare', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const before = workbench.document;

    expect(workbench.addNode('control.delay', '', [{ nodeId: 'if1', list: 'otherwise' }])).toBeNull();

    expect(workbench.document).toBe(before);
    expect(workbench.canUndo).toBe(false);
  });

  it('numbers a new node in its own list', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());

    const first = workbench.addNode('control.delay', '', THEN);
    const second = workbench.addNode('control.delay', '', THEN);
    const top = workbench.addNode('control.delay');

    expect(first).toBe('if1/then/n1');
    expect(second).toBe('if1/then/n2');
    expect(top).toBe('n2');
    expect(workbench.document.nodes.map((node) => node.id)).toEqual(['if1', 'n2']);
    expect(workbench.locate(second)?.node.x).not.toBe(workbench.locate(first)?.node.x);
  });

  it('falls back to the top level when the path no longer exists', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    workbench.select('if1');
    expect(workbench.removeSelected()).toBe(true);

    const id = workbench.addNode('control.delay', '', THEN);

    expect(id).toBe('n1');
    expect(workbench.document.nodes.map((node) => node.type)).toEqual(['control.delay']);
  });

  it('takes a canvas edit of the whole macro as it is', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, container());
    workbench.addNode('control.delay', '', THEN);
    const edited: GraphDocument = {
      ...workbench.document,
      nodes: workbench.document.nodes.map((node) => ({ ...node, title: 'renamed' })),
    };

    canvas.emit(edited);

    expect(workbench.document).toBe(edited);
    expect(workbench.document.nodes[0]?.title).toBe('renamed');
    expect(workbench.document.nodes[0]?.lists['then']?.nodes).toHaveLength(1);
  });

  it('removes a node of a child list and hands the entry to the step after it', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const first = workbench.addNode('control.delay', '', THEN) ?? '';
    const second = workbench.addNode('control.delay', '', THEN) ?? '';
    workbench.select(first);

    expect(workbench.removeSelected()).toBe(true);

    const branch = workbench.document.nodes[0]?.lists['then'];
    expect(branch?.nodes.map((node) => node.id)).toEqual(['n2']);
    expect(branch?.entry).toBe('n2');
    expect(workbench.selected).toBeNull();
    expect(workbench.locate(second)?.node.id).toBe('n2');
  });

  it('undoes and redoes an edit of a child list', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const before = workbench.document;
    const id = workbench.addNode('control.delay', '', THEN) ?? '';
    workbench.applyParams(id, { ms: 30 });

    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes[0]?.lists['then']?.nodes[0]?.params).toEqual({ ms: 1000 });
    expect(workbench.undo()).toBe(true);
    expect(workbench.document).toBe(before);
    expect(workbench.locate(id)).toBeNull();

    expect(workbench.redo()).toBe(true);
    expect(workbench.locate(id)?.node.type).toBe('control.delay');
    expect(workbench.redo()).toBe(true);
    expect(workbench.locate(id)?.node.params).toEqual({ ms: 30 });
  });

  it('brings a node of a child list into view by its canvas id', () => {
    const canvas = new FakeCanvas();
    const workbench = new GraphWorkbench(canvas, container());
    const id = workbench.addNode('control.delay', '', THEN) ?? '';
    workbench.select(null);

    workbench.focus(id);

    expect(workbench.selected).toBe('if1/then/n1');
    expect(canvas.focused).toBe('if1/then/n1');
  });
});

describe('locate', () => {
  it('finds a node of the macro and a node of a child list', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const id = workbench.addNode('control.delay', 'Wait', THEN) ?? '';

    const top = workbench.locate('if1');
    expect(top?.path).toEqual([]);
    expect(top?.node.type).toBe('control.if');
    expect(top?.list).toBe(workbench.document);

    const nested = workbench.locate(id);
    expect(nested?.path).toEqual(THEN);
    expect(nested?.node.title).toBe('Wait');
    expect(nested?.list).toBe(workbench.document.nodes[0]?.lists['then']);
  });

  it('answers null for an unknown id, a drawn trigger entry and no id at all', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());

    expect(workbench.locate('nope')).toBeNull();
    expect(workbench.locate('if1/then/n1')).toBeNull();
    expect(workbench.locate('if1/n1')).toBeNull();
    expect(workbench.locate('if1/constructor/n1')).toBeNull();
    expect(workbench.locate('100%')).toBeNull();
    expect(workbench.locate('trigger:t1')).toBeNull();
    expect(workbench.locate(null)).toBeNull();
  });

  it('answers null for a path that is no longer there', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const id = workbench.addNode('control.delay', '', THEN) ?? '';
    expect(workbench.locate(id)).not.toBeNull();

    workbench.select('if1');
    workbench.removeSelected();
    expect(workbench.locate(id)).toBeNull();

    workbench.undo();
    expect(workbench.locate(id)?.node.type).toBe('control.delay');
  });
  it('puts a node exactly where it was dropped, in the list the place names', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());

    const flowId = workbench.addNodeAt('control.delay', THEN, { x: 30, y: 40 });

    expect(flowId).toBe('if1/then/n1');
    const list = workbench.document.nodes[0]?.lists['then'];
    expect(list?.nodes[0]).toMatchObject({ id: 'n1', type: 'control.delay', x: 30, y: 40, params: { ms: 1000 } });
    expect(list?.entry).toBe('n1');
    // The node keeps the place it was given instead of being moved to a free spot.
    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes[0]?.lists['then']).toBeUndefined();
  });

  it('adds a call node that names a workflow', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());

    const flowId = workbench.addNodeAt('control.runMacro', [], { x: 10, y: 20 }, '登录助手', { macro: '登录助手' });

    expect(flowId).toBe('n3');
    expect(workbench.document.nodes[2]).toMatchObject({
      type: 'control.runMacro',
      title: '登录助手',
      x: 10,
      y: 20,
      params: { macro: '登录助手' },
    });
  });

  it('starts a new node with the defaults of its action, under what the caller gives', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), {
      entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 },
    });

    const waiting = workbench.addNode('control.waitUntil') ?? '';
    workbench.addNodeAt('control.delay', [], null, '', { ms: 5 });

    expect(workbench.locate(waiting)?.node).toMatchObject({ params: { intervalMs: 200 }, meta: { timeoutMs: 600000 } });
    expect(workbench.document.nodes[1]?.params).toEqual({ ms: 5 });
    expect(workbench.document.nodes[1]?.meta).toEqual({ onError: 'ask' });
  });

  it('puts a new node after the step the list ends at, as one undo step with its edge', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());

    const id = workbench.addNode('control.note') ?? '';

    expect(id).toBe('n3');
    expect(workbench.document.entry).toBe('repeat');
    expect(workbench.document.edges.map((edge) => [edge.from.node, edge.to.node]))
      .toEqual([['repeat', 'delay'], ['delay', 'n3']]);

    // The node and the edge that puts it after the delay go together.
    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes).toHaveLength(2);
    expect(workbench.document.edges).toHaveLength(1);
  });

  it('keeps the execution edges of a recording and puts its first node after the list ends', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());
    const recorded: GraphDocument = {
      entry: 'r1',
      nodes: [
        { id: 'r1', type: 'control.delay', title: '', x: 0, y: 0, params: { ms: 10 }, meta: {}, pins: [], lists: {} },
        { id: 'r2', type: 'control.delay', title: '', x: 0, y: 0, params: { ms: 20 }, meta: {}, pins: [], lists: {} },
      ],
      edges: [
        { id: 'x1', kind: 'exec', from: { node: 'r1', port: 'exec-out' }, to: { node: 'r2', port: 'exec-in' } },
      ],
      groups: [],
      viewport: { tx: 0, ty: 0, zoom: 1 },
    };

    expect(workbench.mergeNodes(recorded)).toBe(2);

    expect(workbench.document.entry).toBe('repeat');
    expect(workbench.document.nodes.map((node) => node.id)).toEqual(['repeat', 'delay', 'n3', 'n4']);
    expect(workbench.document.edges.map((edge) => [edge.from.node, edge.to.node]))
      .toEqual([['repeat', 'delay'], ['n3', 'n4'], ['delay', 'n3']]);
  });

  it('merges a recording as one undo step, each node with an id and a free spot of its own', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const recorded: GraphDocument = {
      entry: 'r1',
      nodes: [
        { id: 'r1', type: 'control.delay', title: '', x: 0, y: 0, params: { ms: 10 }, meta: {}, pins: [], lists: {} },
        { id: 'r2', type: 'control.delay', title: '', x: 0, y: 0, params: { ms: 20 }, meta: {}, pins: [], lists: {} },
      ],
      edges: [
        { id: 'x1', kind: 'exec', from: { node: 'r1', port: 'exec-out' }, to: { node: 'r2', port: 'exec-in' } },
      ],
      groups: [],
      viewport: { tx: 0, ty: 0, zoom: 1 },
    };

    expect(workbench.mergeNodes(recorded, THEN)).toBe(2);

    const list = workbench.document.nodes[0]?.lists['then'];
    expect(list?.nodes.map((node) => node.id)).toEqual(['n1', 'n2']);
    expect(list?.entry).toBe('n1');
    // The recording's own order is kept between the ids the list gave the nodes.
    expect(list?.edges.map((edge) => [edge.from.node, edge.to.node])).toEqual([['n1', 'n2']]);
    // Each one was placed after the one before it: no card sits on top of another.
    expect(list?.nodes[1]?.x).toBeGreaterThan(list?.nodes[0]?.x ?? 0);
    // The recorded ids are not kept, and the answer shares nothing with the document.
    expect(recorded.nodes[0]?.id).toBe('r1');
    expect(list?.nodes[0]?.params).toEqual({ ms: 10 });

    // The whole recording is one step of the history.
    expect(workbench.undo()).toBe(true);
    expect(workbench.document.nodes[0]?.lists['then']).toBeUndefined();
    expect(workbench.canUndo).toBe(false);
  });

  it('merges nothing when the recording caught no node', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), graph());
    const nothing: GraphDocument = {
      entry: '', nodes: [], edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 },
    };

    expect(workbench.mergeNodes(nothing)).toBe(0);
    expect(workbench.canUndo).toBe(false);
  });

  it('refuses a list the container does not declare', () => {
    const workbench = new GraphWorkbench(new FakeCanvas(), container());
    const recorded: GraphDocument = {
      entry: 'r1',
      nodes: [{ id: 'r1', type: 'control.delay', title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists: {} }],
      edges: [],
      groups: [],
      viewport: { tx: 0, ty: 0, zoom: 1 },
    };

    expect(workbench.mergeNodes(recorded, [{ nodeId: 'if1', list: 'body' }])).toBeNull();
    expect(workbench.addNodeAt('control.delay', [{ nodeId: 'if1', list: 'body' }], { x: 0, y: 0 })).toBeNull();
    expect(workbench.canUndo).toBe(false);
  });
});
