// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { aimMarkup, clipGuide } from '../../../src/features/overlay/wheel-aim.js';
import { demoSurfaceWheel } from '../../../src/shared/bridge/mock-fixtures.js';

describe('wheel aim layer', () => {
  it('draws the guide from the pointer even while no sector is aimed', () => {
    const markup = aimMarkup(demoSurfaceWheel, null, { x: 300, y: 10 });

    expect(markup).toContain('<line class="guide"');
    expect(markup).toContain('x2="720.00"');
    expect(markup).toContain('y2="430.00"');
    expect(markup).not.toContain('class="sector aimed');
  });

  it('draws the aimed sector independently of the guide', () => {
    const markup = aimMarkup(demoSurfaceWheel,
      { ring: 'inner', index: 0, x: 200, y: 0 }, { x: 200, y: 0 });

    expect(markup).toContain('class="sector aimed');
    expect(markup).toContain('<line class="guide"');
  });

  it('leaves an empty aim layer when there is no pointer', () => {
    expect(aimMarkup({ ...demoSurfaceWheel, centerName: false }, null, null)).toBe('');
  });

  it('stops a guide at the safe circle instead of letting the window cut it', () => {
    const markup = aimMarkup(demoSurfaceWheel, null, { x: 1000, y: 10 },
      642, 642, 1284, 1284);

    expect(markup).toContain('x2="1275.97"');
  });

  it('clips a ray to the inset circle without moving an inside point', () => {
    expect(clipGuide(100, 100, 150, 120, 200, 200)).toEqual({ x: 150, y: 120 });
    expect(clipGuide(100, 100, 300, 100, 200, 200)).toEqual({ x: 192, y: 100 });
    const diagonal = clipGuide(100, 100, 200, 200, 200, 200);
    expect(Math.hypot(diagonal.x - 100, diagonal.y - 100)).toBeCloseTo(92, 5);
  });
});