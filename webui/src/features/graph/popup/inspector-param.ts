import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../../shared/strings/strings.js';
import { popup as editor } from './popup-store.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import { ACTION_SEMANTICS } from '../action-semantics.generated.js';
import type { EditorActionField, EditorActionForm } from './popup-types.js';
import './action-field.js';
import './action-rows.js';
import './action-sources.js';
import './action-exec.js';
import './action-other.js';
import './action-returns.js';
import './action-global.js';
import './inspector-picker-strip.js';
import '../../../shared/hints/info-hint.js';

type InspectorTab = 'common' | 'all' | 'run' | 'returns' | 'problem';

/** The body of the floating Inspector, drawn as the prototype rather than as the old form grid. */
@customElement('wg-inspector-param')
export class WgInspectorParam extends LitElement {
  @property({ attribute: false })
  public form: EditorActionForm | null = null;

  @property({ attribute: false })
  public tab: InspectorTab = 'common';

  @property({ attribute: false })
  public locked: ReadonlySet<string> = new Set();

  /** The call-argument and global-value blocks the old full form keeps below the fields. */
  @property({ attribute: false })
  public tail: unknown = nothing;

  static styles = [editorBase, css`
    :host { display: block; min-width: 0; }
    .page { display: grid; gap: var(--spacingVerticalM); min-width: 0; }
    .section { display: grid; gap: var(--spacingVerticalXS); min-width: 0; }
    .section-title { color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); font-weight: var(--fontWeightSemibold); margin: 0; }
    .row { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: var(--spacingHorizontalS); align-items: start; min-width: 0; }
    .label { display: flex; justify-content: flex-end; align-items: center; gap: var(--spacingHorizontalXS); min-height: 30px; color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); text-align: right; }
    .label .required { color: var(--colorStatusDangerForeground1); }
    .control { display: flex; align-items: center; gap: var(--spacingHorizontalXS); min-width: 0; }
    .control > input, .control > select { min-width: 0; width: 100%; height: 30px; box-sizing: border-box; }
    .control > input[type='checkbox'] { width: auto; height: auto; }
    .unit { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); white-space: nowrap; }
    .hint { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); white-space: pre-line; grid-column: 2; }
    .complex { grid-column: 2; min-width: 0; }
    .section surface-card { padding: var(--spacingVerticalS); }
    .image-section { display: grid; gap: var(--spacingVerticalXS); }
    .image-summary { display: flex; align-items: center; gap: var(--spacingHorizontalS); padding: var(--spacingVerticalXS) 0; border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2); }
    .image-summary-title { color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); }
    .image-summary-count { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); }
    .image-summary-thumbs { display: flex; gap: var(--spacingHorizontalXS); margin-left: auto; }
    .image-summary-thumbs img { width: 40px; height: 30px; object-fit: contain; border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusSmall); background: var(--colorNeutralBackground2); }
    .image-summary-empty { width: 40px; height: 30px; border: 1px dashed var(--colorNeutralStroke2); border-radius: var(--borderRadiusSmall); }
    .note-input { width: 100%; height: 30px; box-sizing: border-box; }
    .empty { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); }
  `];

  render() {
    const form = this.form;
    if (!form) {
      return nothing;
    }

    if (this.tab === 'run') {
      return html`<div class="page"><wg-action-exec .form=${form}></wg-action-exec><wg-action-other .form=${form}></wg-action-other></div>`;
    }

    if (this.tab === 'returns') {
      return html`<div class="page"><wg-action-returns .rows=${form.returns}></wg-action-returns></div>`;
    }

    if (this.tab === 'problem') {
      const message = form.validationMessage || form.notice;
      return message
        ? html`<div class="page"><p class=${form.validationIsProblem || form.noticeIsWarning ? 'banner problem' : 'note'}>${message}</p></div>`
        : html`<div class="page"><p class="empty">${t('Add.Inspector.NoProblems')}</p></div>`;
    }

    const fields = this.fields(form, this.tab === 'common');
    return html`
      <div class="page">
        ${this.renderPickerStrip(form)}
        ${this.renderGroups(fields)}
        ${this.tab === 'all' ? this.renderImages(form) : this.renderImageSummary(form)}
        ${this.renderNote(form)}
        ${this.tab === 'all' ? this.tail : nothing}
        ${this.tab === 'common' ? this.renderCommonReturns(form) : nothing}
      </div>
    `;
  }

  private renderPickerStrip(form: EditorActionForm) {
    return html`<wg-inspector-picker-strip .form=${form} .locked=${this.locked}></wg-inspector-picker-strip>`;
  }

  private renderImages(form: EditorActionForm) {
    const field = this.imageField(form);
    return field
      ? html`<section class="image-section"><h3 class="section-title">${field.label}</h3><wg-action-rows .field=${field}></wg-action-rows></section>`
      : nothing;
  }

