import type { LookView } from '../../shared/bridge/generated/types.js';
import type { LookCamera, LookEntry, PickPoint } from './look-types.js';

/** How many image pixels one original frame pixel became in the picture the page draws. */
export function imageScale(view: LookView): number {
  return view.frameWidth > 0 ? view.imageWidth / view.frameWidth : 1;
}

export interface LookPalette {
  area: string;
  candidate: string;
  hit: string;
  target: string;
  added: string;
  selected: string;
  foreground: string;
  background: string;
}

export function lookPalette(element: HTMLElement): LookPalette {
  const style = getComputedStyle(element);
  const token = (name: string, fallback: string) =>
    style.getPropertyValue(name).trim() || fallback;
  return {
    area: token('--colorNeutralForeground3', '#8A8886'),
    candidate: token('--colorPaletteYellowBackground3', '#FFD400'),
    hit: token('--colorPaletteGreenBackground3', '#3FBF5F'),
    target: token('--colorPaletteRedBackground3', '#FF3B30'),
    added: token('--colorPaletteGreenBackground3', '#3FBF5F'),
    selected: token('--colorPaletteRedBackground3', '#FF3B30'),
    foreground: token('--colorNeutralForegroundOnBrand', '#FFFFFF'),
    background: token('--colorNeutralBackground1', '#FFFFFF'),
  };
}

/**
 * Fit the whole picture into the card. The picker keeps a small picture at its own size, where a
 * pixel is a pixel; the read-only viewer enlarges it, because a reference picture is often a few
 * dozen pixels across and a postage stamp in the middle of an empty card is not a look.
 */
export function fitLook(view: LookView, wrap: HTMLElement, enlarge = false): {
  zoom: number;
  camera: LookCamera;
} {
  const width = Math.max(1, wrap.clientWidth);
  const height = Math.max(1, wrap.clientHeight);
  const limit = enlarge ? 8 : 1;
  const zoom = Math.max(0.1, Math.min(limit, width / Math.max(1, view.imageWidth),
    height / Math.max(1, view.imageHeight)));
  if (!enlarge) {
    return { zoom, camera: { x: 0, y: 0 } };
  }

  return {
    zoom,
    camera: {
      x: (view.imageWidth - (width / zoom)) / 2,
      y: (view.imageHeight - (height / zoom)) / 2,
    },
  };
}

export function clampLookCamera(wrap: HTMLElement, view: LookView,
  zoom: number, camera: LookCamera): LookCamera {
  const visibleWidth = Math.max(1, wrap.clientWidth) / zoom;
  const visibleHeight = Math.max(1, wrap.clientHeight) / zoom;
  return {
    x: visibleWidth >= view.imageWidth
      ? (view.imageWidth - visibleWidth) / 2
      : Math.max(0, Math.min(view.imageWidth - visibleWidth, camera.x)),
    y: visibleHeight >= view.imageHeight
      ? (view.imageHeight - visibleHeight) / 2
      : Math.max(0, Math.min(view.imageHeight - visibleHeight, camera.y)),
  };
}

/**
 * Draw only the visible crop into a viewport-sized canvas. The canvas never grows with the
 * zoom, so a 4K screenshot at 16x is still a card-sized paint, not a 60k-pixel surface.
 */
export function drawLookBoard(
  canvas: HTMLCanvasElement,
  wrap: HTMLElement,
  view: LookView,
  image: HTMLImageElement | null,
  imageReady: boolean,
  zoom: number,
  camera: LookCamera,
): void {
  const width = Math.max(1, wrap.clientWidth);
  const height = Math.max(1, wrap.clientHeight);
  const ratio = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  const context = canvas.getContext('2d');
  if (context === null) {
    return;
  }

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  if (!imageReady || image === null) {
    return;
  }

  const left = Math.max(0, camera.x);
  const top = Math.max(0, camera.y);
  const right = Math.min(view.imageWidth, camera.x + width / zoom);
  const bottom = Math.min(view.imageHeight, camera.y + height / zoom);
  if (right <= left || bottom <= top) {
    return;
  }

  context.imageSmoothingEnabled = zoom < 1;
  context.drawImage(image, left, top, right - left, bottom - top,
    (left - camera.x) * zoom, (top - camera.y) * zoom,
    (right - left) * zoom, (bottom - top) * zoom);
}

