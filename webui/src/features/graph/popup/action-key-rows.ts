import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { EditorActionField, EditorKeyPad, EditorKeyRow } from './popup-types.js';
import { keyboardChord } from '../../../shared/input/capture.js';
import { icon } from '../../../shared/icons.js';
import { t } from '../../../shared/strings/strings.js';
import { popup as editor } from './popup-store.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import '../../../shared/input/hotkey-keys.js';
import './key-pad.js';

/** One press in a key sequence: its keys above, the keyboard/capture controls and timing below. */
@customElement('wg-key-run-rows')
export class WgKeyRunRows extends LitElement {
  @property({ attribute: false })
  public field!: EditorActionField;

  @state()
  private pad: EditorKeyPad | null = null;

  @state()
  private padIndex = -1;

  @state()
  private captureIndex = -1;

  static styles = [editorBase, css`
    :host { display: grid; gap: var(--spacingVerticalXS); min-width: 0; }
    .key-run-row { display: grid; gap: 4px; padding: var(--spacingVerticalXS); border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusSmall); }
    .key-run-head { display: flex; align-items: center; gap: var(--spacingHorizontalXS); min-width: 0; }
    .key-run-head .hotkey-binding { flex: 1; }
    .key-run-index { min-width: 18px; color: var(--colorNeutralForeground3); font-family: var(--fontFamilyMonospace); font-size: var(--fontSizeBase100); text-align: center; }
    .hotkey-binding { display: inline-flex; align-items: center; min-height: var(--editor-control-height, 34px); padding: 2px var(--spacingHorizontalXS); border: var(--strokeWidthThin) solid transparent; border-radius: var(--borderRadiusSmall); background: transparent; color: var(--colorNeutralForeground1); font: inherit; cursor: pointer; }
    .hotkey-binding:hover { background: var(--colorNeutralBackground1Hover); }
    .hotkey-binding:focus-visible { outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2); outline-offset: -2px; }
    .hotkey-binding.capture-target { border-color: var(--colorBrandStroke1); background: var(--colorBrandBackground2); color: var(--colorBrandForeground2); cursor: default; }
    .key-run-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--spacingHorizontalXS); }
    .key-run-time { display: inline-flex; align-items: center; gap: 3px; color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); }
    .key-run-time input { width: 64px; min-height: 28px; padding: 0 4px; text-align: right; }
    .key-run-time .unit { white-space: nowrap; }
    .chip { display: inline-flex; align-items: center; gap: var(--spacingHorizontalXS); min-height: var(--editor-control-height, 34px); padding: 0 var(--spacingHorizontalS); border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusSmall); background: var(--colorNeutralBackground1); color: var(--colorNeutralForeground1); font: inherit; font-size: var(--fontSizeBase200); cursor: pointer; }
    .chip:hover { background: var(--colorNeutralBackground1Hover); }
    .chip svg { width: 14px; height: 14px; }
    .chip .glyph { font-family: var(--fontFamilyMonospace); }
  `];

  render() {
    return html`
      ${this.field.keys.length === 0
        ? html`<p class="hint">${t('Add.KeyRunEmpty')}</p>`
        : nothing}
      ${this.field.keys.map((row, index) => this.renderKey(row, index))}
      <button class="chip" type="button"
        @click=${() => void editor.action.addActionRow(this.field.name)}>${t('Add.KeyRunAdd')}</button>
      ${this.pad
        ? html`<wg-key-pad .pad=${this.pad} label=${t('Add.KeyRunPress').replace('{0}', String(this.padIndex + 1))}
            @wg-pad-key=${(event: CustomEvent<{ value: string }>) => void editor.action.padKey(
              this.field.name, event.detail.value, this.padIndex, 'keys')}
            @wg-pad-close=${() => { this.pad = null; }}></wg-key-pad>`
        : nothing}
    `;
  }

  private renderKey(row: EditorKeyRow, index: number): TemplateResult {
    return html`
      <div class="key-run-row">
        <div class="key-run-head">
          <span class="key-run-index">${index + 1}</span>
          <button class="hotkey-binding ${this.captureIndex === index ? 'capture-target' : ''}"
            type="button" title=${t('Add.KeyRunKeyHint')} aria-label=${t('Add.KeyRunKeyHint')}
            @click=${() => this.beginCapture(index)}>
            <wg-hotkey-keys .display=${row.keys}></wg-hotkey-keys>
          </button>
          <button class="chip" type="button" title=${t('Add.KeyRunRemoveHint')}
            aria-label=${t('Add.KeyRunRemoveHint')}
            @click=${() => void editor.action.removeActionRow(this.field.name, index)}>×</button>
        </div>
        <div class="key-run-actions">
          <button class="chip" type="button" title=${t('Add.OpenKeyPadHint')}
            @click=${() => void this.openPad(index)}>
            ${icon('keyboard')} <span>${t('Editor.KeyPad')}</span>
          </button>
          <button class="chip" type="button" title=${t('Add.CaptureKeyRunHint')}
            @click=${() => this.beginCapture(index)}>
            ${this.captureIndex === index ? t('Add.StopKeyCapture') : t('Settings.HotkeySet')}</button>
          ${this.field.offersValue
            ? html`<button class="chip" type="button" title=${t('Add.ValueHint')}
                @click=${() => void editor.value.openRowValue(
                  editor.get().actionForm?.stepId ?? '', this.field.name, index, 'keys')}>
                <span class="glyph" aria-hidden="true">ƒ</span>${t('Add.Value')}</button>`
            : nothing}
          <label class="key-run-time" title=${t('Add.KeyRunHoldHint')}>
            <span>${t('Add.KeyRunHold')}</span>
            <input type="number" min="0" step="1" .value=${row.hold}
              placeholder=${t('Add.KeyRunInherit')}
              aria-label=${t('Add.KeyRunHold')}
              @change=${(event: Event) => void editor.action.patchActionRow(
                this.field.name, index, 'hold', (event.target as HTMLInputElement).value)} />
            <span class="unit">${t('Add.KeyRunMilliseconds')}</span>
          </label>
          <label class="key-run-time" title=${t('Add.KeyRunGapHint')}>
            <span>${t('Add.KeyRunGap')}</span>
            <input type="number" min="0" step="1" .value=${row.gap}
              placeholder=${t('Add.KeyRunInherit')}
              aria-label=${t('Add.KeyRunGap')}
              @change=${(event: Event) => void editor.action.patchActionRow(
                this.field.name, index, 'gap', (event.target as HTMLInputElement).value)} />
            <span class="unit">${t('Add.KeyRunMilliseconds')}</span>
          </label>
        </div>
      </div>
    `;
  }

  private async openPad(index: number): Promise<void> {
    const pad = await editor.action.keyPad('keys');
    if (pad) {
      this.padIndex = index;
      this.pad = pad;
    }
  }

  private beginCapture(index: number): void {
    if (this.captureIndex === index) {
      this.stopCapture();
      return;
    }

    this.stopCapture();
    this.captureIndex = index;
    window.addEventListener('keydown', this.onCaptureKey, true);
  }

  private stopCapture(): void {
    this.captureIndex = -1;
    window.removeEventListener('keydown', this.onCaptureKey, true);
  }

  private onCaptureKey = (event: KeyboardEvent): void => {
    if (this.captureIndex < 0) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      this.stopCapture();
      return;
    }

    const binding = keyboardChord(event);
    if (!binding) {
      return;
    }

    event.preventDefault();
    const index = this.captureIndex;
    this.stopCapture();
    void editor.action.padKey(this.field.name, binding, index, 'keys');
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-key-run-rows': WgKeyRunRows;
  }
}