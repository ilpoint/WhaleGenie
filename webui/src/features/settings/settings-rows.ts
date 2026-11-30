import { html, nothing, type TemplateResult } from 'lit';
import { t } from '../../shared/strings/strings.js';
import '../../shared/hints/info-hint.js';

export interface RowHint {
  hint?: string;
  info?: string;
}

/** The `checked` a Fluent switch reports after its change event. */
export function checkedFrom(event: Event): boolean {
  return (event.target as HTMLElement & { checked?: unknown }).checked === true;
}

export function infoHint(key: string): TemplateResult {
  return html`<wg-info-hint .text=${t(key)}></wg-info-hint>`;
}

export function rowLabel(labelKey: string, extras: RowHint = {}): TemplateResult {
  return html`
    <div class="row-label">
      <span class="label-text">${t(labelKey)}${extras.info ? infoHint(extras.info) : nothing}</span>
      ${extras.hint ? html`<span class="hint">${t(extras.hint)}</span>` : nothing}
    </div>
  `;
}

/** Label and explanation on the left, control on the right: the one shape a settings row has. */
export function controlRow(
  labelKey: string,
  control: TemplateResult | typeof nothing,
  extras: RowHint = {},
): TemplateResult {
  return html`
    <div class="row">
      ${rowLabel(labelKey, extras)}
      <div class="control">${control}</div>
    </div>
  `;
}

export function switchRow(
  labelKey: string,
  checked: boolean,
  onChange: (value: boolean) => void,
  extras: RowHint = {},
): TemplateResult {
  return controlRow(labelKey, html`
    <fluent-switch aria-label=${t(labelKey)} ?checked=${checked}
      @change=${(event: Event) => onChange(checkedFrom(event))}></fluent-switch>
  `, extras);
}

/** A switch and its label in one compact cell, for the wheel's dense option grid. */
export function switchCell(
  labelKey: string,
  checked: boolean,
  onChange: (value: boolean) => void,
): TemplateResult {
  return html`
    <div class="switch-cell">
      <fluent-switch aria-label=${t(labelKey)} ?checked=${checked}
        @change=${(event: Event) => onChange(checkedFrom(event))}></fluent-switch>
      <span>${t(labelKey)}</span>
    </div>
  `;
}