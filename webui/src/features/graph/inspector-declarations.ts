import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../shared/strings/strings.js';
import type {
  EditorMacroFieldSnapshot,
  EditorMacroParameterSnapshot,
  EditorMacroResultSnapshot,
  GraphSettingCommand,
} from '../../shared/bridge/generated/types.js';
import { inspectorBase } from './inspector-css.js';
import {
  changedValue,
  DECLARATION_TYPES,
  declaration,
  plainParts,
  resetControls,
  typeLabel,
} from './inspector-field.js';
import './inspector-field.js';

type Family = 'parameter' | 'result';

/** What a kind or a required mark belongs to: a declaration of a family, and a field of a record in it. */
interface SettingAt {
  family: Family;
  index: number;
  fieldIndex?: number;
}

/** One declaration of either family; a parameter carries the default and the required mark a result has not. */
interface Row {
  name: string;
  type: string;
  description: string;
  fields: readonly EditorMacroFieldSnapshot[];
  parameter: EditorMacroParameterSnapshot | null;
}

/**
 * The interface a workflow declares: the parameters a call fills in and the results it hands
 * back, each with the fields of a record. A declaration is a block of lines that fits the
 * inspector at its narrowest, so every control is in view without a sideways scroll. A change
 * leaves as one `setting-command` for the page, which owns the host and answers with the
 * declarations as they stand after it.
 */
@customElement('wg-inspector-declarations')
export class WgInspectorDeclarations extends LitElement {
  static styles = [
    inspectorBase,
    css`
      :host {
        display: block;
      }
      h3 {
        margin-top: var(--spacingVerticalS);
      }
      .list {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--spacingVerticalXS);
        margin-bottom: var(--spacingVerticalXS);
      }
      .row {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--spacingVerticalXS);
        min-width: 0;
        padding-top: var(--spacingVerticalXS);
        border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      }
      /* One line of a block: what fits stays on it, and what does not wraps rather than being cut off. */
      .line {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--spacingHorizontalXS);
        min-width: 0;
      }
      /* A text takes the width the line has to spare, and never less than the field inside it asks for. */
      .line > wg-setting-text,
      .line > input {
        flex: 1 1 96px;
        min-width: 96px;
      }
      .line > select {
        flex: 0 0 auto;
        max-width: 100%;
      }
      .line > button,
      .actions button {
        padding: 0 var(--spacingHorizontalXS);
        white-space: nowrap;
      }
      .actions {
        display: flex;
        flex: 0 0 auto;
        gap: var(--spacingHorizontalXS);
      }
      .check {
        display: flex;
        flex: 0 0 auto;
        align-items: center;
        gap: var(--spacingHorizontalXS);
      }
      .fields {
        display: grid;
        gap: var(--spacingVerticalXS);
        min-width: 0;
        padding-left: var(--spacingHorizontalS);
        border-left: var(--strokeWidthThicker) solid var(--colorNeutralStroke2);
      }
      .field-list {
        display: grid;
        gap: var(--spacingVerticalXS);
        margin: 0;
        padding: 0;
        list-style: none;
      }
    `,
  ];

  @property({ attribute: false })
  parameters: readonly EditorMacroParameterSnapshot[] = [];

  @property({ attribute: false })
  results: readonly EditorMacroResultSnapshot[] = [];

  /** Whether this page may change the declarations at all. */
  @property({ type: Boolean })
  disabled = false;

  /** How many commands the host refused; a change puts every control back to its answered value. */
  @property({ type: Number })
  resets = 0;

