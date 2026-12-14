import { describe, expect, it } from 'vitest';
import { nodeBox } from '../src/features/graph/graph-card-size.js';
import { childPosition, listArea } from '../src/features/graph/graph-flow-nest.js';
import {
  ACTION_MIME,
  CALL_ACTION,
  CALL_MIME,
  dropTarget,
  readDragged,
  startDrag,
  type PlaceOf,
  type SubflowCall,
} from '../src/features/graph/graph-drop.js';
import type { GraphDocument, GraphNode } from '../src/features/graph/graph-model.js';

/** What a drag carries, the way the browser hands it over to a drop. */
class FakeTransfer {
  effectAllowed = 'none';
  private readonly items = new Map<string, string>();

  setData(type: string, value: string): void {
    this.items.set(type, value);
  }

  getData(type: string): string {
    return this.items.get(type) ?? '';
  }
}

/** A card put on a drag, as the library starts one. */
function drag(type: string, call: SubflowCall | null = null): FakeTransfer {
  const data = new FakeTransfer();
  startDrag({ dataTransfer: data } as unknown as DragEvent, type, call);
  return data;
}

const container: GraphNode = {
  id: 'if1', type: 'control.if', title: '', x: 0, y: 0, params: { condition: 'true' }, meta: {}, pins: [], lists: {},
};

function documentOf(nodes: GraphNode[]): GraphDocument {
  return {
    entry: nodes[0]?.id ?? '',
    nodes,
    edges: [],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

/** The container is drawn at the origin of the canvas. */
const atOrigin: PlaceOf = () => ({ x: 0, y: 0 });

const dropped = (type: string): GraphNode => ({
  id: '', type, title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists: {},
});

describe('graph drop', () => {
  it('puts the action key in both types a drop reads, and no call for an ordinary card', () => {
    const data = drag('control.delay');

    expect(data.effectAllowed).toBe('copy');
    expect(data.getData(ACTION_MIME)).toBe('control.delay');
    // A drop outside the canvas still shows the name of the action.
    expect(data.getData('text/plain')).toBe('control.delay');
    expect(readDragged(data)).toEqual({ type: 'control.delay', call: null });
  });

  it('carries the workflow a Subflow card calls: one of the project, or a public one by id', () => {
    expect(readDragged(drag(CALL_ACTION, { name: '登录助手' })))
      .toEqual({ type: CALL_ACTION, call: { name: '登录助手' } });
    expect(readDragged(drag(CALL_ACTION, { id: 'public.tidy', version: 3, source: 'local' })))
      .toEqual({ type: CALL_ACTION, call: { id: 'public.tidy', version: 3, source: 'local' } });
  });

  it('reads no card from a drag the library did not start', () => {
    expect(readDragged(new FakeTransfer())).toBeNull();
    expect(readDragged(null)).toBeNull();

    const foreign = new FakeTransfer();
    foreign.setData(ACTION_MIME, 'control.delay');
    foreign.setData(CALL_MIME, 'not a card');
    // The action still comes through; a call this page cannot read is left out.
    expect(readDragged(foreign)).toEqual({ type: 'control.delay', call: null });
  });

  it('puts a node dropped on the open canvas at the top level, where it was dropped', () => {
    const target = dropTarget(documentOf([container]), 'control.delay', { x: 400.4, y: 300.6 }, atOrigin);

    expect(target).toEqual({ path: [], place: { x: 400, y: 301 } });
  });

  it('puts a node dropped inside a list area into that list, kept inside the area', () => {
    const area = listArea(container, 'then');

    const target = dropTarget(documentOf([container]), 'control.delay',
      { x: area.x + 60, y: area.y + 40 }, atOrigin);

    expect(target.path).toEqual([{ nodeId: 'if1', list: 'then' }]);
    const box = nodeBox(dropped('control.delay'));
    expect(target.place.x).toBeGreaterThanOrEqual(0);
    expect(target.place.x + box.width).toBeLessThanOrEqual(area.width);
    // The area is shorter than the card: its corner stays on the area's own corner.
    expect(target.place.y).toBeGreaterThanOrEqual(0);
    expect(target.place.y).toBeLessThanOrEqual(area.height);
  });

  it('takes the innermost list that holds the point', () => {
    const inner: GraphNode = { ...container, id: 'if2', x: 10, y: 20 };
    const outer: GraphNode = {
      ...container,
      lists: {
        then: {
          entry: 'if2',
          nodes: [inner],
          edges: [],
          groups: [],
          viewport: { tx: 0, ty: 0, zoom: 1 },
        },
      },
    };
    const innerAt = childPosition(outer, 'then', { x: inner.x, y: inner.y });
    const placeOf: PlaceOf = (path) => (path.length === 0 ? { x: 0, y: 0 } : innerAt);
    const area = listArea(inner, 'then');

    const target = dropTarget(documentOf([outer]), 'control.delay',
      { x: innerAt.x + area.x + 30, y: innerAt.y + area.y + 30 }, placeOf);

    expect(target.path).toEqual([{ nodeId: 'if1', list: 'then' }, { nodeId: 'if2', list: 'then' }]);
  });

  it('leaves a container that is not drawn out of it: the node joins the top level', () => {
    const target = dropTarget(documentOf([container]), 'control.delay', { x: 10, y: 10 }, () => null);

    expect(target).toEqual({ path: [], place: { x: 10, y: 10 } });
  });
});
