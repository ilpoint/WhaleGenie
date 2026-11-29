import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type {
  EditorActionField,
  EditorImageRow,
  EditorKeyRow,
  EditorNarrowRow,
  EditorRegionRow,
  EditorKeyPad,
} from '../../shared/bridge/protocol.js';
import { keyboardChord } from '../../shared/input/capture.js';
import { t } from '../../shared/strings/strings.js';
import { editor } from './editor-store.js';
import { editorBase } from './editor-css.js';
import './action-colour-rows.js';
import './key-pad.js';
import './value-field.js';

/** The row families of an action field: regions, pictures, colours, colour points, keys, narrowing. */
@customElement('wg-action-rows')
export class WgActionRows extends LitElement {
  @property({ attribute: false })
  public field!: EditorActionField;

  @state()
  private pad: EditorKeyPad | null = null;

  @state()
  private padIndex = -1;

  @state()
  private variableModeIndex = -1;

  private fieldName = '';

  private captureIndex = -1;

  protected willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has('field')) {
      return;
    }

    const name = this.field?.name ?? '';
    if (name !== this.fieldName) {
      this.fieldName = name;
      this.variableModeIndex = -1;
    }
  }

  private get stepId(): string {
    return editor.get().actionForm?.stepId ?? '';
  }

  static styles = [editorBase, css`
    :host { display: grid; gap: var(--spacingVerticalS); min-width: 0; }
    .row { display: grid; gap: var(--spacingHorizontalS); align-items: center; min-width: 0; padding: var(--spacingVerticalXS) var(--spacingHorizontalXS); border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusSmall); transition: background-color var(--editor-motion-fast) ease; }
    .row:hover { background: var(--colorNeutralBackground1Hover); }
    .region-row { grid-template-columns: 74px repeat(4, minmax(86px, 1fr)) 28px 28px; }
    .region-row .head { min-height: 24px; }
    .region-row .mode-head { padding-left: 0; }
    .region-row wg-value-field { min-width: 0; }
    .region-row .chip { width: 28px; min-width: 28px; padding: 0; }
    .region-mode { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; min-width: 0; }
    .region-mode button { height: var(--editor-control-height); min-width: 0; padding: 0 2px; border: var(--strokeWidthThin) solid transparent; border-radius: var(--borderRadiusSmall); background: transparent; color: var(--colorNeutralForeground2); font: inherit; font-size: var(--fontSizeBase100); cursor: pointer; }
    .region-mode button:hover { background: var(--colorNeutralBackground1Hover); color: var(--colorNeutralForeground1); }
    .region-mode button[aria-pressed='true'] { border-color: var(--colorBrandStroke1); background: var(--colorBrandBackground2); color: var(--colorBrandForeground2); font-weight: var(--fontWeightSemibold); }
    .region-mode button:focus-visible { outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2); outline-offset: -1px; }
    .variable-cell { display: flex; grid-column: 2 / 6; min-width: 0; }
    .variable-cell wg-value-field { flex: 1; min-width: 0; }
    .region-actions { display: flex; flex-wrap: wrap; gap: var(--spacingHorizontalS); }
    .row input, .row select { min-width: 0; width: 100%; }
    .row wg-value-field, .cell wg-value-field { flex: 1; min-width: 0; }
    .head { min-height: 24px; color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); line-height: 1.4; }
    .add { justify-self: start; margin-top: var(--spacingVerticalXS); }
    .cell { display: flex; align-items: center; gap: var(--spacingHorizontalXS); min-width: 0; }
    .cell input { flex: 1; }
    .wide { grid-column: 1 / -1; }
    .count { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); }
    .image-row { display: grid; grid-template-columns: 72px minmax(0, 1fr) auto; gap: var(--spacingHorizontalS); align-items: start; padding: var(--spacingVerticalS) 0; border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2); }
    .image-row img { width: 72px; height: 52px; object-fit: contain; border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusSmall); background: var(--colorNeutralBackground2); }
    .image-row .missing { display: grid; place-items: center; width: 72px; height: 52px; color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); border: 1px dashed var(--colorNeutralStroke2); border-radius: var(--borderRadiusSmall); }
    .image-row .problem { color: var(--colorStatusDangerForeground1); font-size: var(--fontSizeBase100); }
    .image-row .file { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); overflow-wrap: anywhere; }
  `];

  render() {
    const field = this.field;
    if (field.isRegionList) {
      return this.renderRegions(field);
    }

    if (field.isImageList) {
      return this.renderImages(field);
    }

    if (field.isColourPoints) {
      return this.renderColourPoints(field);
    }

    if (field.isColourRows) {
      return html`<wg-colour-rows .field=${field}></wg-colour-rows>`;
    }

    if (field.isKeySequence) {
      return this.renderKeys(field);
    }

    if (field.isNarrow) {
      return this.renderNarrow(field);
    }

    return this.renderGeneric(field);
  }

  private cell(field: EditorActionField, index: number, column: string, value: string,
    inputType: 'text' | 'number' = 'text', disabled = false,
    placeholder = ''): TemplateResult {
    return html`
      <wg-value-field .stepId=${this.stepId} .parameter=${field} .target=${'row'}
        .rowIndex=${index} .column=${column} .rowValue=${value}
        .rowInputType=${inputType} .rowDisabled=${disabled}
        .rowPlaceholder=${placeholder}></wg-value-field>
    `;
  }

  private renderRegions(field: EditorActionField): TemplateResult {
    return html`
      <div class="row region-row">
        <span class="head mode-head"></span>
        <span class="head">${t('Add.RegionXShort')}</span>
        <span class="head">${t('Add.RegionYShort')}</span>
        <span class="head">${t('Add.RegionWidthShort')}</span>
        <span class="head">${t('Add.RegionHeightShort')}</span>
        <span></span><span></span>
      </div>
      ${field.regions.length === 0
        ? html`<p class="hint">${t('Add.RegionEmpty')}</p>`
        : field.regions.map((row, index) => this.renderRegion(field, row, index))}
      <div class="region-actions">
        <button class="chip add" type="button"
          @click=${() => { this.variableModeIndex = -1; void editor.action.addActionRow(field.name); }}>
          ${t('Editor.AddRow')}
        </button>
        <button class="chip add" type="button"
          @click=${() => { this.variableModeIndex = -1; void editor.action.pickAction(field.name, 'region'); }}>
          ${t('Add.PickRegion')}
        </button>
      </div>
    `;
  }

  private renderRegion(field: EditorActionField, row: EditorRegionRow, index: number): TemplateResult {
    const variable = row.variable.text.trim().length > 0 || this.variableModeIndex === index;
    return html`
      <div class="row region-row" data-mode=${variable ? 'variable' : 'coordinates'}>
        <div class="region-mode" role="group" aria-label=${t('Add.RegionMode')}>
          <button type="button" aria-pressed=${String(!variable)}
            @click=${() => this.setRegionMode(field, row, index, false)}>
            ${t('Add.RegionModeCoords')}
          </button>
          <button type="button" aria-pressed=${String(variable)}
            @click=${() => this.setRegionMode(field, row, index, true)}>
            ${t('Add.RegionModeVariable')}
          </button>
        </div>
        ${variable
          ? html`<div class="variable-cell" title=${t('Add.RegionOrVariable')}
              @focusout=${(event: FocusEvent) => this.onVariableFocusOut(event, row, index)}>
              ${this.cell(field, index, 'variable', row.variable.text, 'text', false,
                t('Add.RegionOrVariablePlaceholder'))}
            </div>`
          : (['x', 'y', 'width', 'height'] as const).map((column) => this.cell(
            field, index, column, row[column].text))}
        <button class="chip" type="button" title=${t('Add.PickRegionHint')}
          @click=${() => {
            this.variableModeIndex = -1;
            void editor.action.pickAction(field.name, 'region', index);
          }}>⌖</button>
        <button class="chip" type="button" title=${t('Editor.RemoveRow')}
          @click=${() => {
            this.variableModeIndex = -1;
            void editor.action.removeActionRow(field.name, index);
          }}>×</button>
      </div>
    `;
  }

  private setRegionMode(field: EditorActionField, row: EditorRegionRow,
    index: number, variable: boolean): void {
    if (variable) {
      this.variableModeIndex = index;
      const coordinates = [row.x, row.y, row.width, row.height];
      if (coordinates.some((cell) => cell.text.trim().length > 0)) {
        void this.clearRegionCoordinates(field.name, index);
      }
      return;
    }

    this.variableModeIndex = -1;
    if (row.variable.text.trim().length > 0) {
      void editor.action.patchActionRow(field.name, index, 'variable', '');
    }
  }

  private async clearRegionCoordinates(name: string, index: number): Promise<void> {
    for (const column of ['x', 'y', 'width', 'height']) {
      await editor.action.patchActionRow(name, index, column, '');
    }
  }

  private onVariableFocusOut(event: FocusEvent, row: EditorRegionRow, index: number): void {
    const next = event.relatedTarget;
    if (next instanceof Node && (event.currentTarget as HTMLElement).contains(next)) {
      return;
    }

    if (row.variable.text.trim().length === 0 && this.variableModeIndex === index) {
      this.variableModeIndex = -1;
    }
  }

  private renderImages(field: EditorActionField): TemplateResult {
    return html`
      ${field.images.length === 0
        ? html`<p class="hint">${t('Add.ImageEmpty')}</p>`
        : field.images.map((row, index) => this.renderImage(field, row, index))}
      <button class="chip add" type="button"
        @click=${() => void editor.action.addActionRow(field.name)}>${t('Add.ImageAdd')}</button>
    `;
  }

  private renderImage(field: EditorActionField, row: EditorImageRow, index: number): TemplateResult {
    return html`
      <div class="image-row">
        ${row.preview?.dataUrl
          ? html`<img src=${row.preview.dataUrl} alt=${row.preview.fileName || row.text} />`
          : html`<span class="missing">${t('Add.ImageEmpty')}</span>`}
        <div class="row" style="gap: 3px">
          ${this.cell(field, index, 'image', row.text)}
          ${row.preview?.problem
            ? html`<span class="problem">${row.preview.problem}</span>`
            : html`<span class="file">${row.preview?.fileName ?? ''}</span>`}
        </div>
        <div class="row" style="grid-template-columns: repeat(6, auto); gap: 2px">
          <button class="chip" type="button"
            @click=${() => void editor.action.pickAction(field.name, 'path', index)}>${t('Editor.Browse')}</button>
          <button class="chip" type="button"
            @click=${() => void editor.action.pickAction(field.name, 'capture', index)}>${t('Add.CaptureImage')}</button>
          <button class="chip" type="button"
            @click=${() => void editor.action.patchActionRow(field.name, index, 'image', '')}>${t('Add.ClearImage')}</button>
          <button class="chip" type="button" ?disabled=${!row.canMoveUp}
            aria-label=${t('Add.ImageMoveUp')}
            @click=${() => void editor.action.moveActionRow(field.name, index, -1)}>↑</button>
          <button class="chip" type="button" ?disabled=${!row.canMoveDown}
            aria-label=${t('Add.ImageMoveDown')}
            @click=${() => void editor.action.moveActionRow(field.name, index, 1)}>↓</button>
          <button class="chip" type="button"
            aria-label=${t('Add.ImageRemove')}
            @click=${() => void editor.action.removeActionRow(field.name, index)}>×</button>
        </div>
      </div>
    `;
  }

  private renderColourPoints(field: EditorActionField): TemplateResult {
    return html`
      ${field.colourPoints.length === 0
        ? html`<p class="hint">${t('Add.ColourPointEmpty')}</p>`
        : nothing}
      <div class="row" style="grid-template-columns: repeat(5, minmax(0, 1fr)) 24px">
        <span class="head">dx</span><span class="head">dy</span><span class="head">${t('Add.ColourPointColour')}</span>
        <span class="head">${t('Add.ColourPointMustNot')}</span><span class="head">${t('Editor.ColorTolerance')}</span><span></span>
      </div>
      ${field.colourPoints.map((row, index) => html`
        <div class="row" style="grid-template-columns: repeat(5, minmax(0, 1fr)) 24px">
          ${this.colourPointCell(field, index, 'dx', row.dx)}
          ${this.colourPointCell(field, index, 'dy', row.dy)}
          ${this.colourPointCell(field, index, 'colour', row.colour)}
          <input type="checkbox" .checked=${row.mustNot}
            @change=${(event: Event) => void editor.action.patchActionRow(field.name, index, 'mustNot',
              (event.target as HTMLInputElement).checked ? 'true' : 'false')} />
          ${this.colourPointCell(field, index, 'tolerance', row.tolerance)}
          <button class="chip" type="button"
            @click=${() => void editor.action.removeActionRow(field.name, index)}>×</button>
        </div>
      `)}
      <button class="chip add" type="button"
        @click=${() => void editor.action.addActionRow(field.name)}>${t('Add.ColourPointAdd')}</button>
      <button class="chip add" type="button"
        @click=${() => void editor.action.pickAction(field.name, 'lookColours')}>${t('Add.PickColours')}</button>
    `;
  }

  private colourPointCell(field: EditorActionField, index: number,
    column: string, value: string): TemplateResult {
    return this.cell(field, index, column, value);
  }

  private renderKeys(field: EditorActionField): TemplateResult {
    return html`
      ${field.keys.length === 0
        ? html`<p class="hint">${t('Add.KeyRunEmpty')}</p>`
        : nothing}
      ${field.keys.map((row, index) => this.renderKey(field, row, index))}
      <button class="chip add" type="button"
        @click=${() => void editor.action.addActionRow(field.name)}>${t('Add.KeyRunAdd')}</button>
      ${this.pad
        ? html`<wg-key-pad .pad=${this.pad} label=${t('Add.KeyRunPress').replace('{0}', String(this.padIndex + 1))}
            @wg-pad-key=${(event: CustomEvent<{ value: string }>) => void editor.action.padKey(
              field.name, event.detail.value, this.padIndex, 'keys')}
            @wg-pad-close=${() => { this.pad = null; }}></wg-key-pad>`
        : nothing}
    `;
  }

  private renderKey(field: EditorActionField, row: EditorKeyRow, index: number): TemplateResult {
    return html`
      <div class="row" style="grid-template-columns: minmax(0, 1fr) 88px 88px 24px">
        <div class="cell">
          ${this.cell(field, index, 'keys', row.keys)}
          <button class="chip" type="button" title=${t('Add.OpenKeyPadHint')}
            @click=${() => void this.openPad(index)}>⌨</button>
          <button class="chip" type="button" title=${t('Add.CaptureKeyHint')}
            @click=${() => this.beginCapture(index)}>⌨+</button>
        </div>
        ${this.cell(field, index, 'hold', row.hold, 'number')}
        ${this.cell(field, index, 'gap', row.gap, 'number')}
        <button class="chip" type="button"
          @click=${() => void editor.action.removeActionRow(field.name, index)}>×</button>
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
    this.captureIndex = index;
    window.addEventListener('keydown', this.onCaptureKey, true);
  }

  private onCaptureKey = (event: KeyboardEvent): void => {
    if (this.captureIndex < 0) {
      return;
    }

    const binding = keyboardChord(event);
    if (!binding) {
      return;
    }

    event.preventDefault();
    const index = this.captureIndex;
    this.captureIndex = -1;
    window.removeEventListener('keydown', this.onCaptureKey, true);
    void editor.action.padKey(this.field.name, binding, index, 'keys');
  };

  private renderNarrow(field: EditorActionField): TemplateResult {
    return html`
      ${field.narrowRows.map((row, index) => this.renderNarrowRow(field, row, index))}
      <button class="chip add" type="button"
        @click=${() => void editor.action.addActionRow(field.name)}>${t('Add.NarrowAdd')}</button>
    `;
  }

  private renderNarrowRow(field: EditorActionField, row: EditorNarrowRow, index: number): TemplateResult {
    return html`
      <div class="row" style="grid-template-columns: 140px minmax(0, 1fr) auto 24px">
        <select .value=${row.how} @change=${(event: Event) => void editor.action.patchActionRow(
          field.name, index, 'how', (event.target as HTMLSelectElement).value)}>
          ${row.ways.map((way) => html`<option value=${way.value}>${way.label}</option>`)}
        </select>
        ${this.cell(field, index, 'value', row.value, 'text', !row.needsValue)}
        <span class="count">${row.count}</span>
        <button class="chip" type="button" title=${t('Add.NarrowLookHint')}
          @click=${() => void editor.action.testNarrow(field.name, index)}>⌕</button>
        <button class="chip" type="button"
          @click=${() => void editor.action.pickAction(field.name, 'narrow', index)}>⌖</button>
        <button class="chip" type="button"
          @click=${() => void editor.action.removeActionRow(field.name, index)}>×</button>
      </div>
    `;
  }

  private renderGeneric(field: EditorActionField): TemplateResult | typeof nothing {
    if (field.columns.length === 0) {
      return nothing;
    }

    return html`
      <div class="row" style=${'grid-template-columns: repeat(' + String(field.columns.length) + ', minmax(0, 1fr)) 24px'}>
        ${field.columns.map((column) => html`<span class="head">${column.name}</span>`)}
        <span></span>
      </div>
      ${field.rows.map((row, index) => html`
        <div class="row" style=${'grid-template-columns: repeat(' + String(field.columns.length) + ', minmax(0, 1fr)) 24px'}>
          ${field.columns.map((column, cell) => this.cell(
            field, index, column.name, row.cells[cell] ?? ''))}
          <button class="chip" type="button"
            @click=${() => void editor.action.removeActionRow(field.name, index)}>×</button>
        </div>
      `)}
      <button class="chip add" type="button"
        @click=${() => void editor.action.addActionRow(field.name)}>${t('Editor.AddRow')}</button>
    `;
  }

}

declare global {
  interface HTMLElementTagNameMap {
    'wg-action-rows': WgActionRows;
  }
}