  render() {
    return html`
      <p class="hint">${t('MacroInterface.Hint')}</p>
      <h3>${t('MacroInterface.Parameters')}</h3>
      ${this.parameters.length > 0
        ? this.list('parameter')
        : html`<p class="empty">${t('MacroInterface.NoParameters')}</p>`}
      <button type="button" data-action="add-parameter" ?disabled=${this.disabled}
        @click=${() => this.fire(declaration('parameter', 'add'))}>${t('MacroInterface.AddParameter')}</button>
      <h3>${t('MacroInterface.Results')}</h3>
      ${this.results.length > 0
        ? this.list('result')
        : html`<p class="empty">${t('MacroInterface.NoResults')}</p>`}
      <button type="button" data-action="add-result" ?disabled=${this.disabled}
        @click=${() => this.fire(declaration('result', 'add'))}>${t('MacroInterface.AddResult')}</button>
    `;
  }

  protected updated(changed: PropertyValues): void {
    if (changed.has('resets')) {
      resetControls(this.renderRoot);
    }
  }

  private rows(family: Family): Row[] {
    return family === 'parameter'
      ? this.parameters.map((parameter) => ({ ...parameter, parameter }))
      : this.results.map((result) => ({ ...result, parameter: null }));
  }

  /** The declarations of one family as blocks, and the hint that follows the parameters. */
  private list(family: Family) {
    const rows = this.rows(family);
    return html`
      <div class="list" data-family=${family}>
        ${rows.map((row, index) => this.row(family, row, index, rows.length))}
      </div>
      ${family === 'parameter' ? html`<p class="hint">${t('MacroInterface.DefaultHint')}</p>` : nothing}
    `;
  }

  private row(family: Family, row: Row, index: number, count: number) {
    const parameter = row.parameter;
    return html`
      <div class="row" data-index=${index}>
        <div class="line">
          ${this.text(family, index, 'name', row.name, t('MacroInterface.Name'))}
          ${this.select('patch', { family, index }, row.type, t('MacroInterface.Type'))}
          <div class="actions">${this.actions(family, index, count)}</div>
        </div>
        ${parameter ? html`
          <div class="line">
            <label class="check">
              ${this.required(parameter, index)}
              <span>${t('MacroInterface.Required')}</span>
            </label>
            ${this.defaultCell(parameter, index)}
          </div>` : nothing}
        <div class="line">${this.text(family, index, 'description', row.description, t('MacroInterface.Description'))}</div>
        ${row.type === 'Record' || row.fields.length > 0 ? this.fields(family, row.fields, index) : nothing}
      </div>
    `;
  }

  /** A text of a block: the label is what a reader hears, the lines stay compact without one. */
  private text(family: Family, index: number, field: string, value: string, label: string) {
    return html`
      <wg-setting-text bare data-field=${field} .label=${label} .value=${value} .disabled=${this.disabled}
        .resets=${this.resets}
        @field-commit=${(event: CustomEvent<string>) => this.send(event, declaration(family, 'patch', { index, field, value: event.detail }))}>
      </wg-setting-text>`;
  }

  /** A kind: the words for every kind the host knows, and the one this declaration already has. */
  private select(action: string, at: SettingAt, type: string, label: string) {
    const types = DECLARATION_TYPES.includes(type) ? DECLARATION_TYPES : [...DECLARATION_TYPES, type];
    return html`
      <select aria-label=${label} data-answered=${type} .value=${type} ?disabled=${this.disabled}
        @change=${(event: Event) => this.onKind(event, action, at)}>
        ${types.map((value) => html`<option value=${value} ?selected=${value === type}>${typeLabel(value)}</option>`)}
      </select>`;
  }

  private required(parameter: EditorMacroParameterSnapshot, index: number) {
    return html`
      <input type="checkbox" aria-label=${t('MacroInterface.Required')} data-answered=${String(parameter.required)}
        .checked=${parameter.required} ?disabled=${this.disabled} @change=${(event: Event) => this.onRequired(event, index)} />`;
  }

