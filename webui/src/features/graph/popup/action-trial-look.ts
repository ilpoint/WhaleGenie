import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { EditorTrialResult, LookView } from '../../../shared/bridge/generated/types.js';
import { t } from '../../../shared/strings/strings.js';
import { StoreController } from '../../../shared/lit/store-controller.js';
import { strings } from '../../../shared/strings/strings.js';
import {
  clampLookCamera,
  drawLookBoard,
  drawLookMarkers,
  fitLook,
  lookPalette,
  wheelView,
} from '../../look/index.js';

/** The picture a trial looked at: wheel zooms around the pointer, drag moves it. */
@customElement('wg-trial-look')
export class WgTrialLook extends LitElement {
  @property({ attribute: false })
  trial: EditorTrialResult | null = null;

  @state()
  private zoom = 1;

  @state()
  private imageReady = false;

  private image: HTMLImageElement | null = null;

  private cameraX = 0;

  private cameraY = 0;

  private fitted = false;

  private dragging = false;

  private dragFrom = { x: 0, y: 0 };

  private dragCamera = { x: 0, y: 0 };

  protected readonly stringsController = new StoreController(this, strings);

  static styles = css`
    :host {
      display: block;
      min-height: 0;
    }

    .trial-look {
      display: grid;
      gap: var(--spacingVerticalXS);
    }

    .board-wrap {
      position: relative;
      height: min(420px, 46vh);
      min-height: 180px;
      overflow: hidden;
      cursor: grab;
      background: var(--colorNeutralBackground3);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusMedium);
    }

    .board {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
      touch-action: none;
    }

    .markers {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }

    .tools {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: var(--spacingHorizontalS);
    }

    .zoom {
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
    }
  `;

  render(): TemplateResult | typeof nothing {
    const trial = this.trial;
    if (trial === null || !trial.image) {
      return nothing;
    }

    return html`
      <div class="trial-look">
        <div class="board-wrap" id="trial-board-wrap">
          <canvas class="board"
            @pointerdown=${this.onPointerDown}
            @pointerup=${this.onPointerUp}
            @pointermove=${this.onPointerMove}
            @wheel=${this.onWheel}
            @contextmenu=${(event: Event) => event.preventDefault()}
          ></canvas>
          <canvas class="markers" aria-hidden="true"></canvas>
        </div>
        <div class="tools">
          <span class="zoom">${Math.round(this.zoom * 100)}%</span>
          <fluent-button appearance="subtle" @click=${this.fit}>${t('Look.ZoomFit')}</fluent-button>
        </div>
      </div>
    `;
  }

  protected updated(changed: PropertyValues): void {
    if (changed.has('trial')) {
      this.reset();
    }
  }

  private reset(): void {
    this.image = null;
    this.imageReady = false;
    this.fitted = false;
    this.cameraX = 0;
    this.cameraY = 0;
    this.zoom = 1;
    const trial = this.trial;
    if (trial === null || !trial.image) {
      return;
    }

    const image = new Image();
    image.onload = () => {
      this.image = image;
      this.imageReady = true;
      void this.updateComplete.then(() => this.draw());
    };
    image.src = trial.image;
    void this.updateComplete.then(() => this.draw());
  }

  private view(): LookView | null {
    const trial = this.trial;
    if (trial === null || !trial.image) {
      return null;
    }

    const chosen = trial.chosenIndex > 0 && trial.chosenIndex <= trial.boxes.length
      ? trial.boxes[trial.chosenIndex - 1]
      : null;
    const centreX = chosen ? chosen.x + Math.floor(chosen.width / 2) : trial.originX + (trial.frameWidth / 2);
    const centreY = chosen ? chosen.y + Math.floor(chosen.height / 2) : trial.originY + (trial.frameHeight / 2);
    return {
      image: trial.image,
      frameWidth: trial.frameWidth,
      frameHeight: trial.frameHeight,
      imageWidth: trial.frameWidth,
      imageHeight: trial.frameHeight,
      originX: trial.originX,
      originY: trial.originY,
      centreX,
      centreY,
      marks: trial.boxes.map((box) => ({
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        role: box.role.toLowerCase(),
        score: box.score,
        label: box.label ?? '',
      })),
      chosenIndex: trial.chosenIndex,
      kind: 'template',
      minimum: null,
      note: '',
      source: '',
      method: '',
      pictureNumber: 0,
      pictureCount: 0,
      metadata: null,
    };
  }

  private draw(): void {
    const view = this.view();
    const wrap = this.renderRoot.querySelector<HTMLElement>('#trial-board-wrap');
    const board = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.board');
    const markers = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.markers');
    if (view === null || wrap === null || board === null || markers === null) {
      return;
    }

    if (!this.fitted && wrap.clientWidth > 0 && wrap.clientHeight > 0) {
      const fit = fitLook(view, wrap, true);
      this.zoom = fit.zoom;
      this.cameraX = fit.camera.x;
      this.cameraY = fit.camera.y;
      this.fitted = true;
    }

    const palette = lookPalette(this);
    const camera = { x: this.cameraX, y: this.cameraY };
    wrap.dataset['zoom'] = String(this.zoom);
    wrap.dataset['camera'] = `${camera.x},${camera.y}`;
    drawLookBoard(board, wrap, view, this.image, this.imageReady, this.zoom, camera);
    drawLookMarkers(markers, wrap, view, [], -1, null, this.zoom, camera, palette);
  }

  private fit = (): void => {
    this.fitted = false;
    this.draw();
  };

  private onWheel(event: WheelEvent): void {
    event.preventDefault();
    const view = this.view();
    const wrap = this.renderRoot.querySelector<HTMLElement>('#trial-board-wrap');
    if (view === null || wrap === null) {
      return;
    }

    const next = wheelView(wrap, event, this.zoom, { x: this.cameraX, y: this.cameraY });
    if (next === null) {
      return;
    }

    const camera = clampLookCamera(wrap, view, next.zoom, next.camera);
    this.zoom = next.zoom;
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
    const view = this.view();
    const wrap = this.renderRoot.querySelector<HTMLElement>('#trial-board-wrap');
    if (!this.dragging || view === null || wrap === null) {
      return;
    }

    const camera = clampLookCamera(wrap, view, this.zoom, {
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
    'wg-trial-look': WgTrialLook;
  }
}