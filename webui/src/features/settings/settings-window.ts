import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { icon } from '../../shared/icons.js';
import { strings, t } from '../../shared/strings/strings.js';
import { StoreController } from '../../shared/lit/store-controller.js';
import { WindowEventController } from '../../shared/lit/window-event-controller.js';
import type { WindowEdge } from '../../shared/window/window-kind.js';
import {
  clampRect,
  defaultRect,
  moveRect,
  resizeRect,
  type WindowBounds,
  type WindowRect,
} from './settings-window-geometry.js';
import { settingsWindowCss } from './settings-window-css.js';
import './settings-page.js';

/**
 * The settings window: a window drawn in the page rather than a page of its own. It opens over the
 * page the person was reading, can be moved by its title bar and stretched from any edge, and
 * leaves the activity bar usable; closing it goes back to that page.
 *
 * The geometry lives in the content area's pixels, so the window can never be dragged behind the
 * title bar or the navigation, and keeps a usable minimum size when the shell itself shrinks.
 */

/** Where the window was when it was last closed, so reopening it does not lose the place. */
let remembered: WindowRect | null = null;

@customElement('wg-settings-window')
export class WgSettingsWindow extends LitElement {
  @state()
  private rect: WindowRect | null = null;

  protected readonly stringsController = new StoreController(this, strings);

  @state()
  private maximized = false;

  private bounds: WindowBounds = { width: 0, height: 0 };

  private moveStart: { x: number; y: number; rect: WindowRect } | null = null;

  private resizeStart: { edge: WindowEdge; x: number; y: number; rect: WindowRect } | null = null;

  private focused = false;

  private readonly boundsObserver = new ResizeObserver(() => this.measure());

  /** Escape closes the window wherever the keyboard is, unless one of its own forms is open. */
  protected readonly keyController = new WindowEventController(this, 'keydown', (event) => {
    this.onKeyDown(event);
  });

  static styles = settingsWindowCss;

  connectedCallback(): void {
    super.connectedCallback();
    this.boundsObserver.observe(this);
  }

  disconnectedCallback(): void {
    this.boundsObserver.disconnect();
    super.disconnectedCallback();
  }

  protected firstUpdated(): void {
    this.measure();
  }

  protected updated(): void {
    const frame = this.renderRoot.querySelector<HTMLElement>('.window');
    if (this.focused || frame === null) {
      return;
    }

    this.focused = true;
    frame.focus();
  }

  render() {
    if (this.rect === null) {
      return nothing;
    }

    return html`
      <div class="window" role="dialog" aria-modal="false" aria-label=${t('Shell.Settings')}
        data-maximized=${String(this.maximized)} tabindex="-1"
        style=${this.windowStyle()}>
        <header class="title"
          @pointerdown=${this.onTitlePointerDown}
          @pointermove=${this.onTitlePointerMove}
          @pointerup=${this.onTitlePointerUp}
          @pointercancel=${this.onTitlePointerUp}
          @dblclick=${this.onTitleDoubleClick}>
          <span class="glyph">${icon('settings')}</span>
          <span class="name">${t('Shell.Settings')}</span>
          <div class="buttons">
            <button type="button" class="maximize"
              title=${this.maximized ? t('Shell.Window.Restore') : t('Shell.Window.Maximize')}
              aria-label=${this.maximized ? t('Shell.Window.Restore') : t('Shell.Window.Maximize')}
              @click=${this.toggleMaximize}>
              ${icon(this.maximized ? 'restore' : 'maximize')}
            </button>
            <button type="button" class="close"
              title=${t('Shell.Window.Close')} aria-label=${t('Shell.Window.Close')}
              @click=${this.close}>
              ${icon('close')}
            </button>
          </div>
        </header>
        <div class="body"><wg-settings></wg-settings></div>
        ${this.maximized ? nothing : this.grips()}
      </div>
    `;
  }

  private measure(): void {
    const bounds = this.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      return;
    }

    this.bounds = { width: bounds.width, height: bounds.height };
    this.rect = clampRect(this.rect ?? remembered ?? defaultRect(this.bounds), this.bounds);
  }

  private applyRect(rect: WindowRect): void {
    this.rect = rect;
    remembered = rect;
  }

  private windowStyle(): string {
    if (this.maximized) {
      return 'left:0;top:0;width:100%;height:100%';
    }

    const rect = this.rect!;
    return `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || this.ownsEscape(event)) {
      return;
    }

    event.preventDefault();
    this.close();
  };

  /** A form opened inside the settings keeps its own Escape for itself. */
  private ownsEscape(event: KeyboardEvent): boolean {
    return event.composedPath().some((node) => node instanceof HTMLElement
      && (node.tagName === 'WG-WINDOW-RULE'
        || (node.tagName === 'WG-ICON-PICKER' && (node as HTMLElement & { open?: boolean }).open === true)));
  }

  private onTitlePointerDown(event: PointerEvent): void {
    if (event.button !== 0 || event.detail > 1 || this.maximized
      || (event.target as HTMLElement).closest('button') || this.rect === null) {
      return;
    }

    const header = event.currentTarget as HTMLElement;
    header.setPointerCapture(event.pointerId);
    this.moveStart = { x: event.clientX, y: event.clientY, rect: { ...this.rect } };
    event.preventDefault();
  }

  private onTitlePointerMove = (event: PointerEvent): void => {
    const start = this.moveStart;
    if (start === null) {
      return;
    }

    this.applyRect(moveRect(start.rect, event.clientX - start.x, event.clientY - start.y, this.bounds));
  };

  private onTitlePointerUp = (event: PointerEvent): void => {
    if (this.moveStart === null) {
      return;
    }

    const header = event.currentTarget as HTMLElement;
    if (header.hasPointerCapture(event.pointerId)) {
      header.releasePointerCapture(event.pointerId);
    }

    this.moveStart = null;
  };

  private onTitleDoubleClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).closest('button')) {
      return;
    }

    this.toggleMaximize();
  }

  private toggleMaximize = (): void => {
    this.maximized = !this.maximized;
    this.renderRoot.querySelector<HTMLElement>('.window')?.focus();
  };

  private close = (): void => {
    this.dispatchEvent(new CustomEvent('wg-close', { bubbles: true, composed: true }));
  };

  private grips() {
    return (['top', 'bottom', 'left', 'right',
      'topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as WindowEdge[]).map((edge) => html`
      <div class="grip ${edge.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}"
        data-edge=${edge} aria-hidden="true"
        @pointerdown=${(event: PointerEvent) => this.onGripPointerDown(event, edge)}
        @pointermove=${this.onGripPointerMove}
        @pointerup=${this.onGripPointerUp}
        @pointercancel=${this.onGripPointerUp}></div>
    `);
  }

  private onGripPointerDown(event: PointerEvent, edge: WindowEdge): void {
    if (event.button !== 0 || this.maximized || this.rect === null) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.resizeStart = { edge, x: event.clientX, y: event.clientY, rect: { ...this.rect } };
  }

  private onGripPointerMove = (event: PointerEvent): void => {
    const start = this.resizeStart;
    if (start === null) {
      return;
    }

    this.applyRect(resizeRect(start.rect, start.edge,
      event.clientX - start.x, event.clientY - start.y, this.bounds));
  };

  private onGripPointerUp = (event: PointerEvent): void => {
    if (this.resizeStart === null) {
      return;
    }

    const grip = event.currentTarget as HTMLElement;
    if (grip.hasPointerCapture(event.pointerId)) {
      grip.releasePointerCapture(event.pointerId);
    }

    this.resizeStart = null;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-settings-window': WgSettingsWindow;
  }
}