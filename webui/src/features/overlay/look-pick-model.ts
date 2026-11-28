import type { LookPickRequest } from '../../shared/bridge/generated/types.js';
import { entryParts, entryText, type LookEntry, type PickPoint } from './look-pick-types.js';

export function pointForEntry(text: string, request: LookPickRequest): PickPoint | null {
  const dx = Number(entryParts(text).dx);
  const dy = Number(entryParts(text).dy);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return null;
  }

  return {
    x: request.centreX - request.originX + dx,
    y: request.centreY - request.originY + dy,
  };
}

export function entryAt(text: string, request: LookPickRequest): LookEntry {
  return { text, at: pointForEntry(text, request) };
}

export function offsetAt(point: PickPoint, request: LookPickRequest): { dx: number; dy: number } {
  return {
    dx: request.originX + point.x - request.centreX,
    dy: request.originY + point.y - request.centreY,
  };
}

export function pointText(point: PickPoint, request: LookPickRequest, colour: string): string {
  const { dx, dy } = offsetAt(point, request);
  return `${dx},${dy},${colour}`;
}

export function movedEntry(entry: LookEntry, point: PickPoint, request: LookPickRequest): LookEntry {
  const parts = entryParts(entry.text);
  const { dx, dy } = offsetAt(point, request);
  return {
    text: entryText({ ...parts, dx: String(dx), dy: String(dy) }),
    at: point,
  };
}

export function nearestMarker(entries: LookEntry[], point: PickPoint, distance: number): number | null {
  let nearest = -1;
  let best = distance * distance;
  entries.forEach((entry, index) => {
    if (entry.at === null) {
      return;
    }

    const dx = entry.at.x - point.x;
    const dy = entry.at.y - point.y;
    const squared = dx * dx + dy * dy;
    if (squared <= best) {
      best = squared;
      nearest = index;
    }
  });
  return nearest >= 0 ? nearest : null;
}

export function sampleColour(context: CanvasRenderingContext2D | null,
  point: PickPoint): string | null {
  if (context === null) {
    return null;
  }

  const pixel = context.getImageData(point.x, point.y, 1, 1).data;
  return `#${(((pixel[0] ?? 0) << 16) | ((pixel[1] ?? 0) << 8) | (pixel[2] ?? 0))
    .toString(16).padStart(6, '0').toUpperCase()}`;
}

export type AlternativeResult =
  | { kind: 'done'; entries: LookEntry[]; count: number }
  | { kind: 'repeat' }
  | { kind: 'full' };

export function addAlternative(entries: LookEntry[], index: number,
  colour: string, maximum: number): AlternativeResult {
  const entry = entries[index];
  if (entry === undefined) {
    return { kind: 'repeat' };
  }

  const parts = entryParts(entry.text);
  if (parts.colours.includes(colour)) {
    return { kind: 'repeat' };
  }

  if (parts.colours.length >= maximum) {
    return { kind: 'full' };
  }

  const colours = [...parts.colours, colour];
  return {
    kind: 'done',
    count: colours.length,
    entries: entries.map((row, at) => at === index
      ? { ...row, text: entryText({ ...parts, colours }) }
      : row),
  };
}