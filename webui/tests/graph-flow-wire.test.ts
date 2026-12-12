import { afterEach, describe, expect, it } from 'vitest';
import { FlowCanvas, type WireEnd } from '../src/features/graph/graph-flow-canvas.js';
import { parseGraph, type GraphDocument, type GraphEdge } from '../src/features/graph/graph-model.js';

/**
 * A wire let go over a card. The library joins a wire that ends on a port; over a card the canvas
 * offers the parameters the result fits, and joins the one that is chosen.
 */
const mounted: FlowCanvas[] = [];

afterEach(() => {
  for (const canvas of mounted.splice(0)) {
    canvas.dispose();
  }
});

function mount(document: GraphDocument): { canvas: FlowCanvas; changes: GraphDocument[] } {
  const host = window.document.createElement('div');
  window.document.body.append(host);
  const canvas = new FlowCanvas(host);
  mounted.push(canvas);
  const changes: GraphDocument[] = [];
  canvas.onChange((next) => changes.push(next));
  canvas.sync(document);
  return { canvas, changes };
}

function wire(from: string, handle: string, onPort = false): WireEnd {
  return {
    isValid: false,
    fromNode: { id: from },
    fromHandle: { id: handle },
    toHandle: onPort ? { id: 'param:whatever' } : null,
  };
}

/** The elements under the pointer: the card of a node, a port inside a card, or the empty canvas. */
function under(to: string | null, onPort = false): EventTarget[] {
  const pane = window.document.createElement('div');
  pane.className = 'react-flow__pane';
  if (to === null) {
    return [pane];
  }

  const card = window.document.createElement('div');
  card.className = 'react-flow__node';
  card.setAttribute('data-id', to);
  if (!onPort) {
    return [window.document.createElement('span'), card, pane];
  }

  const port = window.document.createElement('div');
  port.className = 'react-flow__handle';
  return [port, card, pane];
}

function dataEdges(document: GraphDocument): GraphEdge[] {
  return document.edges.filter((edge) => edge.kind === 'data');
}

function two(): GraphDocument {
  return parseGraph({
    entry: 'a',
    nodes: [{ id: 'a', type: 'vision.findImage' }, { id: 'b', type: 'input.mouseClick' }],
    edges: [{ id: 'x1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'b', port: 'exec-in' } }],
  });
}

describe('a wire let go over a card', () => {
  it('offers the parameters of the card the result fits', () => {
    const { canvas, changes } = mount(two());

    const choice = canvas.wireDropped(wire('a', 'result:match'), under('b', false), 10, 20);

    expect(choice).toEqual({
      x: 10, y: 20, source: 'a', sourceHandle: 'result:match', target: 'b', parameters: ['window', 'place'],
    });
    expect(changes).toEqual([]);
  });

  it('joins the parameter that is chosen', () => {
    const { canvas, changes } = mount(two());
    const choice = canvas.wireDropped(wire('a', 'result:match'), under('b', false), 10, 20);

    canvas.joined(choice!, 'place');

    expect(dataEdges(changes.at(-1)!)).toEqual([
      {
        id: expect.any(String), kind: 'data',
        from: { node: 'a', port: 'result:match' }, to: { node: 'b', port: 'param:place' },
      },
    ]);
  });

  it('joins the one parameter that fits at once', () => {
    const document = parseGraph({
      entry: 'a',
      nodes: [{ id: 'a', type: 'control.waitUntil' }, { id: 'c', type: 'control.delay' }],
      edges: [{ id: 'x1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'c', port: 'exec-in' } }],
    });
    const { canvas, changes } = mount(document);

    expect(canvas.wireDropped(wire('a', 'result:elapsed'), under('c', false), 10, 20)).toBeNull();
    expect(dataEdges(changes.at(-1)!)).toEqual([
      {
        id: expect.any(String), kind: 'data',
        from: { node: 'a', port: 'result:elapsed' }, to: { node: 'c', port: 'param:ms' },
      },
    ]);
  });

  it('leaves a wire alone that ended on a port, on nothing or from an execution port', () => {
    const { canvas, changes } = mount(two());

    expect(canvas.wireDropped(wire('a', 'result:match', true), under('b', true), 10, 20)).toBeNull();
    expect(canvas.wireDropped(wire('a', 'result:match'), under(null, false), 10, 20)).toBeNull();
    expect(canvas.wireDropped(wire('a', 'exec-out'), under('b', false), 10, 20)).toBeNull();
    expect(canvas.wireDropped(wire('a', 'result:nope'), under('b', false), 10, 20)).toBeNull();
    expect(changes).toEqual([]);
  });

  it('offers nothing for a result no parameter of the card fits', () => {
    const document = parseGraph({
      entry: 'a',
      nodes: [{ id: 'a', type: 'vision.findImage' }, { id: 'c', type: 'control.delay' }],
      edges: [{ id: 'x1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'c', port: 'exec-in' } }],
    });
    const { canvas, changes } = mount(document);

    expect(canvas.wireDropped(wire('a', 'result:match'), under('c', false), 10, 20)).toBeNull();
    expect(changes).toEqual([]);
  });

  it('offers nothing across subgraphs', () => {
    const document = parseGraph({
      entry: 'a',
      nodes: [
        { id: 'a', type: 'vision.findImage' },
        { id: 'if1', type: 'control.if', lists: { then: { nodes: [{ id: 'in', type: 'input.mouseClick' }] } } },
      ],
      edges: [],
    });
    const { canvas, changes } = mount(document);

    expect(canvas.wireDropped(wire('a', 'result:match'), under('if1/then/in', false), 10, 20)).toBeNull();
    expect(changes).toEqual([]);
  });
});
