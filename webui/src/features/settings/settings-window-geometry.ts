import type { WindowEdge } from '../../shared/window/window-kind.js';

/** A page window sits inside the content area, so its geometry is kept in that area's pixels. */
export interface WindowRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface WindowBounds {
  width: number;
  height: number;
}

export const MIN_WINDOW_SIZE = { width: 820, height: 480 };

const MAX_WINDOW_SIZE = { width: 1080, height: 760 };

/** The gap a fresh window keeps from the edges of the area it opens in. */
const INSET = 16;

function minimum(bounds: WindowBounds): { width: number; height: number } {
  return {
    width: Math.min(MIN_WINDOW_SIZE.width, bounds.width),
    height: Math.min(MIN_WINDOW_SIZE.height, bounds.height),
  };
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/** Centres a fresh window in the area, large enough to work in but never past its edges. */
export function defaultRect(bounds: WindowBounds): WindowRect {
  const min = minimum(bounds);
  const width = Math.max(min.width,
    Math.min(bounds.width, MAX_WINDOW_SIZE.width, bounds.width - INSET * 2));
  const height = Math.max(min.height,
    Math.min(bounds.height, MAX_WINDOW_SIZE.height, bounds.height - INSET * 2));
  return {
    left: Math.round((bounds.width - width) / 2),
    top: Math.round((bounds.height - height) / 2),
    width,
    height,
  };
}

/** Keeps a size and position usable after the area it lives in changed. */
export function clampRect(rect: WindowRect, bounds: WindowBounds): WindowRect {
  const min = minimum(bounds);
  const width = clamp(rect.width, min.width, bounds.width);
  const height = clamp(rect.height, min.height, bounds.height);
  return {
    left: clamp(rect.left, 0, Math.max(0, bounds.width - width)),
    top: clamp(rect.top, 0, Math.max(0, bounds.height - height)),
    width,
    height,
  };
}

/** Moves the whole window, never letting it leave the area behind the title bar and navigation. */
export function moveRect(rect: WindowRect, dx: number, dy: number, bounds: WindowBounds): WindowRect {
  return clampRect({ ...rect, left: rect.left + dx, top: rect.top + dy }, bounds);
}

/**
 * Resizes from one edge or corner. The opposite edge stays put, so the window grows towards the
 * pointer the way a desktop window does; dragging the top edge changes the height and the top.
 */
export function resizeRect(
  rect: WindowRect,
  edge: WindowEdge,
  dx: number,
  dy: number,
  bounds: WindowBounds,
): WindowRect {
  const min = minimum(bounds);
  const left = rect.left;
  const top = rect.top;
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;

  const nextLeft = edge === 'left' || edge === 'topLeft' || edge === 'bottomLeft'
    ? clamp(left + dx, 0, right - min.width)
    : left;
  const nextRight = edge === 'right' || edge === 'topRight' || edge === 'bottomRight'
    ? clamp(right + dx, left + min.width, bounds.width)
    : right;
  const nextTop = edge === 'top' || edge === 'topLeft' || edge === 'topRight'
    ? clamp(top + dy, 0, bottom - min.height)
    : top;
  const nextBottom = edge === 'bottom' || edge === 'bottomLeft' || edge === 'bottomRight'
    ? clamp(bottom + dy, top + min.height, bounds.height)
    : bottom;

  return {
    left: nextLeft,
    top: nextTop,
    width: nextRight - nextLeft,
    height: nextBottom - nextTop,
  };
}