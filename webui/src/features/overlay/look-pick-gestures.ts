import type { LookPickRequest } from '../../shared/bridge/generated/types.js';
import type { LookCamera, LookEntry, PickPoint } from './look-pick-types.js';
import { nearestMarker } from './look-pick-model.js';

export interface LookGestureHost {
  request(): LookPickRequest | null;
  entries(): LookEntry[];
  selected(): number;
  zoom(): number;
  camera(): LookCamera;
  pointAt(event: PointerEvent): PickPoint | null;
  clearSelection(): void;
  select(index: number): void;
  setGrabbing(value: boolean): void;
  panTo(x: number, y: number): void;
  movePoint(index: number, point: PickPoint): void;
  clickBoard(point: PickPoint, shift: boolean): void;
  drawLoupe(event: PointerEvent): void;
  hideLoupe(): void;
}

interface Pan {
  pointerId: number;
  x: number;
  y: number;
  cameraX: number;
  cameraY: number;
  moved: boolean;
}

interface Drag {
  pointerId: number;
  index: number;
}

/** Pointer gestures: a short click places, a selected marker drags, and empty space pans. */
export class LookGestures {
  private pan: Pan | null = null;

  private drag: Drag | null = null;

  constructor(private readonly host: LookGestureHost) {}

  get isPanning(): boolean {
    return this.pan !== null;
  }

  onPointerDown(event: PointerEvent, canvas: HTMLCanvasElement): void {
    if (this.host.request() === null || event.button !== 0) {
      return;
    }

    const point = this.host.pointAt(event);
    if (point === null) {
      this.host.clearSelection();
      return;
    }

    const selected = this.host.selected();
    const selectedEntry = selected >= 0 ? this.host.entries()[selected] : undefined;
    if (!event.shiftKey && selectedEntry?.at
        && nearestMarker([selectedEntry], point, 8 / this.host.zoom()) !== null) {
      this.drag = { pointerId: event.pointerId, index: selected };
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }

    const hit = nearestMarker(this.host.entries(), point, 7 / this.host.zoom());
    if (hit !== null) {
      this.host.select(hit);
      return;
    }

    const camera = this.host.camera();
    this.pan = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      cameraX: camera.x,
      cameraY: camera.y,
      moved: false,
    };
    this.host.setGrabbing(true);
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  onPointerMove(event: PointerEvent): void {
    if (this.pan) {
      const dx = event.clientX - this.pan.x;
      const dy = event.clientY - this.pan.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        this.pan.moved = true;
        const zoom = this.host.zoom();
        this.host.panTo(this.pan.cameraX - dx / zoom, this.pan.cameraY - dy / zoom);
        this.host.hideLoupe();
      }
      return;
    }

    if (this.drag) {
      const point = this.host.pointAt(event);
      if (point) {
        this.host.movePoint(this.drag.index, point);
      }
      this.host.hideLoupe();
      return;
    }

    this.host.drawLoupe(event);
  }

  onPointerUp(event: PointerEvent, canvas: HTMLCanvasElement): void {
    this.release(canvas, event.pointerId);
    const drag = this.drag;
    const pan = this.pan;
    this.drag = null;
    this.pan = null;
    this.host.setGrabbing(false);

    if (drag !== null) {
      const point = this.host.pointAt(event);
      if (point) {
        this.host.movePoint(drag.index, point);
      }
      return;
    }

    if (pan !== null && pan.moved) {
      return;
    }

    const point = this.host.pointAt(event);
    if (point) {
      this.host.clickBoard(point, event.shiftKey);
    } else {
      this.host.clearSelection();
    }
  }

  onPointerCancel(event: PointerEvent, canvas: HTMLCanvasElement): void {
    this.release(canvas, event.pointerId);
    this.pan = null;
    this.drag = null;
    this.host.setGrabbing(false);
  }

  private release(canvas: HTMLCanvasElement, pointerId: number): void {
    try {
      canvas.releasePointerCapture(pointerId);
    } catch {
      // A cancel may have released it already.
    }
  }
}