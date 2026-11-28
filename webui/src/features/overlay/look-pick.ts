import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { strings, t } from '../../shared/strings/strings.js';
import { StoreController } from '../../shared/lit/store-controller.js';
import { SubscriptionController } from '../../shared/lit/subscription-controller.js';
import type { LookPickRequest } from '../../shared/bridge/generated/types.js';
import { lookPickStyles } from './look-pick.styles.js';
import type { LookEntry, PickPoint } from './look-pick-types.js';
import { addAlternative, entryAt, movedEntry, nearestMarker, offsetAt, pointText, sampleColour } from './look-pick-model.js';
import { clampLookCamera, fitLook, lookPalette } from './look-pick-canvas.js';
import { loadLookImage, lookPointAt, wheelView } from './look-pick-navigation.js';
import { paintLook, paintLookLoupe } from './look-pick-view.js';
import { LookGestures } from './look-pick-gestures.js';
import './look-pick-entries.js';

/** 冻结画面上的取点窗口；宿主推 LookPickRequest，页面用 lookpick.confirm / cancel 回话。 */
@customElement('wg-look-pick')
export class WgLookPick extends LitElement {
  @state()
  private request: LookPickRequest | null = null;

  @state()
  private entries: LookEntry[] = [];

  @state()
  private picked: PickPoint | null = null;

  @state()
  private selected = -1;

  @state()
  private zoom = 1;

  @state()
  private readout = '';

  @state()
  private imageReady = false;

  @state()
  private grabbing = false;

  private image: HTMLImageElement | null = null;

  private sourceContext: CanvasRenderingContext2D | null = null;

  private cameraX = 0;

  private cameraY = 0;

  private fitted = false;

  private readonly gestures = new LookGestures({
    request: () => this.request,
    entries: () => this.entries,
    selected: () => this.selected,
    zoom: () => this.zoom,
    camera: () => ({ x: this.cameraX, y: this.cameraY }),
    pointAt: (event) => this.pointAt(event),
    clearSelection: () => this.clearSelection(),
    select: (index) => this.select(index),
    setGrabbing: (value) => { this.grabbing = value; },
    panTo: (x, y) => this.panTo(x, y),
    movePoint: (index, point) => this.moveDragged(index, point),
    clickBoard: (point, shift) => this.clickBoard(point, shift),
    drawLoupe: (event) => this.drawLoupe(event),
    hideLoupe: () => this.hideLoupe(),
  });

  static styles = lookPickStyles;

  protected readonly stringsController = new StoreController(this, strings);

  protected readonly requestController = new SubscriptionController(this, () =>
    bridge.value.on('lookpick.request', (request) => {
      this.begin(request);
    }));

  render() {
    const request = this.request;
    if (request === null) {
      return nothing;
    }

    const colours = request.mode === 'colours';
    const canConfirm = colours ? this.entries.length > 0 : this.picked !== null;
    const title = colours ? t('LookPick.ColoursTitle') : t('LookPick.OffsetTitle');
    const hint = colours ? t('LookPick.ColoursHint') : t('LookPick.OffsetHint');

    return html`
      <div class="overlay" @click=${this.cancel}>
        <div
          class="dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="look-title"
          tabindex="-1"
          @click=${(event: Event) => event.stopPropagation()}
          @keydown=${this.onKeyDown}
        >
          <header>
            <div class="head-copy">
              <h2 id="look-title">${title}</h2>
              <p class="hint">${hint}</p>
            </div>
          </header>
          <div class="readout" aria-live="polite">${this.readout}</div>
          <div class="body ${colours ? '' : 'offset'}">
            <div class="board-wrap ${this.grabbing ? 'grabbing' : ''}" id="board-wrap"
              data-zoom=${this.zoom} @click=${this.onWrapClick}>
              <canvas
                class="board"
                @pointerdown=${this.onPointerDown}
                @pointerup=${this.onPointerUp}
                @pointercancel=${this.onPointerCancel}
                @pointermove=${this.onPointerMove}
                @pointerleave=${() => this.hideLoupe()}
                @wheel=${this.onWheel}
                @contextmenu=${(event: Event) => event.preventDefault()}
              ></canvas>
              <canvas class="markers" aria-hidden="true"></canvas>
              <canvas class="loupe" width="96" height="96" hidden></canvas>
            </div>
            ${colours ? html`
              <wg-look-entries
                .entries=${this.entries}
                .selected=${this.selected}
                @look-select=${this.onSelectEntry}
                @look-remove=${this.onRemoveEntry}
                @look-save=${this.onSaveEntry}
              ></wg-look-entries>
            ` : nothing}
          </div>
          <footer>
            <fluent-button appearance="subtle" @click=${this.cancel}>
              ${t('Common.Cancel')}
            </fluent-button>
            <fluent-button appearance="accent" ?disabled=${!canConfirm} @click=${this.confirm}>
              ${t('Common.Ok')}
            </fluent-button>
          </footer>
        </div>
      </div>
    `;
  }

