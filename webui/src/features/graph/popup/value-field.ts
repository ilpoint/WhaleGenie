import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { EditorActionField } from './popup-types.js';
import { t } from '../../../shared/strings/strings.js';
import { popup as editor } from './popup-store.js';
import { editorBase } from '../../../shared/styles/editor-base.js';

/**
 * One value field in its native shape: the display lives inside a bordered box and the picker is
 * a chip on that box's right edge, never a second row underneath it. Normal action fields are
 * read-only because their shape is built in the token window; a number can still be typed, and a
 * row cell (target "row") remains editable because it is part of an editable list.
 */
@customElement('wg-value-field')
export class WgValueField extends LitElement {
  @property({ attribute: false })
  stepId = '';

  @property({ attribute: false })
  parameter!: EditorActionField;

  /** What the chip opens: a field of the action form, a macro argument, a declaration/variable, or one row cell. */
  @property({ attribute: false })
  target: 'field' | 'argument' | 'declaration' | 'global' | 'variable' | 'row' = 'field';

  /** The row and column this value field edits when target is "row". */
  @property({ attribute: false })
  rowIndex = -1;

  @property({ attribute: false })
  column = '';

  @property({ attribute: false })
  rowValue = '';

  @property({ attribute: false })
  rowInputType: 'text' | 'number' = 'text';

  @property({ attribute: false })
  rowPlaceholder = '';

  /** Names offered while a row cell is typed, such as the pictures an earlier step saved. */
  @property({ attribute: false })
  rowSuggestions: string[] = [];

  @property({ attribute: false })
  showSwatch = true;

  @property({ attribute: false })
  rowOffersValue = true;

  @property({ attribute: false })
  rowDisabled = false;

  @property({ attribute: false })
  declarationIndex = -1;

  @property({ attribute: false })
  variableFamily: 'local' | 'global' = 'local';

  static styles = [editorBase, css`
    :host {
      display: block;
      min-width: 0;
    }

    .shell {
      position: relative;
      display: flex;
      align-items: stretch;
      width: 100%;
      min-height: var(--editor-control-height);
      overflow: hidden;
      border: var(--strokeWidthThin) solid var(--editor-field-border);
      border-bottom-color: var(--colorNeutralStrokeAccessible);
      border-radius: var(--borderRadiusMedium);
      background: var(--editor-field-surface);
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase200);
    }

    .shell.readonly {
      padding: 0;
      align-items: stretch;
    }

    .shell.multiline {
      min-height: 58px;
    }

    .shell.row-shell {
      padding: 0;
    }

    input.row-value {
      flex: 1;
      width: 0;
      min-width: 0;
      height: var(--editor-control-height);
      padding: 0 var(--spacingHorizontalS);
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      outline: none;
    }

    input.row-value:disabled {
      color: var(--colorNeutralForeground3);
      cursor: not-allowed;
    }

    input.row-value[type='number'] {
      appearance: textfield;
      -moz-appearance: textfield;
    }

    input.row-value[type='number']::-webkit-outer-spin-button,
    input.row-value[type='number']::-webkit-inner-spin-button {
      margin: 0;
      -webkit-appearance: none;
    }

    .shell:focus-within {
      border-bottom-color: var(--colorBrandBackground);
    }

    .shell:hover {
      border-color: var(--colorNeutralStrokeAccessible);
    }

    .read {
      display: flex;
      flex: 1;
      flex-wrap: wrap;
      align-items: center;
      gap: 3px;
      min-width: 0;
      max-height: 180px;
      overflow: auto;
      padding: 5px var(--spacingHorizontalS);
      line-height: 1.5;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    .multiline .read {
      max-height: 220px;
    }

    .placeholder {
      color: var(--colorNeutralForeground4);
    }

    .name-part {
      display: inline-flex;
      align-items: center;
      max-width: 100%;
      padding: 0 4px;
      border: var(--strokeWidthThin) solid var(--colorBrandStroke2);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorBrandBackground2);
      color: var(--colorBrandForeground2);
      font-family: var(--fontFamilyMonospace);
      font-size: var(--fontSizeBase100);
      line-height: 17px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .swatch {
      flex: none;
      width: 18px;
      height: 18px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusSmall);
      margin-right: var(--spacingHorizontalXS);
    }

    .number-wrap {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalXS);
      min-width: 0;
    }

    .number-wrap .shell {
      flex: 1;
      min-width: 0;
    }

    input.number {
      flex: 1;
      width: 0;
      min-width: 0;
      height: 30px;
      padding: 0 var(--spacingHorizontalS);
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      outline: none;
      appearance: textfield;
      -moz-appearance: textfield;
    }

    input.number::-webkit-outer-spin-button,
    input.number::-webkit-inner-spin-button {
      margin: 0;
      -webkit-appearance: none;
    }

    select.unit {
      flex: none;
      width: 94px;
      min-width: 0;
    }

    input.slider {
      width: 100%;
      margin-top: 4px;
    }

    .jitter {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-top: 3px;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
    }

    .jitter input {
      width: 72px;
    }

    .chip {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      min-width: 58px;
      padding: 0 8px;
      border: 0;
      border-left: var(--strokeWidthThin) solid var(--editor-field-border);
      border-radius: 0 var(--borderRadiusMedium) var(--borderRadiusMedium) 0;
      background: var(--editor-card-surface);
      color: var(--colorNeutralForeground2);
      font: inherit;
      font-size: var(--fontSizeBase100);
      cursor: pointer;
    }

    .chip:hover {
      background: var(--colorNeutralBackground2Hover);
      color: var(--colorNeutralForeground1);
    }

    .chip:disabled {
      color: var(--colorNeutralForegroundDisabled);
      cursor: default;
    }

    .chip:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -2px;
    }

    .chip .glyph {
      margin-right: 3px;
      font-family: var(--fontFamilyMonospace);
      font-size: var(--fontSizeBase100);
      color: var(--colorBrandForeground2);
    }
  `];

