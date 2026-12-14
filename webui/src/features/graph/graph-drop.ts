import { listNames } from './graph-card-size.js';
import { childOffset, clampToArea, listArea, type Place } from './graph-flow-nest.js';
import type { GraphDocument, GraphNode, GraphPathStep } from './graph-model.js';

/** The action key a card of the library carries; `text/plain` carries it too, so a drop elsewhere shows a name. */
export const ACTION_MIME = 'application/x-whalegenie-action';

/** What a Subflow card carries beside the action key: the workflow its call node names, as JSON. */
export const CALL_MIME = 'application/x-whalegenie-call';

/** The action a Subflow card adds. */
export const CALL_ACTION = 'control.runMacro';

/** The workflow a call node names: one of the project, or a public Subflow that is copied in first. */
export type SubflowCall =
  | { name: string }
  | { id: string; version: number; source: string };

/** A card of the library on a drag: the action it adds and, for a Subflow card, the workflow it calls. */
export interface DraggedCard {
  type: string;
  call: SubflowCall | null;
}

/** Where a dropped node goes: the path to the list it joins and the place it takes in that list. */
export interface DropPoint {
  path: GraphPathStep[];
  place: Place;
}

/** What the canvas reports when a card was dropped: the card itself and where it lands. */
export interface ActionDrop extends DraggedCard, DropPoint {}

/** The absolute place of a node on the canvas, or null when it is not drawn. */
export type PlaceOf = (path: readonly GraphPathStep[], nodeId: string) => Place | null;

/** Puts a card on a drag: its key in both types the canvas reads and, for a Subflow card, the call it makes. */
export function startDrag(event: DragEvent, type: string, call: SubflowCall | null = null): void {
  const data = event.dataTransfer;
  if (!data) {
    return;
  }

  data.effectAllowed = 'copy';
  data.setData(ACTION_MIME, type);
  data.setData('text/plain', type);
  if (call) {
    data.setData(CALL_MIME, JSON.stringify(call));
  }
}

/** The card a drop carries, or null when the drag was not one of the library's. */
export function readDragged(data: Pick<DataTransfer, 'getData'> | null): DraggedCard | null {
  const type = data?.getData(ACTION_MIME) ?? '';
  return type.length > 0 ? { type, call: readCall(data?.getData(CALL_MIME) ?? '') } : null;
}

/** The call a Subflow card carries, or null when the drag was an ordinary action. */
function readCall(text: string): SubflowCall | null {
  if (text.length === 0) {
    return null;
  }

  try {
    const value = JSON.parse(text) as { name?: unknown; id?: unknown; version?: unknown; source?: unknown };
    if (typeof value.name === 'string' && value.name.length > 0) {
      return { name: value.name };
    }

    if (typeof value.id === 'string' && typeof value.version === 'number' && typeof value.source === 'string') {
      return { id: value.id, version: value.version, source: value.source };
    }
  } catch {
    // Not a card this page wrote.
  }

  return null;
}

/**
 * Where a node dropped at a point of the canvas goes. A point inside a container's list area puts
 * the node into that list at the place it was dropped, kept inside that area, and the innermost
 * list wins. Any other point puts the node into the top level, where it was dropped.
 */
export function dropTarget(document: GraphDocument, type: string, point: Place, placeOf: PlaceOf): DropPoint {
  const child: GraphNode = { id: '', type, title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists: {} };
  const found = search(document, [], point, placeOf, child);
  return found ?? { path: [], place: { x: Math.round(point.x), y: Math.round(point.y) } };
}

/** The innermost list area of this list that holds the point, with the place a node takes in it. */
function search(list: GraphDocument, path: readonly GraphPathStep[], point: Place, placeOf: PlaceOf,
  child: GraphNode): DropPoint | null {
  for (const node of list.nodes) {
    for (const name of listNames(node)) {
      const step = { nodeId: node.id, list: name };
      const held = node.lists[name];
      const deeper = held ? search(held, [...path, step], point, placeOf, child) : null;
      if (deeper) {
        return deeper;
      }

      const origin = placeOf(path, node.id);
      if (!origin) {
        continue;
      }

      const area = listArea(node, name);
      const x = point.x - origin.x;
      const y = point.y - origin.y;
      if (x < area.x || y < area.y || x > area.x + area.width || y > area.y + area.height) {
        continue;
      }

      const offset = childOffset(node, name, clampToArea(node, name, child, { x, y }));
      return { path: [...path, step], place: { x: Math.round(offset.x), y: Math.round(offset.y) } };
    }
  }

  return null;
}
