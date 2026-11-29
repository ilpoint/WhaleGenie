import type { LookView } from '../../shared/bridge/generated/types.js';
import { imageScale } from '../look/index.js';
import { entryParts, entryText, type LookEntry, type PickPoint } from './look-pick-types.js';

/** A screen point on the frame as a point in the picture the browser decoded. */
export function framePoint(view: LookView, x: number, y: number): PickPoint {
  const scale = imageScale(view);
  return {
    x: (x - view.originX) * scale,
    y: (y - view.originY) * scale,
  };
}

export function pointForEntry(text: string, view: LookView): PickPoint | null {
  const dx = Number(entryParts(text).dx);
  const dy = Number(entryParts(text).dy);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return null;
  }

  return framePoint(view, view.centreX + dx, view.centreY + dy);
}

export function entryAt(text: string, view: LookView): LookEntry {
  return { text, at: pointForEntry(text, view) };
}

export function offsetAt(point: PickPoint, view: LookView): { dx: number; dy: number } {
  const scale = imageScale(view);
  return {
    dx: Math.round(view.originX + point.x / scale - view.centreX),
    dy: Math.round(view.originY + point.y / scale - view.centreY),
  };
}

export function pointText(point: PickPoint, view: LookView, colour: string): string {
  const { dx, dy } = offsetAt(point, view);
  return `${dx},${dy},${colour}`;
}

export function movedEntry(entry: LookEntry, point: PickPoint, view: LookView): LookEntry {
  const parts = entryParts(entry.text);
  const { dx, dy } = offsetAt(point, view);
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