  /** The common page only previews the pictures; the full table belongs to all parameters. */
  private renderImageSummary(form: EditorActionForm) {
    const field = this.imageField(form);
    if (!field) {
      return nothing;
    }

    return html`
      <section class="image-summary">
        <span class="image-summary-title">${field.label}</span>
        <span class="image-summary-count">${t('Add.Inspector.ImageCount').replace('{0}', String(field.images.length))}</span>
        <div class="image-summary-thumbs">
          ${field.images.slice(0, 4).map((row) => row.preview?.dataUrl
            ? html`<img src=${row.preview.dataUrl} alt=${row.preview.fileName || row.text} />`
            : html`<span class="image-summary-empty"></span>`)}
        </div>
      </section>
    `;
  }

  private renderGroups(fields: EditorActionField[]) {
    const groups = new Map<string, EditorActionField[]>();
    for (const field of fields) {
      const title = field.groupLabel || '';
      const list = groups.get(title) ?? [];
      list.push(field);
      groups.set(title, list);
    }

    return [...groups].map(([title, items]) => html`
      <section class="section">
        ${title ? html`<h3 class="section-title">${title}</h3>` : nothing}
        ${items.map((field) => this.renderField(field))}
      </section>
    `);
  }

  private renderField(field: EditorActionField) {
    if (!field.isApplicable || this.locked.has(field.name)) {
      return nothing;
    }

    if (this.simple(field)) {
      return html`
        <div class="row">
          <span class="label">${field.label}${field.required ? html`<span class="required">*</span>` : nothing}
            ${field.hint ? html`<wg-info-hint .text=${field.hint} .label=${field.label}></wg-info-hint>` : nothing}</span>
          <div class="control">${this.control(field)}</div>
        </div>
      `;
    }

    return html`
      <div class="row">
        <span class="label">${field.label}${field.required ? html`<span class="required">*</span>` : nothing}
          ${field.hint ? html`<wg-info-hint .text=${field.hint} .label=${field.label}></wg-info-hint>` : nothing}</span>
        <wg-action-field class="complex" .field=${field} .hideLabel=${true}></wg-action-field>
      </div>
    `;
  }

  private control(field: EditorActionField) {
    if (field.kind === 'Bool') {
      return html`<input type="checkbox" .checked=${field.value === 'true'}
        @change=${(event: Event) => void editor.action.patchActionField(field.name, 'bool',
          (event.target as HTMLInputElement).checked ? 'true' : 'false')} />`;
    }

    if (field.kind === 'Choice' && field.options.length > 0) {
      return html`<select .value=${field.value}
        @change=${(event: Event) => void editor.action.patchActionField(field.name, 'choice',
          (event.target as HTMLSelectElement).value)}>
        ${field.options.map((option) => html`<option value=${option.value}>${option.label}</option>`)}
      </select>`;
    }

    const type = field.isNumber ? 'number' : 'text';
    return html`
      <input .type=${type} .value=${field.value || field.display}
        @change=${(event: Event) => void editor.action.patchActionField(field.name,
          field.isNumber ? 'number' : 'text', (event.target as HTMLInputElement).value)} />
      ${field.unitLabel ? html`<span class="unit">${field.unitLabel}</span>` : nothing}
    `;
  }

  // eslint-disable-next-line complexity -- one guard for every field family the old form renders.
  private simple(field: EditorActionField): boolean {
    return !field.takesFormula && !field.isWindow && !field.isWindowRule && !field.isRegionList
      && !field.isImageList && !field.isColourPoints && !field.isColourRows && !field.isKeySequence
      && !field.isNarrow && !field.isPath && !field.isCode && !field.isMultiline && !field.isMacro
      && !field.isStepChoice && !field.isRecord && !field.isPoint && !field.isColor
      && !field.isSelector && !field.isBrowserTarget && !field.isImage && !field.condition?.editable;
  }

  private fields(form: EditorActionForm, common: boolean): EditorActionField[] {
    const rows = common ? form.rows : [...form.rows, ...form.advancedRows];
    const wanted = common
      ? new Set([...(ACTION_SEMANTICS[form.actionKey]?.summary ?? []), 'region', 'recognitionMode', 'waitTimeoutMs', 'waitIntervalMs', 'followUp'])
      : null;
    return rows
      .flatMap((row) => row.cells)
      .filter((field) => !wanted || wanted.has(field.name));
  }

  private imageField(form: EditorActionForm): EditorActionField | null {
    return [...form.rows, ...form.advancedRows].flatMap((row) => row.cells).find((field) => field.isImageList) ?? null;
  }

  private renderNote(form: EditorActionForm) {
    return html`
      <div class="row">
        <span class="label">${t('Add.StepComment')}</span>
        <input class="note-input" .value=${form.meta.comment} placeholder=${t('Add.StepCommentPlaceholder')}
          @change=${(event: Event) => void editor.action.patchActionMeta('comment',
            (event.target as HTMLInputElement).value)} />
      </div>
    `;
  }

  private renderCommonReturns(form: EditorActionForm) {
    const outputs = new Set(ACTION_SEMANTICS[form.actionKey]?.outputs ?? []);
    const rows = form.returns.filter((row) => outputs.has(row.key));
    return rows.length > 0
      ? html`<section class="section"><h3 class="section-title">${t('Add.Page.Returns')}</h3><wg-action-returns .rows=${rows}></wg-action-returns></section>`
      : nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-inspector-param': WgInspectorParam;
  }
}