  private defaultCell(parameter: EditorMacroParameterSnapshot, index: number) {
    if (parameter.valueForm !== 'text') {
      // Not plain text: the host owns how it is written, so the page shows it and lets it be.
      return html`
        <input class="readonly" type="text" readonly aria-label=${t('MacroInterface.Default')}
          .value=${parameter.default} />`;
    }

    const patch = (value: string): GraphSettingCommand => declaration('parameter', 'patch', {
      index,
      field: 'default',
      value,
      parts: plainParts(value),
    });
    return html`
      <wg-setting-text bare data-field="default" .label=${t('MacroInterface.Default')} .value=${parameter.default}
        .disabled=${this.disabled} .resets=${this.resets}
        @field-commit=${(event: CustomEvent<string>) => this.send(event, patch(event.detail))}>
      </wg-setting-text>`;
  }

  private actions(family: Family, index: number, count: number) {
    return html`
      <button type="button" title=${t('MacroInterface.MoveUp')} aria-label=${t('MacroInterface.MoveUp')}
        ?disabled=${this.disabled || index === 0}
        @click=${() => this.fire(declaration(family, 'move', { index, offset: -1 }))}>↑</button>
      <button type="button" title=${t('MacroInterface.MoveDown')} aria-label=${t('MacroInterface.MoveDown')}
        ?disabled=${this.disabled || index === count - 1}
        @click=${() => this.fire(declaration(family, 'move', { index, offset: 1 }))}>↓</button>
      <button type="button" data-action="remove" ?disabled=${this.disabled}
        @click=${() => this.fire(declaration(family, 'remove', { index }))}>${t('MacroInterface.Remove')}</button>`;
  }

  /** The fields of a record: what each is called, what it holds, and the buttons that change the list. */
  private fields(family: Family, fields: readonly EditorMacroFieldSnapshot[], index: number) {
    return html`
      <div class="fields">
        <p class="hint">${t('MacroInterface.FieldsHint')}</p>
        <ul class="field-list">
          ${fields.map((field, fieldIndex) => html`
            <li class="line">
              <wg-setting-text bare data-field="field-name" .label=${t('MacroInterface.FieldName')} .value=${field.name}
                .disabled=${this.disabled} .resets=${this.resets}
                @field-commit=${(event: CustomEvent<string>) => this.send(event, declaration(family, 'fieldPatch', { index, fieldIndex, field: 'name', value: event.detail }))}>
              </wg-setting-text>
              ${this.select('fieldPatch', { family, index, fieldIndex }, field.type, t('MacroInterface.Type'))}
              <button type="button" data-action="field-remove" ?disabled=${this.disabled}
                @click=${() => this.fire(declaration(family, 'fieldRemove', { index, fieldIndex }))}>${t('MacroInterface.Remove')}</button>
            </li>`)}
        </ul>
        <button type="button" data-action="field-add" ?disabled=${this.disabled}
          @click=${() => this.fire(declaration(family, 'fieldAdd', { index }))}>${t('MacroInterface.AddField')}</button>
      </div>`;
  }

  private onKind(event: Event, action: string, at: SettingAt): void {
    const next = changedValue(event.target as HTMLSelectElement);
    if (next !== null) {
      this.fire(declaration(at.family, action, {
        index: at.index,
        fieldIndex: at.fieldIndex ?? -1,
        field: 'type',
        value: next,
      }));
    }
  }

  private onRequired(event: Event, index: number): void {
    const next = changedValue(event.target as HTMLInputElement);
    if (next !== null) {
      this.fire(declaration('parameter', 'patch', { index, field: 'required', value: next }));
    }
  }

  /** A field was left with something new: one command goes to the page, which owns the host. */
  private send(event: CustomEvent<string>, command: GraphSettingCommand): void {
    event.stopPropagation();
    this.fire(command);
  }

  private fire(command: GraphSettingCommand): void {
    this.dispatchEvent(new CustomEvent<GraphSettingCommand>('setting-command', {
      detail: command,
      bubbles: true,
      composed: true,
    }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-inspector-declarations': WgInspectorDeclarations;
  }
}