interface MarkerSpace {
  width: number;
  height: number;
  x(imageX: number): number;
  y(imageY: number): number;
  visible(x: number, y: number): boolean;
}

export function drawLookMarkers(
  canvas: HTMLCanvasElement,
  wrap: HTMLElement,
  view: LookView,
  entries: LookEntry[],
  selected: number,
  picked: PickPoint | null,
  zoom: number,
  camera: LookCamera,
  palette: LookPalette,
  highlight = -1,
  visible: boolean[] | null = null,
): void {
  const width = Math.max(1, wrap.clientWidth);
  const height = Math.max(1, wrap.clientHeight);
  const ratio = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  const context = canvas.getContext('2d');
  if (context === null) {
    return;
  }

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  const space: MarkerSpace = {
    width,
    height,
    x: (imageX) => (imageX - camera.x) * zoom,
    y: (imageY) => (imageY - camera.y) * zoom,
    visible: (x, y) => x >= -12 && y >= -12 && x <= width + 12 && y <= height + 12,
  };
  const cell = Math.max(4, zoom);

  drawMarks(context, view, zoom, space, palette, highlight, visible);
  drawCentre(context, view, cell, space, palette);
  entries.forEach((entry, index) => {
    if (entry.at !== null) {
      drawEntryMarker(context, entry.at, index, index === selected, cell, space, palette);
    }
  });
  drawPicked(context, picked, space, palette);
}

function roleColour(role: string, palette: LookPalette): string {
  switch (role) {
    case 'hit':
      return palette.hit;
    case 'candidate':
      return palette.candidate;
    case 'target':
      return palette.target;
    default:
      return palette.area;
  }
}

function drawMarks(context: CanvasRenderingContext2D, view: LookView, zoom: number,
  space: MarkerSpace, palette: LookPalette, highlight: number,
  visible: boolean[] | null): void {
  const scale = imageScale(view);
  view.marks.forEach((mark, index) => {
    if (visible !== null && visible[index] === false) {
      return;
    }

    const chosen = index + 1 === view.chosenIndex;
    const x = space.x((mark.x - view.originX) * scale);
    const y = space.y((mark.y - view.originY) * scale);
    context.strokeStyle = roleColour(mark.role, palette);
    context.lineWidth = index === highlight ? 3 : chosen ? 2 : 1.25;
    const width = Math.max(1, mark.width * scale * zoom);
    const height = Math.max(1, mark.height * scale * zoom);
    if (mark.role === 'target') {
      const centreX = x + width / 2;
      const centreY = y + height / 2;
      context.beginPath();
      context.moveTo(centreX - 6, centreY);
      context.lineTo(centreX + 6, centreY);
      context.moveTo(centreX, centreY - 6);
      context.lineTo(centreX, centreY + 6);
      context.stroke();
      return;
    }

    context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  });
}

function drawCentre(context: CanvasRenderingContext2D, view: LookView, cell: number,
  space: MarkerSpace, palette: LookPalette): void {
  const scale = imageScale(view);
  const x = space.x((view.centreX - view.originX) * scale + 0.5);
  const y = space.y((view.centreY - view.originY) * scale + 0.5);
  if (!space.visible(x, y)) {
    return;
  }

  context.strokeStyle = palette.candidate;
  context.lineWidth = 1.25;
  context.strokeRect(x - cell / 2, y - cell / 2, cell, cell);
}

function drawEntryMarker(context: CanvasRenderingContext2D, at: PickPoint, index: number,
  selected: boolean, cell: number, space: MarkerSpace, palette: LookPalette): void {
  const x = space.x(at.x + 0.5);
  const y = space.y(at.y + 0.5);
  if (!space.visible(x, y)) {
    return;
  }

  context.strokeStyle = selected ? palette.selected : palette.added;
  context.lineWidth = selected ? 2 : 1.25;
  context.strokeRect(x - cell / 2, y - cell / 2, cell, cell);
  context.font = '600 11px "Segoe UI", sans-serif';
  context.textAlign = 'left';
  context.textBaseline = 'bottom';
  context.lineWidth = 2.5;
  context.strokeStyle = 'rgba(0, 0, 0, 0.78)';
  context.strokeText(String(index + 1), x + cell / 2 + 2, y - 5);
  context.fillStyle = palette.foreground;
  context.fillText(String(index + 1), x + cell / 2 + 2, y - 5);
}

