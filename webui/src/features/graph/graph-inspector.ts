import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../shared/strings/strings.js';
import type { GraphSettingsSnapshot, GraphVariablesSnapshot } from '../../shared/bridge/generated/types.js';
import { editorBase } from './graph-shell-css.js';
import './inspector-variables.js';
import './inspector-settings.js';

const MIN_WIDTH = 240;
const MAX_WIDTH = 640;
const DEFAULT_WIDTH = 340;

/**
 * The shell's right column: what the workflow being edited uses and how it is set up. The
 * variable center lists the variables this workflow reads; the settings are the workflow's own.
 * The grip on its left edge sets the column's width; the page owns the number. The page owns the
 * host as well: it reads both snapshots and sends the commands the settings raise back to it.
 */
@customElement('wg-graph-inspector')
export class WgGraphInspector extends LitElement {
  static styles = [
    editorBase,
    css`
      :host {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: var(--spacingVerticalM);
        height: 100%;
        min-height: 0;
        padding: var(--spacingVerticalM);
        overflow: auto;
        border-left: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
        background: var(--colorNeutralBackground1);
      }
      .grip {
        position: absolute;
        top: 0;
        bottom: 0;
        left: 0;
        width: 4px;
        cursor: col-resize;
        touch-action: none;
      }
      .grip:hover,
      .grip:focus-visible {
        background: var(--colorBrandBackground2);
        outline: none;
      }
      h2 {
        margin: 0 0 var(--spacingVerticalXS);
        color: var(--colorNeutralForeground1);
        font-size: var(--fontSizeBase300);
        font-weight: 600;
      }
    `,
  ];

  /** The column's width in pixels, as the page last heard it. */
  @property({ type: Number })
  width = DEFAULT_WIDTH;

  /** The variables the open workflow reads and declares; null until the host has answered. */
  @property({ attribute: false })
  variables: GraphVariablesSnapshot | null = null;

  /** The open workflow's own settings and interface; null until the host has answered. */
  @property({ attribute: false })
  settings: GraphSettingsSnapshot | null = null;

  /** How many setting commands the host refused; a change puts the fields back to their answers. */
  @property({ type: Number })
  resets = 0;

  render() {
    return html`
      <div class="grip" role="separator" tabindex="0" aria-orientation="vertical"
        aria-label=${t('Editor.Inspector')}
        @pointerdown=${this.onDown}
        @dblclick=${() => this.resize(DEFAULT_WIDTH)} @keydown=${this.onKey}></div>
      <section>
        <h2>${t('Editor.VariableCenter')}</h2>
        <wg-inspector-variables .snapshot=${this.variables}></wg-inspector-variables>
      </section>
      <section>
        <h2>${t('Editor.MacroSettings')}</h2>
        <wg-inspector-settings .snapshot=${this.settings} .resets=${this.resets}></wg-inspector-settings>
      </section>
    `;
  }

  /**
   * A drag is followed through the window rather than by capturing the pointer on the grip: the
   * pointer leaves the four-pixel grip at once, and a capture can be dropped by the host window
   * while the button is still down.
   */
  private readonly onDown = (event: PointerEvent): void => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = this.width;
    const move = (moved: PointerEvent): void => {
      this.resize(startWidth - (moved.clientX - startX));
    };
    const stop = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  private onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') {
      this.resize(this.width + 16);
    } else if (event.key === 'ArrowRight') {
      this.resize(this.width - 16);
    }
  }

  /** Asks the page for a new width; the page answers by setting the property. */
  private resize(width: number): void {
    const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));
    if (next === this.width) {
      return;
    }

    this.dispatchEvent(new CustomEvent<number>('inspector-resize', {
      detail: next,
      bubbles: true,
      composed: true,
    }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-inspector': WgGraphInspector;
  }
}
