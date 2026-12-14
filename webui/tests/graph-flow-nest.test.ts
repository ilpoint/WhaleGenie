import { describe, expect, it } from 'vitest';
import {
  AREA_EMPTY_HEIGHT,
  AREA_INSET,
  AREA_MIN_WIDTH,
  LIST_GAP,
  LIST_TITLE,
  cardSize,
  nodeBox,
} from '../src/features/graph/graph-card-size.js';
import {
  areaExtent,
  childOffset,
  childPosition,
  clampToArea,
  listArea,
} from '../src/features/graph/graph-flow-nest.js';
import type { GraphDocument, GraphNode } from '../src/features/graph/graph-model.js';

function node(id: string, type: string, lists: Record<string, GraphDocument> = {}): GraphNode {
  return { id, type, title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists };
}

function list(nodes: GraphNode[]): GraphDocument {
  return { entry: nodes[0]?.id ?? '', nodes, edges: [], groups: [], viewport: { tx: 0, ty: 0, zoom: 1 } };
}

/** How tall a card of each kind is: a branch shows one row, a delay two. */
const BRANCH = cardSize('control.if').height;
const STEP = cardSize('control.delay').height;

describe('graph flow nest', () => {
  it('gives a container without children an empty area per list it declares', () => {
    const branch = node('b', 'control.if');
    const then = listArea(branch, 'then');
    const otherwise = listArea(branch, 'else');

    // An area starts under the card's own rows and the title row of its list.
    expect(then).toEqual({ x: AREA_INSET, y: BRANCH + LIST_TITLE, width: AREA_MIN_WIDTH, height: AREA_EMPTY_HEIGHT });
    expect(otherwise).toEqual({
      x: AREA_INSET,
      y: then.y + AREA_EMPTY_HEIGHT + LIST_GAP + LIST_TITLE,
      width: AREA_MIN_WIDTH,
      height: AREA_EMPTY_HEIGHT,
    });
    // The card ends one inset below its last area.
    expect(nodeBox(branch)).toEqual({
      width: AREA_INSET + AREA_MIN_WIDTH + AREA_INSET,
      height: otherwise.y + AREA_EMPTY_HEIGHT + AREA_INSET,
    });
  });

  it('gives a container with one list of its own an area under its rows', () => {
    const loop = node('r', 'does.not.exist', { body: list([]) });
    const area = listArea(loop, 'body');

    expect(area).toEqual({
      x: AREA_INSET, y: cardSize('does.not.exist').height + LIST_TITLE, width: AREA_MIN_WIDTH, height: AREA_EMPTY_HEIGHT,
    });
    expect(nodeBox(loop)).toEqual({ width: 292, height: area.y + AREA_EMPTY_HEIGHT + AREA_INSET });
  });

  it('moves the second area down for a tall child in the first', () => {
    const tall = { ...node('t', 'control.delay'), x: 10, y: 150 };
    const short = node('s', 'control.delay');
    const branch = node('b', 'control.if', { then: list([tall]), else: list([short]) });
    const then = listArea(branch, 'then');
    const otherwise = listArea(branch, 'else');

    // The first area is as tall as its furthest card plus the inset; the second follows it.
    expect(then).toEqual({ x: 16, y: BRANCH + LIST_TITLE, width: 260, height: 150 + STEP + AREA_INSET });
    expect(otherwise).toEqual({
      x: 16, y: then.y + then.height + LIST_GAP + LIST_TITLE, width: 260, height: STEP + AREA_INSET,
    });
    expect(nodeBox(branch)).toEqual({ width: 292, height: otherwise.y + otherwise.height + AREA_INSET });
  });

  it('converts a child place to where it is drawn and back', () => {
    const branch = node('b', 'control.if', { then: list([{ ...node('c', 'control.delay'), x: 10, y: 150 }]) });
    const drawn = childPosition(branch, 'then', { x: 10, y: 150 });

    expect(drawn).toEqual({ x: 26, y: BRANCH + LIST_TITLE + 150 });
    expect(childOffset(branch, 'then', drawn)).toEqual({ x: 10, y: 150 });
    expect(areaExtent(branch, 'then')).toEqual([[16, BRANCH + LIST_TITLE], [276, BRANCH + LIST_TITLE + 150 + STEP + AREA_INSET]]);
  });

  it('keeps a dragged child inside the area of its list', () => {
    const child = { ...node('c', 'control.delay'), x: 10, y: 150 };
    const branch = node('b', 'control.if', { then: list([child]) });
    const area = listArea(branch, 'then');
    const right = area.x + area.width - 222;
    const bottom = area.y + area.height - STEP;

    // Inside the area nothing changes.
    expect(clampToArea(branch, 'then', child, { x: 30, y: 200 })).toEqual({ x: 30, y: 200 });
    // The top left never goes above or left of the area.
    expect(clampToArea(branch, 'then', child, { x: -100, y: -100 })).toEqual({ x: area.x, y: area.y });
    expect(clampToArea(branch, 'then', child, { x: 0, y: area.y - 10 })).toEqual({ x: area.x, y: area.y });
    // The card never goes past the right or bottom edge.
    expect(clampToArea(branch, 'then', child, { x: 5000, y: 5000 })).toEqual({ x: right, y: bottom });
    expect(clampToArea(branch, 'then', child, { x: 260, y: 350 })).toEqual({ x: right, y: bottom });
  });

  it('keeps a card larger than the area it is put in on the corner of that area', () => {
    // The area was drawn for a small step; the card that is moved in it has since grown a list.
    const wide = node('w', 'control.if', { then: list([node('g', 'control.delay')]) });
    const branch = node('b', 'control.if', { then: list([node('s', 'control.delay')]) });

    expect(nodeBox(wide).width).toBeGreaterThan(AREA_MIN_WIDTH);
    expect(clampToArea(branch, 'then', wide, { x: 5000, y: 5000 })).toEqual({ x: AREA_INSET, y: BRANCH + LIST_TITLE });
  });
});