  private begin(request: LookPickRequest): void {
    this.request = request;
    this.entries = request.entries.map((text) => entryAt(text, request));
    this.picked = null;
    this.selected = -1;
    this.imageReady = false;
    this.image = null;
    this.sourceContext = null;
    this.fitted = false;
    this.cameraX = 0;
    this.cameraY = 0;
    this.grabbing = false;
    this.zoom = 1;
    this.readout = request.mode === 'colours'
      ? request.entries.length > 0
        ? t('LookPick.ColoursReady').replace('{0}', String(request.entries.length))
        : t('LookPick.NothingAdded')
      : t('LookPick.NothingPicked');

    loadLookImage(request, (image, context) => {
      this.image = image;
      this.sourceContext = context;
      this.imageReady = true;
      void this.updateComplete.then(() => this.draw());
    });
    void this.updateComplete.then(() => {
      this.renderRoot.querySelector<HTMLElement>('.dialog')?.focus();
      this.draw();
    });
  }

  private draw(): void {
    const request = this.request;
    const wrap = this.renderRoot.querySelector<HTMLElement>('#board-wrap');
    if (request === null || wrap === null) return;
    if (!this.fitted && wrap.clientWidth > 0 && wrap.clientHeight > 0) {
      const fit = fitLook(request, wrap);
      this.zoom = fit.zoom;
      this.cameraX = fit.camera.x;
      this.cameraY = fit.camera.y;
      this.fitted = true;
    }
    wrap.dataset['camera'] = `${this.cameraX},${this.cameraY}`;
    paintLook(this.renderRoot, request, this.entries, this.selected, this.picked,
      this.image, this.imageReady, this.zoom, { x: this.cameraX, y: this.cameraY },
      lookPalette(this));
  }

  private pointAt = (event: PointerEvent): PickPoint | null => {
    const request = this.request;
    return request === null
      ? null
      : lookPointAt(this.renderRoot, request, event, this.zoom,
        { x: this.cameraX, y: this.cameraY });
  };

  private panTo = (x: number, y: number): void => {
    const request = this.request;
    const wrap = this.renderRoot.querySelector<HTMLElement>('#board-wrap');
    if (request === null || wrap === null) return;
    const camera = clampLookCamera(wrap, request, this.zoom, { x, y });
    this.cameraX = camera.x;
    this.cameraY = camera.y;
    wrap.dataset['camera'] = `${camera.x},${camera.y}`;
    this.draw();
  };

  private onPointerDown(event: PointerEvent): void {
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.board');
    if (canvas) this.gestures.onPointerDown(event, canvas);
  }

  private onPointerMove(event: PointerEvent): void { this.gestures.onPointerMove(event); }

  private onPointerUp(event: PointerEvent): void {
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.board');
    if (canvas) this.gestures.onPointerUp(event, canvas);
  }

  private onPointerCancel(event: PointerEvent): void {
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.board');
    if (canvas) this.gestures.onPointerCancel(event, canvas);
  }

  private hideLoupe = (): void => {
    const loupe = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.loupe');
    if (loupe) loupe.hidden = true;
  };
  private drawLoupe = (event: { clientX: number; clientY: number }): void => {
    const request = this.request;
    const context = this.sourceContext;
    if (request !== null && context !== null) {
      paintLookLoupe(this.renderRoot, request, context, event.clientX, event.clientY,
        this.zoom, { x: this.cameraX, y: this.cameraY }, lookPalette(this));
    }
  };

  private onWheel(event: WheelEvent): void {
    event.preventDefault();
    const request = this.request;
    const wrap = this.renderRoot.querySelector<HTMLElement>('#board-wrap');
    if (request === null || wrap === null) {
      return;
    }

    const view = wheelView(wrap, event, this.zoom,
      { x: this.cameraX, y: this.cameraY });
    if (view === null) {
      return;
    }

    const camera = clampLookCamera(wrap, request, view.zoom, view.camera);
    this.zoom = view.zoom;
    this.cameraX = camera.x;
    this.cameraY = camera.y;
    wrap.dataset['camera'] = `${camera.x},${camera.y}`;
    this.draw();
    this.drawLoupe(event);
  }

  private onWrapClick = (event: Event): void => { if (event.target === event.currentTarget) this.clearSelection(); };

