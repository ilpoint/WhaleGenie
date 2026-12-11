import { AREA_INSET, LIST_GAP, LIST_TITLE, areaSize, cardSize, listNames, nodeBox } from './graph-card-size.js';
import type { GraphNode } from './graph-model.js';

/**
 * Where a container's child lists sit inside its card. A card is drawn with its own value rows
 * first; every child list then gets a title row and an area the child cards are drawn over, one
 * list after the other. The numbers are the ones `nodeBox` adds up, so a card drawn at that size
 * has its areas exactly where the children are put.
 */
export interface ListArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A point on the card, or a point inside a list's own coordinates. */
export interface Place {
  x: number;
  y: number;
}

/**
 * The area of one child list inside its container's card. The walk starts under the card's own
 * rows; every list takes a title row, its area and a gap to the next list, so the first area
 * starts below the first title row. A list the card does not show counts as one more list after
 * those it does.
 */
export function listArea(node: GraphNode, list: string): ListArea {
  let y = cardSize(node.type).height + LIST_TITLE;
  for (const name of listNames(node)) {
    if (name === list) {
      break;
    }

    y += areaSize(node.lists[name]).height + LIST_TITLE + LIST_GAP;
  }

  const size = areaSize(node.lists[list]);
  return { x: AREA_INSET, y, width: size.width, height: size.height };
}

/** The bounds a child of this list is kept in, as the flow library takes them: two corners, in the card's coordinates. */
export function areaExtent(node: GraphNode, list: string): [[number, number], [number, number]] {
  const area = listArea(node, list);
  return [[area.x, area.y], [area.x + area.width, area.y + area.height]];
}

/** Where a child of this list is drawn on the card: the area's origin plus the place it has in the list. */
export function childPosition(node: GraphNode, list: string, place: Place): Place {
  const area = listArea(node, list);
  return { x: area.x + place.x, y: area.y + place.y };
}

/** The place a child has in its list, read back from where it is drawn on the card. */
export function childOffset(node: GraphNode, list: string, position: Place): Place {
  const area = listArea(node, list);
  return { x: position.x - area.x, y: position.y - area.y };
}

/**
 * A dragged child stays inside its own area: its top left never goes above or left of the area,
 * and its card never past the area's right or bottom edge. A card larger than the area keeps its
 * top left on the area's own corner instead of being pulled backwards.
 */
export function clampToArea(node: GraphNode, list: string, child: GraphNode, position: Place): Place {
  const area = listArea(node, list);
  const box = nodeBox(child);
  return {
    x: keepInside(position.x, area.x, area.x + area.width - box.width),
    y: keepInside(position.y, area.y, area.y + area.height - box.height),
  };
}

/** A value between the two ends; the lower end wins when they are the wrong way round. */
function keepInside(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}
