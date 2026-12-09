import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../shared/strings/strings.js';
import type { ParamField } from './node-params.js';

/**
 * The parameter panel for one node. It only renders the fields the model hands it and reports each
 * edit upward as the field commits; the document and undo stack stay outside, so closing the panel
 * changes nothing by itself.
 */
@customElement('wg-node-params')
export class NodeParamsPanel extends LitElement {
  @property({ attribute: false }) fields: readonly ParamField[] = [];

  @property({ attribute: false }) label = '';

  static styles = css`
    :host {
      display: block;
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground1);
      font: var(--fontFamilyBase, 13px system-ui);
    }
    .title {
      font-weight: 600;
      padding: 8px 12px;
      border-bottom: 1px solid var(--colorNeutralStroke2);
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
    .connected {
      color: var(--colorNeutralForeground3);
      font-style: italic;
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
      <div class="title">${this.label}</div>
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

    return html`
      <div class="field">
        <label for=${field.name}>${field.name}</label>
        ${this.renderInput(field)}
      </div>
    `;
  }

  private renderInput(field: ParamField) {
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

  private close(): void {
    this.dispatchEvent(new CustomEvent('close'));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-node-params': NodeParamsPanel;
  }
}
