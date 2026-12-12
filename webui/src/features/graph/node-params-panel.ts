import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../shared/strings/strings.js';
import type { ParamColumn, ParamField } from './node-params.js';

/**
 * The parameter panel for one node. It only renders the fields the model hands it and reports each
 * edit upward as the field commits; the document and undo stack stay outside, so closing the panel
 * changes nothing by itself.
 */
@customElement('wg-node-params')
export class NodeParamsPanel extends LitElement {
  @property({ attribute: false }) fields: readonly ParamField[] = [];

  @property({ attribute: false }) label = '';

  /** Whether the run has a breakpoint armed on the selected node. */
  @property({ attribute: false }) armed = false;

  /** Whether the node can take a breakpoint in the run that is loaded. */
  @property({ attribute: false }) canBreak = false;

  /** Whether the run is holding another macro, or none: the page then says where to load this one. */
  @property({ attribute: false }) needsRun = false;

  static styles = css`
    :host {
      display: block;
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground1);
      font: var(--fontFamilyBase, 13px system-ui);
    }
    .title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
      padding: 8px 12px;
      border-bottom: 1px solid var(--colorNeutralStroke2);
    }
    .title span {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .break {
      flex: none;
      width: 14px;
      height: 14px;
      padding: 0;
      border: var(--strokeWidthThin, 1px) solid var(--colorNeutralStroke2);
      border-radius: 50%;
      background: transparent;
      cursor: pointer;
    }
    .break:hover:not(:disabled) {
      border-color: var(--colorPaletteRedBorder2);
    }
    .break.on {
      border-color: var(--colorPaletteRedBorder2);
      background: var(--colorPaletteRedBackground3);
    }
    .break:disabled {
      opacity: 0.45;
      cursor: default;
    }
    .field {
      display: grid;
      grid-template-columns: 120px 1fr;
      gap: 8px;
      align-items: center;
      padding: 6px 12px;
    }
    .field label {
      color: var(--colorNeutralForeground2);
      font-size: 12px;
    }
    input,
    select {
      min-width: 0;
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground3);
      border: 1px solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium, 4px);
      padding: 4px 8px;
      font: inherit;
    }
    .control {
      display: flex;
      gap: 6px;
      min-width: 0;
    }
    .control input,
    .control select {
      flex: 1;
    }
    button.value {
      white-space: nowrap;
    }
    .connected {
      color: var(--colorNeutralForeground3);
      font-style: italic;
    }
    .rows-field {
      align-items: start;
    }
    .rows {
      display: grid;
      gap: 6px;
    }
    .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
      gap: 6px;
      align-items: center;
    }
    .hint {
      margin: 0;
      color: var(--colorNeutralForeground3);
      font-size: 12px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding: 10px 12px;
      border-top: 1px solid var(--colorNeutralStroke2);
    }
    button {
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground3);
      border: 1px solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium, 4px);
      padding: 4px 12px;
      font: inherit;
      cursor: pointer;
    }
  `;

  render() {
    if (this.fields.length === 0) {
      return nothing;
    }

    return html`
      <div class="title">
        <span>${this.label}</span>
        <button type="button" class=${'break' + (this.armed ? ' on' : '')} data-action="breakpoint"
          aria-pressed=${String(this.armed)} ?disabled=${!this.canBreak}
          title=${t(this.armed ? 'Run.BreakpointOff' : 'Run.BreakpointSet')}
          @click=${this.emitBreakpoint}></button>
      </div>
      ${this.needsRun ? html`<p class="hint">${t('Graph.BreakpointNeedsRun')}</p>` : nothing}
      ${this.fields.map((field) => this.renderField(field))}
      <div class="actions">
        <button type="button" data-action="close" @click=${this.close}>${t('Common.Close')}</button>
      </div>
    `;
  }

