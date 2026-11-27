import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { bridge } from '../bridge/bridge.js';
import { StoreController } from '../lit/store-controller.js';
import { windowMirror } from './window.js';
import { windowResize, type WindowEdge } from './window-kind.js';

/**
 * The edges of a frameless shell window. The web view owns the whole client area, so Windows
 * never sees a pointer over its own sizing border; these grips ask the host to start the same
 * resize loop the frame would have started. A window that is maximised has nothing to stretch.
 */
const edges: { edge: WindowEdge; part: string }[] = [
  { edge: 'top', part: 'top' },
  { edge: 'bottom', part: 'bottom' },
  { edge: 'left', part: 'left' },
  { edge: 'right', part: 'right' },
  { edge: 'topLeft', part: 'top-left' },
  { edge: 'topRight', part: 'top-right' },
  { edge: 'bottomLeft', part: 'bottom-left' },
  { edge: 'bottomRight', part: 'bottom-right' },
];

@customElement('wg-window-grips')
export class WgWindowGrips extends LitElement {
  @state()
  private placement = 'normal';

  static styles = css`
    :host {
      display: contents;
    }

    .grip {
      position: fixed;
      z-index: 200;
      touch-action: none;
    }

    .top {
      top: 0;
      left: 10px;
      right: 10px;
      height: 5px;
      cursor: ns-resize;
    }

    .bottom {
      bottom: 0;
      left: 10px;
      right: 10px;
      height: 5px;
      cursor: ns-resize;
    }

    .left {
      left: 0;
      top: 10px;
      bottom: 10px;
      width: 5px;
      cursor: ew-resize;
    }

    .right {
      right: 0;
      top: 10px;
      bottom: 10px;
      width: 5px;
      cursor: ew-resize;
    }

    .top-left {
      top: 0;
      left: 0;
      width: 12px;
      height: 12px;
      cursor: nwse-resize;
    }

    .top-right {
      top: 0;
      right: 0;
      width: 12px;
      height: 12px;
      cursor: nesw-resize;
    }

    .bottom-left {
      bottom: 0;
      left: 0;
      width: 12px;
      height: 12px;
      cursor: nesw-resize;
    }

    .bottom-right {
      bottom: 0;
      right: 0;
      width: 12px;
      height: 12px;
      cursor: nwse-resize;
    }
  `;

  protected readonly windowController = new StoreController(this, windowMirror, (state) => {
    this.placement = state?.state ?? 'normal';
  });

  render() {
    if (this.placement === 'maximized') {
      return nothing;
    }

    return html`${edges.map(({ edge, part }) => html`
      <div class="grip ${part}" data-edge=${edge} aria-hidden="true"
        @pointerdown=${(event: PointerEvent) => this.resize(event, edge)}></div>
    `)}`;
  }

  private resize(event: PointerEvent, edge: WindowEdge): void {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    void bridge.value.call(windowResize(), { edge });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-window-grips': WgWindowGrips;
  }
}