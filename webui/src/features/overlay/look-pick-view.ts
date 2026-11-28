import type { LookPickRequest } from '../../shared/bridge/generated/types.js';
import type { LookCamera, LookEntry, PickPoint } from './look-pick-types.js';
import { drawLookBoard, drawLookLoupe, drawLookMarkers, lookBoardPointAt, type LookPalette } from './look-pick-canvas.js';

/** Paints the visible crop and the screen-space marks above it. */
export function paintLook(root: ParentNode, request: LookPickRequest, entries: LookEntry[],
  selected: number, picked: PickPoint | null, image: HTMLImageElement | null,
  imageReady: boolean, zoom: number, camera: LookCamera, palette: LookPalette): void {
  const board = root.querySelector<HTMLCanvasElement>('canvas.board');
  const markers = root.querySelector<HTMLCanvasElement>('canvas.markers');
  const wrap = root.querySelector<HTMLElement>('#board-wrap');
  if (board === null || markers === null || wrap === null) {
    return;
  }

  drawLookBoard(board, wrap, request, image, imageReady, zoom, camera);
  drawLookMarkers(markers, wrap, request, entries, selected, picked, zoom, camera, palette);
}

/** Paints only the fixed-size marker layer. */
export function paintLookMarkers(root: ParentNode, request: LookPickRequest, entries: LookEntry[],
  selected: number, picked: PickPoint | null, zoom: number, camera: LookCamera,
  palette: LookPalette): void {
  const markers = root.querySelector<HTMLCanvasElement>('canvas.markers');
  const wrap = root.querySelector<HTMLElement>('#board-wrap');
  if (markers !== null && wrap !== null) {
    drawLookMarkers(markers, wrap, request, entries, selected, picked, zoom, camera, palette);
  }
}

/** Paints the loupe for a viewport pointer. Hidden when the pointer is outside the picture. */
export function paintLookLoupe(root: ParentNode, request: LookPickRequest,
  source: CanvasRenderingContext2D, clientX: number, clientY: number, zoom: number,
  camera: LookCamera, palette: LookPalette): void {
  const board = root.querySelector<HTMLCanvasElement>('canvas.board');
  const loupe = root.querySelector<HTMLCanvasElement>('canvas.loupe');
  const wrap = root.querySelector<HTMLElement>('#board-wrap');
  if (board === null || loupe === null || wrap === null) {
    return;
  }

  const point = lookBoardPointAt(board, request, clientX, clientY, zoom, camera);
  if (point === null) {
    loupe.hidden = true;
    return;
  }

  drawLookLoupe(loupe, wrap, source, request, clientX, clientY, point, palette);
}