  private renderField(field: ParamField) {
    if (field.connected) {
      return html`
        <div class="field">
          <label>${field.name}</label>
          <span class="connected" data-field=${field.name}>${t('Graph.Connected')}</span>
        </div>
      `;
    }

    if (field.rows === 'returns') {
      return html`
        <div class="field rows-field">
          <label>${t('Graph.Returns')}</label>
          ${this.renderReturns(field)}
        </div>
      `;
    }

    if (field.columns) {
      return html`
        <div class="field rows-field">
          <label>${field.name}</label>
          ${this.renderTable(field)}
        </div>
      `;
    }
    if (field.child) {
      return html`
        <div class="field">
          <label>${field.name}</label>
          <div class="control">
            <button type="button" data-action="edit-list" data-field=${field.name}
              @click=${() => this.emitList(field.name)}>${t('Graph.EditSubgraph')}</button>
          </div>
        </div>
      `;
    }

    return html`
      <div class="field">
        <label for=${field.name}>${field.name}</label>
        <div class="control">
          ${this.renderInput(field)}
          ${field.valued ? html`
            <button type="button" class="value" data-action="value" title=${t('Add.Value')}
              @click=${() => this.emitValue(field.name)}>${t('Add.Value')}</button>
          ` : nothing}
          ${field.picker ? html`
            <button type="button" class="value" data-action="pick" data-field=${field.name}
              @click=${() => this.emitPick(field.name)}>${t('Graph.Pick')}</button>
          ` : nothing}
        </div>
      </div>
    `;
  }

  /**
   * A row table: one input per column the action declares, and a row added or removed as a whole.
   * A cell keeps what was written into it, so a value that is not text is shown as its JSON.
   */
  private renderTable(field: ParamField) {
    const columns = field.columns ?? [];
    const rows = this.tableRows(field);
    return html`
      <div class="rows" data-field=${field.name}>
        ${rows.map((_row, index) => html`
          <div class="row" style=${`grid-template-columns: repeat(${columns.length}, minmax(0, 1fr)) auto`}>
            ${columns.map((column) => this.renderCell(field, rows, index, column))}
            <button type="button" data-action="remove-row"
              @click=${() => this.emit(field.name, rows.filter((_, at) => at !== index))}>
              ${t('Editor.Delete')}
            </button>
          </div>
        `)}
        <button type="button" data-action="add-row"
          @click=${() => this.emit(field.name, [...rows,
            Object.fromEntries(columns.map((column) => [column.name, column.role === 'Flag' ? false : '']))])}>
          ${t('Editor.AddRow')}
        </button>
      </div>
    `;
  }

  private renderCell(field: ParamField, rows: Array<Record<string, unknown>>, index: number, column: ParamColumn) {
    const value = (rows[index] ?? {})[column.name];
    const write = (next: unknown) => this.emit(field.name,
      rows.map((row, at) => (at === index ? { ...row, [column.name]: next } : row)));
    if (column.role === 'Flag') {
      return html`<input type="checkbox" data-role=${column.name} .checked=${value === true}
        @change=${(event: Event) => write((event.target as HTMLInputElement).checked)} />`;
    }

    const shown = value === undefined || value === null ? ''
      : typeof value === 'object' ? JSON.stringify(value) : String(value);
    return html`<input data-role=${column.name} .value=${shown}
      @change=${(event: Event) => {
        const text = (event.target as HTMLInputElement).value;
        if (column.role === 'Number' && text.trim().length > 0) {
          write(Number(text));
          return;
        }

        write(text);
      }} />`;
  }

