import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { EditorKeyPad } from './popup-types.js';
import { t } from '../../../shared/strings/strings.js';
import { icon } from '../../../shared/icons.js';
import { PointerDrag } from '../../../shared/input/pointer-drag.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import { keyboardCss } from './keyboard-css.js';

/** The first ten rows are the full physical keyboard; later rows are the extra supported keys. */
const PHYSICAL_ROWS = 10;
const FUNCTION_ROW = 0;
const MAIN_FIRST = 1;
const MAIN_LAST = 6;
const NAV_ROW = 6;

/** The keyboard drawn on the page: a key field takes one press, a sequence takes them in order. */
@customElement('wg-key-pad')
export class WgKeyPad extends LitElement {
  @property({ attribute: false })
  public pad: EditorKeyPad | null = null;

  @property()
  public label = '';

  @state()
  private dragX = 0;

  @state()
  private dragY = 0;

  private readonly drag = new PointerDrag((x, y) => {
    this.dragX = x;
    this.dragY = y;
  });

  static styles = [editorBase, keyboardCss, css`
    :host { display: contents; }
    .overlay { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; padding: 20px; pointer-events: none; }
    .card { pointer-events: auto; width: min(1120px, 100%); max-height: 90vh; overflow: auto; display: grid; gap: var(--spacingVerticalS); padding: var(--spacingVerticalL); background: var(--colorNeutralBackground1); border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusLarge); box-shadow: var(--shadow64); }
    .head { display: flex; align-items: center; gap: var(--spacingHorizontalS); cursor: grab; touch-action: none; user-select: none; }
    .head:active { cursor: grabbing; }
    .drag-grip { display: inline-grid; place-items: center; color: var(--colorNeutralForeground3); }
    .drag-grip svg { width: 14px; height: 14px; }
    .head h3 { margin: 0; flex: 1; font-size: var(--fontSizeBase400); }
    .head .label { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); }
    .dialog-button { min-height: var(--editor-control-height, 34px); padding: 0 var(--spacingHorizontalM); border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground1); color: var(--colorNeutralForeground1); font: inherit; font-size: var(--fontSizeBase200); cursor: pointer; }
    .dialog-button:hover { background: var(--colorNeutralBackground1Hover); }
    .dialog-button:focus-visible { outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2); outline-offset: -2px; }
  `];

  render() {
    const pad = this.pad;
    if (!pad) {
      return nothing;
    }

    const standard = pad.rows.slice(0, PHYSICAL_ROWS);
    const extra = pad.rows.slice(PHYSICAL_ROWS).flat();
    return html`
      <div class="overlay">
        <div class="card" role="dialog" aria-modal="false" aria-label=${t('Editor.KeyPad')}
          style=${'transform:translate(' + String(this.dragX) + 'px,' + String(this.dragY) + 'px)'}>
          <div class="head" title=${t('KeyPad.DragHint')}
            @pointerdown=${(event: PointerEvent) => this.drag.begin(event, this.dragX, this.dragY)}
            @pointermove=${this.drag.move}
            @pointerup=${this.drag.end}
            @pointercancel=${this.drag.end}>
            <span class="drag-grip" aria-hidden="true">${icon('grip-vertical')}</span>
            <h3>${t('Editor.KeyPad')}</h3>
            ${this.label ? html`<span class="label">${this.label}</span>` : nothing}
            <button class="dialog-button" type="button" @click=${() => this.dispatchEvent(new CustomEvent('wg-pad-close'))}>
              ${t('Common.Close')}
            </button>
          </div>
          <div class="keyboard-shell">
            <div class="keyboard-layout">
              <div class="function-row">
                ${(standard[FUNCTION_ROW] ?? []).map((cap) => this.renderFunctionCap(cap))}
              </div>
              <div class="main-board">
                ${standard.slice(MAIN_FIRST, MAIN_LAST).map((row) => this.renderRow(row))}
              </div>
              <div class="nav-board">${this.renderNav(standard)}</div>
              <div class="numpad-board">${this.renderNumpad(standard)}</div>
            </div>
          </div>
          ${extra.length > 0
            ? html`
              <section class="extra-keys" aria-label=${t('KeyPad.MoreKeys')}>
                <h4>${t('KeyPad.MoreKeys')}</h4>
                <div class="extra-grid">
                  ${extra.map((cap) => this.renderExtraCap(cap))}
                </div>
              </section>
            `
            : nothing}
        </div>
      </div>
    `;
  }

