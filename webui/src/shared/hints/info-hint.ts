import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { icon } from '../icons.js';
import { t } from '../strings/strings.js';
import { infoHintCss } from './info-hint-css.js';

let closeActive: (() => void) | null = null;
let sequence = 0;

/**
 * 设置项标题旁的一枚 info 图标。指针停上片刻或键盘聚焦时展开一段说明，点击可以固定；
 * 固定后再点、Esc、滚开或点别处收起。说明不常驻版面，所以长段落可以写全。
 *
 * 同一页面只有一个气泡：打开新的会收起旧的。气泡挂在视口上并夹在窗口内，页面滚动时直接收起，
 * 避免它停在一个已经滚走的设置项旁边。
 */
@customElement('wg-info-hint')
export class WgInfoHint extends LitElement {
  @property()
  text = '';

  /** The row this hint explains, for the button's accessible name. */
  @property()
  label = '';

  @state()
  private open = false;

  @state()
  private pinned = false;

  @state()
  private placement = '';

  private hoverTimer = 0;
  private closeTimer = 0;

  private readonly bubbleId = `wg-info-hint-${++sequence}`;

  /** A stable way for the one-bubble registry to close this hint without holding the element. */
  private readonly dismiss = (): void => {
    this.hide();
  };

  static styles = infoHintCss;

  disconnectedCallback(): void {
    this.hide();
    this.clearTimers();
    super.disconnectedCallback();
  }

  protected updated(): void {
    if (this.open && this.text.trim().length === 0) {
      this.hide();
    }
  }

  render() {
    if (this.text.trim().length === 0) {
      return nothing;
    }

    return html`
      <button type="button" class="hint-button"
        aria-label=${this.label.trim() || t('Add.ShowHint')}
        aria-expanded=${String(this.open)}
        aria-describedby=${this.open ? this.bubbleId : nothing}
        @pointerenter=${this.onPointerEnter}
        @pointerleave=${this.onPointerLeave}
        @focus=${this.onFocus}
        @blur=${this.onBlur}
        @click=${this.onClick}>
        <span class="glyph" aria-hidden="true">${icon('info')}</span>
      </button>
      ${this.open
        ? html`<div class="hint-bubble" id=${this.bubbleId} role="note" style=${this.placement}
            @pointerenter=${this.cancelClose} @pointerleave=${this.onPointerLeave}>
            ${this.text}
          </div>`
        : nothing}
    `;
  }

  /** Hides the bubble; a pinned one is dismissed the same way. */
  hide(): void {
    if (!this.open) {
      return;
    }

    this.open = false;
    this.pinned = false;
    this.clearTimers();
    this.unbindGlobal();
    if (closeActive === this.dismiss) {
      closeActive = null;
    }
  }

  private readonly onPointerEnter = (): void => {
    if (this.text.trim().length === 0) {
      return;
    }

    this.cancelClose();
    if (!this.open) {
      this.hoverTimer = window.setTimeout(() => this.show(false), 320);
    }
  };

  private readonly onPointerLeave = (): void => {
    window.clearTimeout(this.hoverTimer);
    if (this.open && !this.pinned) {
      this.closeTimer = window.setTimeout(() => this.hide(), 180);
    }
  };

  private readonly onFocus = (): void => {
    if (!this.open) {
      this.show(false);
    }
  };

  private readonly onBlur = (): void => {
    if (!this.pinned) {
      this.hide();
    }
  };

  private readonly onClick = (event: MouseEvent): void => {
    event.stopPropagation();
    if (!this.open) {
      this.show(true);
      return;
    }

    if (this.pinned) {
      this.hide();
      return;
    }

    this.pinned = true;
  };

  private readonly cancelClose = (): void => {
    window.clearTimeout(this.closeTimer);
  };

  private show(pin: boolean): void {
    window.clearTimeout(this.hoverTimer);
    window.clearTimeout(this.closeTimer);
    closeActive?.();
    closeActive = this.dismiss;
    this.pinned = pin;
    this.place();
    this.open = true;
    this.bindGlobal();
    void this.updateComplete.then(() => this.place());
  }

  private place(): void {
    const anchor = this.renderRoot.querySelector<HTMLElement>('.hint-button');
    if (anchor === null || window.innerWidth <= 0) {
      return;
    }

    const rect = anchor.getBoundingClientRect();
    const width = Math.min(360, Math.max(200, window.innerWidth - 16));
    const left = Math.round(Math.max(8, Math.min(
      window.innerWidth - width - 8,
      rect.left + rect.width / 2 - width / 2)));
    const below = Math.max(0, window.innerHeight - rect.bottom - 8);
    const above = Math.max(0, rect.top - 8);
    const maxHeight = Math.max(120, Math.round(Math.min(window.innerHeight * 0.6,
      below >= above ? below : above)));

    this.placement = below >= above
      ? `left:${left}px;top:${Math.round(rect.bottom + 8)}px;width:${width}px;max-height:${maxHeight}px`
      : `left:${left}px;bottom:${Math.round(window.innerHeight - rect.top + 8)}px;width:${width}px;max-height:${maxHeight}px`;
  }

  private bindGlobal(): void {
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('scroll', this.onScroll, true);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointerdown', this.onOutsidePointerDown, true);
  }

  private unbindGlobal(): void {
    window.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('scroll', this.onScroll, true);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointerdown', this.onOutsidePointerDown, true);
  }

  /** Esc belongs to the bubble first; the window around it must stay open. */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.open) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();
    this.hide();
  };

  private readonly onScroll = (event: Event): void => {
    const target = event.target;
    if (target instanceof Node && this.renderRoot.contains(target)) {
      return;
    }

    this.hide();
  };

  private readonly onResize = (): void => {
    this.place();
  };

  private readonly onOutsidePointerDown = (event: PointerEvent): void => {
    if (this.open && !event.composedPath().includes(this)) {
      this.hide();
    }
  };

  private clearTimers(): void {
    window.clearTimeout(this.hoverTimer);
    window.clearTimeout(this.closeTimer);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-info-hint': WgInfoHint;
  }
}