  private clickBoard(point: PickPoint, shift: boolean): void {
    const request = this.request;
    if (request === null) {
      return;
    }

    if (request.mode === 'offset') {
      this.picked = point;
      const offset = offsetAt(point, request);
      this.readout = t('LookPick.OffsetAt').replace('{0}', String(offset.dx)).replace('{1}', String(offset.dy));
      this.draw();
      return;
    }

    const colour = sampleColour(this.sourceContext, point);
    if (colour === null) {
      return;
    }

    if (shift && this.selected >= 0) {
      this.chooseAlternative(colour);
      return;
    }

    const hit = nearestMarker(this.entries, point, 7 / this.zoom);
    if (hit !== null) {
      this.select(hit);
      return;
    }

    const text = pointText(point, request, colour);
    if (this.entries.some((entry) => entry.text === text)) {
      this.readout = t('LookPick.ColoursRepeat');
      return;
    }

    this.entries = [...this.entries, { text, at: point }];
    this.selected = -1;
    this.readout = t('LookPick.ColoursAdded')
      .replace('{0}', text)
      .replace('{1}', String(this.entries.length));
    this.draw();
  }

  private chooseAlternative(colour: string): void {
    const result = addAlternative(this.entries, this.selected, colour, 6);
    if (result.kind === 'repeat') {
      this.readout = t('LookPick.AlternativeRepeat');
      return;
    }

    if (result.kind === 'full') {
      this.readout = t('LookPick.AlternativeFull').replace('{0}', '6');
      return;
    }

    this.entries = result.entries;
    this.readout = t('LookPick.AlternativeAdded')
      .replace('{0}', colour)
      .replace('{1}', String(result.count));
    this.draw();
  }

  private moveDragged(index: number, point: PickPoint): void {
    const request = this.request;
    const entry = this.entries[index];
    if (request === null || entry === undefined) {
      return;
    }

    this.entries = this.entries.map((row, at) => at === index
      ? movedEntry(entry, point, request)
      : row);
    const offset = offsetAt(point, request);
    this.readout = t('LookPick.Moved').replace('{0}', String(offset.dx)).replace('{1}', String(offset.dy));
    this.draw();
  }

  private select(index: number): void {
    if (index < 0) {
      this.clearSelection();
      return;
    }

    this.selected = index;
    this.readout = t('LookPick.Picked');
    this.draw();
  }

  private clearSelection(): void {
    const request = this.request;
    this.selected = -1;
    this.readout = request?.mode === 'colours'
      ? this.entries.length > 0
        ? t('LookPick.ColoursReady').replace('{0}', String(this.entries.length))
        : t('LookPick.NothingAdded')
      : t('LookPick.NothingPicked');
    this.draw();
  }

  private onSelectEntry(event: CustomEvent<{ index: number }>): void {
    this.select(event.detail.index);
  }

  private onRemoveEntry(event: CustomEvent<{ index: number }>): void {
    this.removeEntry(event.detail.index);
  }

  private onSaveEntry(event: CustomEvent<{ index: number; text: string }>): void {
    const request = this.request;
    if (request === null) {
      return;
    }

    const { index, text } = event.detail;
    const entry: LookEntry = entryAt(text, request);
    this.entries = index >= 0
      ? this.entries.map((row, at) => at === index ? entry : row)
      : [...this.entries, entry];
    this.selected = index >= 0 ? index : -1;
    this.readout = index >= 0
      ? t('LookPick.ColoursEdited').replace('{0}', text)
      : t('LookPick.ColoursAdded').replace('{0}', text).replace('{1}', String(this.entries.length));
    this.draw();
  }

  private removeEntry(index: number): void {
    this.entries = this.entries.filter((_, at) => at !== index);
    this.selected = -1;
    this.readout = t('LookPick.ColoursLeft').replace('{0}', String(this.entries.length));
    this.draw();
  }

  private cancel(): void {
    const request = this.request;
    if (request === null) {
      return;
    }

    this.request = null;
    void bridge.value.call('lookpick.cancel', { requestId: request.requestId });
  }

  private confirm(): void {
    const request = this.request;
    if (request === null) {
      return;
    }

    if (request.mode === 'offset') {
      if (this.picked === null) {
        return;
      }

      this.request = null;
      void bridge.value.call('lookpick.confirm', {
        requestId: request.requestId,
        x: request.originX + this.picked.x,
        y: request.originY + this.picked.y,
        entries: [],
      });
      return;
    }

    if (this.entries.length === 0) {
      return;
    }

    this.request = null;
    void bridge.value.call('lookpick.confirm', {
      requestId: request.requestId,
      x: 0,
      y: 0,
      entries: this.entries.map((entry) => entry.text),
    });
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (this.selected >= 0) {
        this.clearSelection();
      } else {
        this.cancel();
      }
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-look-pick': WgLookPick;
  }
}