  private renderRow(row: EditorKeyPad['rows'][number]) {
    return html`<div class="key-row">${row.map((cap) => this.renderCap(cap))}</div>`;
  }

  private renderFunctionCap(cap: EditorKeyPad['rows'][number][number]) {
    return html`
      <button class="keycap" type="button" title=${cap.label} aria-label=${cap.label}
        @click=${() => this.choose(cap.value)}>${cap.label}</button>
    `;
  }

  private renderNav(standard: EditorKeyPad['rows']): TemplateResult {
    const nav = standard[NAV_ROW] ?? [];
    const rest = standard.slice(NAV_ROW + 1).flat();
    const arrowCaps = new Map(rest
      .filter((cap) => ['Left', 'Up', 'Down', 'Right'].includes(cap.value))
      .map((cap) => [cap.value, cap]));
    return html`
      ${nav.length > 0
        ? html`
          <div class="nav-group nav-top">${nav.slice(0, 3).map((cap) => this.renderCap(cap))}</div>
          <div class="nav-group nav-main">${nav.slice(3).map((cap) => this.renderCap(cap))}</div>
        `
        : nothing}
      ${arrowCaps.size > 0
        ? html`<div class="arrow-grid">
          ${['Left', 'Up', 'Down', 'Right'].map((value) => {
            const cap = arrowCaps.get(value);
            return cap
              ? html`<button class="keycap" type="button" data-arrow=${value}
                  title=${cap.label} aria-label=${cap.label}
                  @click=${() => this.choose(cap.value)}>${cap.label}</button>`
              : nothing;
          })}
        </div>`
        : nothing}
    `;
  }

  private renderNumpad(standard: EditorKeyPad['rows']): TemplateResult {
    const rest = standard.slice(NAV_ROW + 1).flat()
      .filter((cap) => !['Left', 'Up', 'Down', 'Right'].includes(cap.value));
    return html`${this.numpadCaps(rest).map((cap) => this.renderCap(cap))}`;
  }

  /** Physical numeric block order; unknown future caps still appear after the known ones. */
  private numpadCaps(caps: EditorKeyPad['rows'][number]): (EditorKeyPad['rows'][number][number] | null)[] {
    const byValue = new Map(caps.map((cap) => [cap.value, cap]));
    const order = [
      'NumLock', 'NumPadDivide', 'NumPadMultiply', 'NumPadSubtract',
      'NumPad7', 'NumPad8', 'NumPad9', 'NumPadAdd',
      'NumPad4', 'NumPad5', 'NumPad6',
      'NumPad1', 'NumPad2', 'NumPad3', 'NumPadEnter',
      'NumPad0', 'NumPadDecimal',
    ];
    const known = new Set(order.filter((value): value is string => value !== null));
    return [
      ...order.map((value) => value === null ? null : byValue.get(value) ?? null),
      ...caps.filter((cap) => !known.has(cap.value)).map((cap) => cap),
    ];
  }

  private renderCap(cap: EditorKeyPad['rows'][number][number] | null) {
    if (!cap) {
      return html`<span class="key-gap" aria-hidden="true"></span>`;
    }

    const zero = cap.value === 'NumPad0' ? ' num-zero'
      : cap.value === 'NumPadAdd' ? ' num-add'
        : cap.value === 'NumPadEnter' ? ' num-enter' : '';
    return html`
      <button class="keycap${zero}" type="button" style=${'flex:' + String(cap.width) + ' 1 0'}
        title=${cap.label} aria-label=${cap.label} @click=${() => this.choose(cap.value)}>
        ${cap.label}
      </button>
    `;
  }

  private renderExtraCap(cap: EditorKeyPad['rows'][number][number]) {
    return html`
      <button class="keycap extra-key" type="button"
        style=${'width:' + String(Math.max(54, cap.label.length * 7 + 18)) + 'px'}
        title=${cap.label} aria-label=${cap.label} @click=${() => this.choose(cap.value)}>
        ${cap.label}
      </button>
    `;
  }

  private choose(value: string): void {
    this.dispatchEvent(new CustomEvent('wg-pad-key', { detail: { value } }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-key-pad': WgKeyPad;
  }
}