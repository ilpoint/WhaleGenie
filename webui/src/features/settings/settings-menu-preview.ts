import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { SettingsMenuPreviewPage } from '../../shared/bridge/protocol.js';

/** One page of the lower menu region at a time, with the same page dots as the floating menu. */
@customElement('wg-menu-preview')
export class WgMenuPreview extends LitElement {
  @property({ attribute: false })
  public pages: SettingsMenuPreviewPage[] = [];

  @property({ attribute: false })
  public resetKey = '';

  @state()
  private active = 0;

  static styles = css`
    :host {
      display: grid;
      gap: 6px;
      justify-items: center;
    }

    .preview-grid {
      display: grid;
      grid-template-columns: repeat(4, 40px);
      grid-auto-rows: 40px;
      gap: 3px;
      padding: 5px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground2);
    }

    .preview-cell {
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 0;
      overflow: hidden;
      padding: 2px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke3);
      border-radius: 3px;
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase100);
      line-height: 1.1;
      text-align: center;
      overflow-wrap: anywhere;
    }

    .preview-cell.off {
      color: var(--colorNeutralForegroundDisabled);
      opacity: 0.45;
    }

    .preview-dots {
      display: flex;
      align-items: center;
      gap: 3px;
      min-height: 16px;
    }

    .preview-dot {
      width: 12px;
      height: 16px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      background: transparent;
      cursor: pointer;
    }

    .preview-dot span {
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: var(--colorNeutralForeground3);
    }

    .preview-dot.on span {
      width: 6px;
      height: 6px;
      background: var(--colorBrandBackground);
    }
  `;

  protected willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('resetKey')) {
      this.active = 0;
    } else if (this.active >= this.pages.length) {
      this.active = Math.max(0, this.pages.length - 1);
    }
  }

  render() {
    const page = this.pages[this.active];
    if (!page) {
      return nothing;
    }

    return html`
      <div class="preview-grid" @wheel=${this.onWheel}>
        ${Array.from({ length: 12 }, (_, index) => {
          const row = Math.floor(index / 4);
          const column = index % 4;
          const cell = page.cells.find((candidate) =>
            candidate.row === row && candidate.column === column);
          return html`
            <span class="preview-cell ${cell?.enabled ? '' : 'off'}"
              title=${cell?.macroName ?? ''}>${cell?.macroName ?? ''}</span>`;
        })}
      </div>
      ${this.pages.length > 1 ? html`
        <div class="preview-dots">
          ${this.pages.map((candidate, index) => html`
            <button class="preview-dot ${index === this.active ? 'on' : ''}"
              aria-label=${String(candidate.number)}
              @click=${() => { this.active = index; }}><span></span></button>
          `)}
        </div>` : nothing}
    `;
  }

  private onWheel(event: WheelEvent): void {
    if (this.pages.length <= 1) {
      return;
    }

    event.preventDefault();
    this.active = (this.active + (event.deltaY > 0 ? 1 : -1) + this.pages.length)
      % this.pages.length;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-menu-preview': WgMenuPreview;
  }
}