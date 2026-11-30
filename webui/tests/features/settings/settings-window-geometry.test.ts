import { describe, expect, it } from 'vitest';
import {
  clampRect,
  defaultRect,
  MIN_WINDOW_SIZE,
  moveRect,
  resizeRect,
} from '../../../src/features/settings/settings-window-geometry.js';

const room = { width: 1216, height: 800 };

describe('the settings window geometry', () => {
  it('opens centred in the content area, no larger than it needs to be', () => {
    expect(defaultRect(room)).toEqual({ left: 68, top: 20, width: 1080, height: 760 });
  });

  it('fills an area smaller than the preferred size instead of hanging over its edges', () => {
    const room = { width: 700, height: 420 };
    expect(defaultRect(room)).toEqual({ left: 0, top: 0, width: 700, height: 420 });
  });

  it('keeps the whole window inside the area while it is dragged', () => {
    const rect = { left: 100, top: 100, width: 900, height: 600 };
    expect(moveRect(rect, 400, 300, room)).toEqual({ left: 316, top: 200, width: 900, height: 600 });
    expect(moveRect(rect, -1000, -1000, room)).toEqual({ left: 0, top: 0, width: 900, height: 600 });
  });

  it('stretches vertically from the title bar, moving its top and keeping its bottom', () => {
    const rect = { left: 100, top: 80, width: 800, height: 600 };
    expect(resizeRect(rect, 'top', 0, 60, room))
      .toEqual({ left: 100, top: 140, width: 800, height: 540 });
    expect(resizeRect(rect, 'top', 0, -50, room))
      .toEqual({ left: 100, top: 30, width: 800, height: 650 });
  });

  it('stretches from the bottom edge without moving the top', () => {
    const rect = { left: 100, top: 80, width: 800, height: 600 };
    expect(resizeRect(rect, 'bottom', 0, 100, room))
      .toEqual({ left: 100, top: 80, width: 800, height: 700 });
    expect(resizeRect(rect, 'bottom', 0, 2000, room))
      .toEqual({ left: 100, top: 80, width: 800, height: 720 });
  });

  it('stops at the minimum size instead of collapsing an edge', () => {
    const rect = { left: 100, top: 80, width: MIN_WINDOW_SIZE.width, height: MIN_WINDOW_SIZE.height };
    expect(resizeRect(rect, 'left', 200, 0, room))
      .toEqual({ left: 100, top: 80, width: MIN_WINDOW_SIZE.width, height: MIN_WINDOW_SIZE.height });
    expect(resizeRect(rect, 'bottom', 0, -200, room))
      .toEqual({ left: 100, top: 80, width: MIN_WINDOW_SIZE.width, height: MIN_WINDOW_SIZE.height });
  });

  it('resizes a corner in both directions at once', () => {
    const rect = { left: 100, top: 80, width: 900, height: 600 };
    expect(resizeRect(rect, 'topLeft', 40, 30, room))
      .toEqual({ left: 140, top: 110, width: 860, height: 570 });
    expect(resizeRect(rect, 'bottomRight', 40, 30, room))
      .toEqual({ left: 100, top: 80, width: 940, height: 630 });
  });

  it('fits a remembered window into an area that has since become smaller', () => {
    const rect = { left: 300, top: 240, width: 900, height: 640 };
    expect(clampRect(rect, { width: 760, height: 520 }))
      .toEqual({ left: 0, top: 0, width: 760, height: 520 });
  });
});