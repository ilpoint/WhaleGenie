import type { SurfaceWheelAim, SurfaceWheelSnapshot } from '../../shared/bridge/protocol.js';
import { escapeXml, sectorPath } from './wheel-svg.js';

/**
 * The guide is clipped to the circle inscribed in the window's inset rectangle before it reaches
 * the edge. The inset leaves room for the round cap and the dot, and the radial limit keeps the
 * line from running farther into a corner than it does along an axis.
 */
export function clipGuide(centreX: number, centreY: number, x: number, y: number,
  width: number, height: number, inset = 8): { x: number; y: number } {
  const radius = Math.max(0, (Math.min(width, height) / 2) - inset);
  const dx = x - centreX;
  const dy = y - centreY;
  const distance = Math.hypot(dx, dy);
  if (distance <= radius) {
    return { x, y };
  }

  if (distance === 0) {
    return { x: centreX, y: centreY };
  }

  const scale = radius / distance;
  return { x: centreX + dx * scale, y: centreY + dy * scale };
}

export function aimMarkup(snapshot: SurfaceWheelSnapshot, aim: SurfaceWheelAim | null,
  pointer: { x: number; y: number } | null, centreX = snapshot.canvasSize / 2,
  centreY = snapshot.canvasSize / 2, width = snapshot.canvasSize,
  height = snapshot.canvasSize): string {
  return [
    centreLabel(snapshot, aim, centreX, centreY),
    aimedSector(snapshot, aim, centreX, centreY),
    pointer && snapshot.showGuide
      ? guideMarkup(aim, pointer, centreX, centreY, width, height)
      : '',
  ].join('');
}

function centreLabel(snapshot: SurfaceWheelSnapshot, aim: SurfaceWheelAim | null,
  centreX: number, centreY: number): string {
  if (!snapshot.centerName) {
    return '';
  }

  const slot = aim
    ? snapshot.slots.find((candidate) => candidate.ring === aim.ring
      && candidate.index === aim.index)
    : undefined;
  const label = slot && slot.label.length > 0 ? slot.label : snapshot.centerText;
  return '<text class="scene" x="' + centreX + '" y="' + centreY + '">'
    + escapeXml(label) + '</text>';
}

function aimedSector(snapshot: SurfaceWheelSnapshot, aim: SurfaceWheelAim | null,
  centreX: number, centreY: number): string {
  if (!aim) {
    return '';
  }

  const ring = snapshot.rings.find((candidate) => candidate.ring === aim.ring);
  if (!ring) {
    return '';
  }

  return '<path class="sector aimed' + (snapshot.hoverBorder ? ' border' : '')
    + '" d="' + sectorPath(centreX, centreY, ring.from, ring.to, aim.index, ring.count)
    + '"></path>';
}

function guideMarkup(aim: SurfaceWheelAim | null,
  pointer: { x: number; y: number }, centreX: number, centreY: number,
  width: number, height: number): string {
  const end = clipGuide(centreX, centreY, centreX + pointer.x, centreY + pointer.y,
    width, height);
  const extended = aim?.ring === 'extended';
  return '<line class="guide' + (extended ? ' extended' : '') + '" x1="' + centreX
    + '" y1="' + centreY + '" x2="' + end.x.toFixed(2) + '" y2="' + end.y.toFixed(2)
    + '"></line>'
    + '<circle class="guide-dot" cx="' + end.x.toFixed(2) + '" cy="' + end.y.toFixed(2)
    + '" r="' + (extended ? 5 : 3.5) + '"></circle>';
}