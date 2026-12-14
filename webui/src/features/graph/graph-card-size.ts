import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import type { GraphDocument, GraphNode } from './graph-model.js';

/** What a card measures on the canvas: a fixed width, a title row and one row per value it shows. */
export const CARD_WIDTH = 222;
export const CARD_CHROME = 55;
export const CARD_ROW = 28;

/** A child list drawn inside its container: a title row and an area the child cards sit in. */
export const AREA_INSET = 16;
export const AREA_MIN_WIDTH = 260;
export const AREA_EMPTY_HEIGHT = 72;
export const LIST_TITLE = 28;
export const LIST_GAP = 12;

/** The value rows a card of this action type shows: its parameters and the results it hands back. */
export function cardRows(type: string): number {
  const action = ACTION_SEMANTICS[type];
  return action ? action.summary.length + action.outputs.length : 2;
}

/** The size of a card that holds no child list. */
export function cardSize(type: string): { width: number; height: number } {
  return { width: CARD_WIDTH, height: CARD_CHROME + CARD_ROW * cardRows(type) };
}

/** The child lists a node shows, in catalogue order, then any other list the file holds. */
export function listNames(node: GraphNode): string[] {
  const declared = (ACTION_SEMANTICS[node.type]?.parameters ?? [])
    .filter((parameter) => parameter.shape === 'Steps')
    .map((parameter) => parameter.name);
  return [...declared, ...Object.keys(node.lists).filter((name) => !declared.includes(name))];
}

/** The size of the area one child list's cards need, in the list's own coordinates. */
export function areaSize(list: GraphDocument | undefined): { width: number; height: number } {
  const width = Math.max(0, ...(list?.nodes ?? []).map((node) => node.x + nodeBox(node).width));
  const height = Math.max(0, ...(list?.nodes ?? []).map((node) => node.y + nodeBox(node).height));
  return { width: Math.max(AREA_MIN_WIDTH, width + AREA_INSET), height: Math.max(AREA_EMPTY_HEIGHT, height + AREA_INSET) };
}

/** The size of a flat card: summary/output rows plus one title row per child list, with no child area. */
export function flatBox(node: GraphNode): { width: number; height: number } {
  const card = cardSize(node.type);
  return { width: card.width, height: card.height + listNames(node).length * LIST_TITLE };
}

/** The size of a card as drawn: its own rows plus, for a container, a title and an area per child list. */
export function nodeBox(node: GraphNode): { width: number; height: number } {
  const card = cardSize(node.type);
  const lists = listNames(node);
  if (lists.length === 0) {
    return card;
  }

  let width = card.width;
  let height = card.height;
  for (const name of lists) {
    const area = areaSize(node.lists[name]);
    width = Math.max(width, AREA_INSET + area.width + AREA_INSET);
    height += LIST_TITLE + area.height + LIST_GAP;
  }

  return { width, height: height - LIST_GAP + AREA_INSET };
}
