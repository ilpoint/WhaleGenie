/**
 * A frame's title bar drag: the frame reports where it started and receives each new offset.
 * Pointer capture keeps the drag alive when the pointer leaves the viewport edge.
 */
export class PointerDrag {
  private start: { x: number; y: number; baseX: number; baseY: number } | null = null;

  public constructor(private readonly moveTo: (x: number, y: number) => void) {}

  public begin(event: PointerEvent, baseX: number, baseY: number,
    ignore = 'button, fluent-button, a, input, select, textarea, wg-info-hint'): void {
    if (event.button !== 0 || (event.target as Element).closest(ignore)) {
      return;
    }

    event.preventDefault();
    this.start = { x: event.clientX, y: event.clientY, baseX, baseY };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  public move = (event: PointerEvent): void => {
    if (!this.start) {
      return;
    }

    event.preventDefault();
    this.moveTo(this.start.baseX + event.clientX - this.start.x,
      this.start.baseY + event.clientY - this.start.y);
  };

  public end = (event: PointerEvent): void => {
    if (!this.start) {
      return;
    }

    this.start = null;
    const frame = event.currentTarget as HTMLElement;
    if (frame.hasPointerCapture(event.pointerId)) {
      frame.releasePointerCapture(event.pointerId);
    }
  };
}