  private openPicker(): void {
    if (this.target === 'row') {
      void editor.value.openRowValue(this.stepId, this.parameter.name, this.rowIndex, this.column);
      return;
    }

    if (this.target === 'argument') {
      void editor.value.openCallArgument(this.parameter.name);
      return;
    }

    if (this.target === 'declaration') {
      void editor.value.openDeclaration(this.declarationIndex);
      return;
    }

    if (this.target === 'global') {
      void editor.value.openGlobal();
      return;
    }

    if (this.target === 'variable') {
      void editor.value.openVariable(this.variableFamily, this.parameter.name);
      return;
    }

    void editor.value.openValue(this.stepId, this.parameter.name);
  }

  private patchNumber(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    void editor.action.patchActionField(this.parameter.name, 'number', value);
  }

  private patchUnit(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    void editor.action.patchActionField(this.parameter.name, 'unit', value);
  }

  private patchJitter(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    void editor.action.patchActionField(this.parameter.name, 'jitter', value);
  }

  private patchRow(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    void editor.action.patchActionRow(this.parameter.name, this.rowIndex, this.column, value);
  }

  private patchPercent(value: string): void {
    void editor.action.patchActionField(this.parameter.name, 'number', value);
  }

  private offersValue(): boolean {
    return this.target === 'row' ? this.rowOffersValue : this.parameter.offersValue;
  }

  private chip() {
    const offers = this.offersValue();
    return offers
      ? html`
          <button class="chip" type="button" title=${t('Add.ValueHint')}
            ?disabled=${this.rowDisabled}
            @click=${() => this.openPicker()}>
            <span class="glyph">ƒ</span>${t('Add.Value')}
          </button>
        `
      : nothing;
  }

  private renderNumber(parameter: EditorActionField, chip: ReturnType<WgValueField['chip']>) {
    return html`
      <div class="number-wrap">
        <div class="shell">
          <input class="number" type="number" .value=${parameter.display || parameter.value}
            min=${parameter.minimum === null ? nothing : String(parameter.minimum)}
            max=${parameter.maximum === null ? nothing : String(parameter.maximum)}
            step=${String(parameter.increment)}
            aria-label=${parameter.label}
            @change=${(event: Event) => this.patchNumber(event)} />
          ${chip}
        </div>
        ${parameter.isDuration && parameter.durationUnits.length > 0
          ? html`<select class="unit" aria-label=${parameter.unitLabel}
              .value=${parameter.unit}
              @change=${(event: Event) => this.patchUnit(event)}>
              ${parameter.durationUnits.map((unit) => html`
                <option value=${unit.value}>${unit.label}</option>`)}
            </select>`
          : nothing}
      </div>
      ${parameter.isPercent
        ? html`<input class="slider" type="range" min="0" max="100" step="0.1"
            .value=${String(parameter.percentValue)}
            aria-label=${parameter.label}
            @input=${(event: Event) => this.patchPercent((event.target as HTMLInputElement).value)} />`
        : nothing}
      ${parameter.isDuration
        ? html`<label class="jitter">
            <span>±</span>
            <input type="number" min="0" max="100" step="1"
              .value=${parameter.jitterPercent === null ? '' : String(parameter.jitterPercent)}
              @change=${(event: Event) => this.patchJitter(event)} />
            <span>%</span>
          </label>`
        : nothing}
    `;
  }

  private renderDisplay(parameter: EditorActionField, chip: ReturnType<WgValueField['chip']>) {
    const parts = parameter.parts ?? [];
    return html`
      <div class="shell readonly ${parameter.isMultiline ? 'multiline' : ''}">
        <div class="read">
          ${parameter.isColor && this.showSwatch
            ? html`<span class="swatch" style=${'background:' + (/^#[0-9a-f]{6}$/i.test(parameter.display)
                ? parameter.display : '#000000')}></span>`
            : nothing}
          ${parts.length > 0
            ? parts.map((part) => part.kind === 'name'
              ? html`<span class="name-part" title=${part.name}>${part.name}</span>`
              : html`<span>${part.text}</span>`)
            : parameter.display || parameter.value
              ? html`<span>${parameter.display || parameter.value}</span>`
              : html`<span class="placeholder">${parameter.placeholder || '—'}</span>`}
        </div>
        ${chip}
      </div>
    `;
  }

  private renderRow(chip: ReturnType<WgValueField['chip']>) {
    const suggestions = this.rowSuggestions ?? [];
    const listId = `row-suggestions-${this.rowIndex}-${this.column}`;
    return html`
      <div class="shell row-shell">
        <input class="row-value" type=${this.rowInputType} .value=${this.rowValue}
          placeholder=${this.rowPlaceholder || this.parameter.placeholder}
          list=${suggestions.length > 0 ? listId : nothing}
          aria-label=${this.column.length > 0 ? this.column : this.parameter.label}
          ?disabled=${this.rowDisabled}
          @change=${(event: Event) => this.patchRow(event)} />
        ${suggestions.length > 0
          ? html`<datalist id=${listId}>
              ${suggestions.map((suggestion) => html`<option value=${suggestion}></option>`)}
            </datalist>`
          : nothing}
        ${chip}
      </div>
    `;
  }

  render() {
    if (this.target === 'row') {
      return this.renderRow(this.chip());
    }

    const parameter = this.parameter;
    const chip = this.chip();
    return parameter.isNumber && !parameter.isNumberFormula
      ? this.renderNumber(parameter, chip)
      : this.renderDisplay(parameter, chip);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-value-field': WgValueField;
  }
}
