import type { LookPickRequest } from '../../shared/bridge/generated/types.js';
import type { LookCamera, PickPoint } from './look-pick-types.js';
import { lookBoardPointAt } from './look-pick-canvas.js';

/** Decode the frozen picture once and keep a source canvas for colour samples. */
export function loadLookImage(request: LookPickRequest,
  ready: (image: HTMLImageElement, context: CanvasRenderingContext2D | null) => void): void {
  const image = new Image();
  image.onload = () => {
    const source = document.createElement('canvas');
    source.width = request.width;
    source.height = request.height;
    const context = source.getContext('2d', { willReadFrequently: true });
    context?.drawImage(image, 0, 0);
    ready(image, context);
  };
  image.src = request.image;
}

export function lookPointAt(root: ParentNode, request: LookPickRequest, event: PointerEvent,
  zoom: number, camera: LookCamera): PickPoint | null {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas.board');
  if (canvas === null) {
    return null;
  }

  return lookBoardPointAt(canvas, request, event.clientX, event.clientY, zoom, camera);
}

export interface WheelView {
  zoom: number;
  camera: LookCamera;
}

/** Zoom around the pointer; the image pixel under the pointer stays under it. */
export function wheelView(wrap: HTMLElement, event: WheelEvent,
  zoom: number, camera: LookCamera): WheelView | null {
  const next = Math.max(0.1, Math.min(16, zoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2)));
  if (next === zoom) {
    return null;
  }

  const rect = wrap.getBoundingClientRect();
  const imageX = camera.x + (event.clientX - rect.left) / zoom;
  const imageY = camera.y + (event.clientY - rect.top) / zoom;
  return {
    zoom: next,
    camera: {
      x: imageX - (event.clientX - rect.left) / next,
      y: imageY - (event.clientY - rect.top) / next,
    },
  };
}