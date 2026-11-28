import type { LookPickRequest } from '../../shared/bridge/generated/types.js';
import type { LookCamera, LookEntry, PickPoint } from './look-pick-types.js';

export interface LookPalette {
  box: string;
  centre: string;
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
    box: token('--colorStrokeFocus2', '#0A84FF'),
    centre: token('--colorPaletteYellowBackground3', '#FFD400'),
    added: token('--colorPaletteGreenBackground3', '#3FBF5F'),
    selected: token('--colorPaletteRedBackground3', '#FF3B30'),
    foreground: token('--colorNeutralForegroundOnBrand', '#FFFFFF'),
    background: token('--colorNeutralBackground1', '#FFFFFF'),
  };
}

/** Fit the whole picture into the card; small pictures are centred instead of enlarged. */
export function fitLook(request: LookPickRequest, wrap: HTMLElement): {
  zoom: number;
  camera: LookCamera;
} {
  const width = Math.max(1, wrap.clientWidth);
  const height = Math.max(1, wrap.clientHeight);
  const zoom = Math.max(0.1, Math.min(1, width / Math.max(1, request.width),
    height / Math.max(1, request.height)));
  return {
    zoom,
    camera: { x: 0, y: 0 },
  };
}

export function clampLookCamera(wrap: HTMLElement, request: LookPickRequest,
  zoom: number, camera: LookCamera): LookCamera {
  const visibleWidth = Math.max(1, wrap.clientWidth) / zoom;
  const visibleHeight = Math.max(1, wrap.clientHeight) / zoom;
  return {
    x: visibleWidth >= request.width
      ? (request.width - visibleWidth) / 2
      : Math.max(0, Math.min(request.width - visibleWidth, camera.x)),
    y: visibleHeight >= request.height
      ? (request.height - visibleHeight) / 2
      : Math.max(0, Math.min(request.height - visibleHeight, camera.y)),
  };
}

/**
 * Draw only the visible crop into a viewport-sized canvas. The canvas never grows with the
 * zoom, so a 4K screenshot at 16x is still a card-sized paint, not a 60k-pixel surface.
 */
export function drawLookBoard(
  canvas: HTMLCanvasElement,
  wrap: HTMLElement,
  request: LookPickRequest,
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
  const right = Math.min(request.width, camera.x + width / zoom);
  const bottom = Math.min(request.height, camera.y + height / zoom);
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
  request: LookPickRequest,
  entries: LookEntry[],
  selected: number,
  picked: PickPoint | null,
  zoom: number,
  camera: LookCamera,
  palette: LookPalette,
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

  drawBoxes(context, request, zoom, space, palette);
  drawCentre(context, request, cell, space, palette);
  entries.forEach((entry, index) => {
    if (entry.at !== null) {
      drawEntryMarker(context, entry.at, index, index === selected, cell, space, palette);
    }
  });
  drawPicked(context, picked, space, palette);
}

function drawBoxes(context: CanvasRenderingContext2D, request: LookPickRequest, zoom: number,
  space: MarkerSpace, palette: LookPalette): void {
  request.boxes.forEach((box, index) => {
    const x = space.x(box.x - request.originX);
    const y = space.y(box.y - request.originY);
    context.strokeStyle = index + 1 === request.chosenIndex ? palette.box : palette.centre;
    context.lineWidth = index + 1 === request.chosenIndex ? 2 : 1.25;
    context.strokeRect(x + 0.5, y + 0.5, box.width * zoom - 1, box.height * zoom - 1);
  });
}

function drawCentre(context: CanvasRenderingContext2D, request: LookPickRequest, cell: number,
  space: MarkerSpace, palette: LookPalette): void {
  const x = space.x(request.centreX - request.originX + 0.5);
  const y = space.y(request.centreY - request.originY + 0.5);
  if (!space.visible(x, y)) {
    return;
  }

  context.strokeStyle = palette.centre;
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

  context.strokeStyle = palette.box;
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
  request: LookPickRequest,
  clientX: number,
  clientY: number,
  zoom: number,
  camera: LookCamera,
): PickPoint | null {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(camera.x + (clientX - rect.left) / zoom);
  const y = Math.floor(camera.y + (clientY - rect.top) / zoom);
  if (x < 0 || y < 0 || x >= request.width || y >= request.height) {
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
  request: LookPickRequest,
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
      if (sx < 0 || sy < 0 || sx >= request.width || sy >= request.height) {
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