  private tableRows(field: ParamField): Array<Record<string, unknown>> {
    const value = field.value;
    if (!Array.isArray(value)) {
      return [];
    }

    return value
      .filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null && !Array.isArray(row))
      .map((row) => ({ ...row }));
  }

  /** The rows that say where this node's results go: one row per result the author wants to use. */
  private renderReturns(field: ParamField) {
    const rows = this.rowsOf(field);
    const keys = field.resultKeys ?? [];
    return html`
      <div class="rows" data-field=${field.name}>
        ${rows.length === 0 ? html`<p class="hint">${t('Graph.ReturnsHint')}</p>` : nothing}
        ${rows.map((row, index) => html`
          <div class="row">
            <select data-role="key" @change=${(event: Event) =>
              this.emitRow(field, rows, index, 'key', (event.target as HTMLSelectElement).value)}>
              ${keys.map((key) => html`<option value=${key} ?selected=${key === row.key}>${key}</option>`)}
            </select>
            <input data-role="name" .value=${row.name}
              @change=${(event: Event) =>
                this.emitRow(field, rows, index, 'name', (event.target as HTMLInputElement).value)} />
            <button type="button" data-action="remove-row"
              @click=${() => this.emit(field.name, rows.filter((_, at) => at !== index))}>
              ${t('Editor.Delete')}
            </button>
          </div>
        `)}
        <button type="button" data-action="add-row" ?disabled=${keys.length === 0}
          @click=${() => this.emit(field.name, [...rows, { key: this.nextKey(keys, rows), name: '' }])}>
          ${t('Editor.AddRow')}
        </button>
      </div>
    `;
  }

  private rowsOf(field: ParamField): Array<{ key: string; name: string }> {
    const value = field.value;
    if (!Array.isArray(value)) {
      return [];
    }

    return value.map((row) => {
      const record = row as { key?: unknown; name?: unknown };
      return {
        key: typeof record.key === 'string' ? record.key : '',
        name: typeof record.name === 'string' ? record.name : '',
      };
    });
  }

  /** The first result nobody has named yet, so adding a row does not repeat one that exists. */
  private nextKey(keys: readonly string[], rows: ReadonlyArray<{ key: string }>): string {
    const taken = new Set(rows.map((row) => row.key));
    return keys.find((key) => !taken.has(key)) ?? keys[0] ?? '';
  }

  private emitRow(
    field: ParamField,
    rows: ReadonlyArray<{ key: string; name: string }>,
    index: number,
    column: 'key' | 'name',
    value: string,
  ): void {
    const next = rows.map((row, at) => (at === index ? { ...row, [column]: value } : row));
    this.emit(field.name, next);
  }

  private renderInput(field: ParamField) {
    // A value that is not one plain thing — a name, a formula, a record — is written by the value
    // window; the box shows what is stored and stays out of the way.
    if (field.value !== null && typeof field.value === 'object') {
      return html`<input id=${field.name} type="text" readonly .value=${JSON.stringify(field.value)} />`;
    }

    if (field.options.length > 0) {
      return html`
        <select id=${field.name} @change=${(event: Event) => this.emit(field.name, (event.target as HTMLSelectElement).value)}>
          ${field.options.map((option) => html`<option value=${option} ?selected=${option === field.value}>${option}</option>`)}
        </select>
      `;
    }

    if (field.shape === 'Bool') {
      return html`
        <input id=${field.name} type="checkbox" .checked=${field.value === true}
          @change=${(event: Event) => this.emit(field.name, (event.target as HTMLInputElement).checked)} />
      `;
    }

    const type = field.shape === 'Number' ? 'number' : 'text';
    return html`
      <input id=${field.name} type=${type} .value=${field.value === null || field.value === undefined ? '' : String(field.value)}
        @change=${(event: Event) => this.emit(
          field.name,
          type === 'number' ? Number((event.target as HTMLInputElement).value) : (event.target as HTMLInputElement).value,
        )} />
    `;
  }

  private emit(name: string, value: unknown): void {
    this.dispatchEvent(new CustomEvent('param-change', { detail: { name, value } }));
  }

  /** Asks for the shared value window on this field; the workbench owns the session. */
  private emitValue(name: string): void {
    this.dispatchEvent(new CustomEvent('param-value', { detail: { name } }));
  }

  /** Asks the workbench to arm or disarm this node's breakpoint in the run. */
  private emitBreakpoint(): void {
    this.dispatchEvent(new CustomEvent('breakpoint-toggle'));
  }

  /** Asks the workbench to open this child list as a graph of its own. */
  private emitList(name: string): void {
    this.dispatchEvent(new CustomEvent('param-list', { detail: { name } }));
  }

  /** Asks the workbench to put this field's desktop picker up. */
  private emitPick(name: string): void {
    this.dispatchEvent(new CustomEvent('param-pick', { detail: { name } }));
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('close'));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-node-params': NodeParamsPanel;
  }
}
