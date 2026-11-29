import { LitElement, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { LookView } from '../../shared/bridge/generated/types.js';
import { strings, t } from '../../shared/strings/strings.js';
import { StoreController } from '../../shared/lit/store-controller.js';
import { clampLookCamera, drawLookBoard, drawLookMarkers, fitLook, lookPalette } from './look-canvas.js';
import { loadLookImage, wheelView } from './look-navigation.js';
import { lookViewTemplate } from './look-view-template.js';
import { lookingText, markDetail, roleLabel, scoreText } from './look-view-model.js';
import { lookViewStyles } from './look-view.styles.js';

/** A read-only look: the frozen picture, its marks and one row per mark. */
@customElement('wg-look-view')
export class WgLookView extends LitElement {
  @property({ attribute: false })
  view: LookView | null = null;

  @property({ attribute: false })
  title = '';

  @property({ attribute: false })
  looking = '';

  @property({ attribute: false })
  needle: string | null = null;

  @state()
  private highlight = -1;

  @state()
  private checked: boolean[] = [];

  @state()
  private filter = '';

  @state()
  private fullscreen = false;

  @state()
  private copied = false;

  @state()
  private zoom = 1;

  @state()
  private imageReady = false;

  private image: HTMLImageElement | null = null;

  private cameraX = 0;

  private cameraY = 0;

  private fitted = false;

  private resizeObserver: ResizeObserver | null = null;

  private dragging = false;

  private dragFrom = { x: 0, y: 0 };

  private dragCamera = { x: 0, y: 0 };

  static styles = lookViewStyles;

  protected readonly stringsController = new StoreController(this, strings);

  render() {
    const view = this.view;
    if (view === null) {
      return t('Run.NoLook');
    }

    return lookViewTemplate({
      view,
      title: this.title,
      looking: lookingText(view, this.looking),
      needle: this.needle,
      highlight: this.highlight,
      checked: this.checked,
      filter: this.filter,
      fullscreen: this.fullscreen,
      copied: this.copied,
      onHighlight: (index) => this.setHighlight(index),
      onToggle: (index) => this.toggle(index),
      onFilter: (value) => {
        this.filter = value;
      },
      onAll: () => this.setAll(true),
      onInvert: () => this.setAll(null),
      onCopy: () => void this.copyChecked(),
      onFullscreen: () => {
        this.fullscreen = !this.fullscreen;
        void this.updateComplete.then(() => this.draw());
      },
      onSaveMarked: () => this.dispatchEvent(new CustomEvent('look-save',
        { detail: { marked: true }, bubbles: true, composed: true })),
      onSaveRaw: () => this.dispatchEvent(new CustomEvent('look-save',
        { detail: { marked: false }, bubbles: true, composed: true })),
      onClose: () => this.dispatchEvent(new CustomEvent('look-close', { bubbles: true, composed: true })),
      onZoomOut: () => this.zoomBy(1 / 1.25),
      onZoomIn: () => this.zoomBy(1.25),
      onFit: () => {
        this.fitted = false;
        this.draw();
      },
      onWheel: (event) => this.onWheel(event),
      onPointerDown: (event) => this.onPointerDown(event),
      onPointerUp: (event) => this.onPointerUp(event),
      onPointerMove: (event) => this.onPointerMove(event),
    });
  }

  protected updated(changed: PropertyValues): void {
    if (changed.has('view')) {
      this.reset();
    }
  }

  private reset(): void {
    const view = this.view;
    this.image = null;
    this.imageReady = false;
    this.fitted = false;
    this.cameraX = 0;
    this.cameraY = 0;
    this.zoom = 1;
    this.highlight = -1;
    this.checked = view?.marks.map(() => true) ?? [];
    this.filter = '';
    this.fullscreen = false;
    this.copied = false;
    if (view === null) {
      return;
    }

    loadLookImage(view, (image) => {
      this.image = image;
      this.imageReady = true;
      void this.updateComplete.then(() => this.draw());
    });
    void this.updateComplete.then(() => this.draw());
  }

  private draw(): void {
    const view = this.view;
    const wrap = this.renderRoot.querySelector<HTMLElement>('#look-board-wrap');
    if (view === null || wrap === null) {
      return;
    }

    if (!this.fitted && wrap.clientWidth > 0 && wrap.clientHeight > 0) {
      const fit = fitLook(view, wrap, true);
      this.zoom = fit.zoom;
      this.cameraX = fit.camera.x;
      this.cameraY = fit.camera.y;
      this.fitted = true;
    }

    const board = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.board');
    const markers = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.markers');
    const palette = lookPalette(this);
    if (board !== null) {
      drawLookBoard(board, wrap, view, this.image, this.imageReady, this.zoom,
        { x: this.cameraX, y: this.cameraY });
    }
    if (markers !== null) {
      drawLookMarkers(markers, wrap, view, [], -1, null, this.zoom,
        { x: this.cameraX, y: this.cameraY }, palette, this.highlight, this.checked);
    }
  }

  private setHighlight(index: number): void {
    if (this.highlight === index) {
      return;
    }

    this.highlight = index;
    this.draw();
  }

  private toggle(index: number): void {
    this.checked = this.checked.map((value, at) => at === index ? !value : value);
    this.draw();
  }

  private setAll(value: boolean | null): void {
    this.checked = this.checked.map((current) => value ?? !current);
    this.draw();
  }

  private async copyChecked(): Promise<void> {
    const view = this.view;
    if (view === null) {
      return;
    }

    const lines = view.marks
      .map((mark, index) => this.checked[index] === false
        ? null
        : [roleLabel(mark.role), markDetail(mark), scoreText(mark.score, view.kind), mark.label]
          .filter((part) => part.length > 0)
          .join(' | '))
      .filter((line): line is string => line !== null);
    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
    } catch {
      return;
    }

    this.copied = true;
    window.setTimeout(() => { this.copied = false; }, 2000);
  }

  private readonly onResize = (): void => {
    if (this.view !== null && this.fitted) {
      this.fitted = false;
      this.draw();
    }
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') {
      return;
    }

    if (this.fullscreen) {
      this.fullscreen = false;
      void this.updateComplete.then(() => this.draw());
      return;
    }

    this.dispatchEvent(new CustomEvent('look-close', { bubbles: true, composed: true }));
  };

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(this);
    }
  }

  disconnectedCallback(): void {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('resize', this.onResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    super.disconnectedCallback();
  }

  private zoomBy(factor: number): void {
    const view = this.view;
    const wrap = this.renderRoot.querySelector<HTMLElement>('#look-board-wrap');
    if (view === null || wrap === null) {
      return;
    }

    const next = Math.max(0.1, Math.min(16, this.zoom * factor));
    const camera = clampLookCamera(wrap, view, next, { x: this.cameraX, y: this.cameraY });
    this.zoom = next;
    this.cameraX = camera.x;
    this.cameraY = camera.y;
    this.draw();
  }

  private onWheel(event: WheelEvent): void {
    event.preventDefault();
    const view = this.view;
    const wrap = this.renderRoot.querySelector<HTMLElement>('#look-board-wrap');
    if (view === null || wrap === null) {
      return;
    }

    const zoom = wheelView(wrap, event, this.zoom, { x: this.cameraX, y: this.cameraY });
    if (zoom === null) {
      return;
    }

    const camera = clampLookCamera(wrap, view, zoom.zoom, zoom.camera);
    this.zoom = zoom.zoom;
    this.cameraX = camera.x;
    this.cameraY = camera.y;
    this.draw();
  }

  private onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }

    this.dragging = true;
    this.dragFrom = { x: event.clientX, y: event.clientY };
    this.dragCamera = { x: this.cameraX, y: this.cameraY };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  private onPointerMove(event: PointerEvent): void {
    if (!this.dragging || this.view === null) {
      return;
    }

    const wrap = this.renderRoot.querySelector<HTMLElement>('#look-board-wrap');
    if (wrap === null) {
      return;
    }

    const camera = clampLookCamera(wrap, this.view, this.zoom, {
      x: this.dragCamera.x - (event.clientX - this.dragFrom.x) / this.zoom,
      y: this.dragCamera.y - (event.clientY - this.dragFrom.y) / this.zoom,
    });
    this.cameraX = camera.x;
    this.cameraY = camera.y;
    this.draw();
  }

  private onPointerUp(event: PointerEvent): void {
    this.dragging = false;
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture(event.pointerId)) {
      target.releasePointerCapture(event.pointerId);
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-look-view': WgLookView;
  }
}