function drawPicked(context: CanvasRenderingContext2D, picked: PickPoint | null,
  space: MarkerSpace, palette: LookPalette): void {
  if (picked === null) {
    return;
  }

  const x = space.x(picked.x + 0.5);
  const y = space.y(picked.y + 0.5);
  if (!space.visible(x, y)) {
    return;
  }

  context.strokeStyle = palette.hit;
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(x - 7, y);
  context.lineTo(x + 7, y);
  context.moveTo(x, y - 7);
  context.lineTo(x, y + 7);
  context.stroke();
}

export function lookBoardPointAt(
  canvas: HTMLCanvasElement,
  view: LookView,
  clientX: number,
  clientY: number,
  zoom: number,
  camera: LookCamera,
): PickPoint | null {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(camera.x + (clientX - rect.left) / zoom);
  const y = Math.floor(camera.y + (clientY - rect.top) / zoom);
  if (x < 0 || y < 0 || x >= view.imageWidth || y >= view.imageHeight) {
    return null;
  }

  return { x, y };
}

function crosshair(context: CanvasRenderingContext2D, size: number, left: number,
  right: number, top: number, bottom: number): void {
  const x = (left + right) / 2;
  const y = (top + bottom) / 2;
  context.beginPath();
  context.moveTo(0, y);
  context.lineTo(left, y);
  context.moveTo(right, y);
  context.lineTo(size, y);
  context.moveTo(x, 0);
  context.lineTo(x, top);
  context.moveTo(x, bottom);
  context.lineTo(x, size);
  context.stroke();
}

export function drawLookLoupe(
  loupe: HTMLCanvasElement,
  wrap: HTMLElement,
  sourceContext: CanvasRenderingContext2D,
  view: LookView,
  clientX: number,
  clientY: number,
  point: PickPoint,
  palette: LookPalette,
): void {
  const context = loupe.getContext('2d');
  if (context === null) {
    return;
  }

  const cells = 9;
  const size = 96;
  const cell = Math.ceil(size / cells);
  context.imageSmoothingEnabled = false;
  context.fillStyle = palette.background;
  context.fillRect(0, 0, size, size);
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const sx = point.x - Math.floor(cells / 2) + column;
      const sy = point.y - Math.floor(cells / 2) + row;
      if (sx < 0 || sy < 0 || sx >= view.imageWidth || sy >= view.imageHeight) {
        continue;
      }

      const pixel = sourceContext.getImageData(sx, sy, 1, 1).data;
      context.fillStyle = `rgb(${pixel[0] ?? 0}, ${pixel[1] ?? 0}, ${pixel[2] ?? 0})`;
      context.fillRect(column * cell, row * cell, cell, cell);
    }
  }

  const middle = Math.floor(cells / 2);
  const cellLeft = middle * cell;
  const cellTop = middle * cell;
  const cellRight = cellLeft + cell;
  const cellBottom = cellTop + cell;
  context.strokeStyle = 'rgba(0, 0, 0, 0.75)';
  context.lineWidth = 3;
  crosshair(context, size, cellLeft, cellRight, cellTop, cellBottom);
  context.strokeStyle = palette.foreground;
  context.lineWidth = 1;
  crosshair(context, size, cellLeft, cellRight, cellTop, cellBottom);
  context.strokeRect(cellLeft + 0.5, cellTop + 0.5, cell - 1, cell - 1);

  const rect = wrap.getBoundingClientRect();
  const left = Math.min(Math.max(rect.left, clientX + 16),
    Math.max(rect.left, rect.right - size));
  const top = Math.min(Math.max(rect.top, clientY + 16),
    Math.max(rect.top, rect.bottom - size));
  loupe.style.left = `${left}px`;
  loupe.style.top = `${top}px`;
  loupe.hidden = false;
}