import { html, nothing, type TemplateResult } from 'lit';
import type { RunState } from '../../shared/bridge/protocol.js';
import { t } from '../../shared/strings/strings.js';

export interface VariableActions {
  query(value: string): void;
}

/** The inspector's variable page: watched names first, then globals and each macro's locals. */
export function renderVariables(run: RunState | null, query: string,
  actions: VariableActions): TemplateResult | typeof nothing {
  if (!run) {
    return nothing;
  }

  const wanted = query.trim().toLowerCase();
  const matches = (values: string[]): boolean => wanted.length === 0
    || values.some((value) => value.toLowerCase().includes(wanted));
  const watches = (run.watches ?? []).filter((watch) =>
    matches([watch.name, watch.type, watch.value]));
  const globals = (run.globals ?? []).filter((item) =>
    matches([item.name, item.type, item.value, item.defaultValue]));
  const locals = (run.locals ?? []).filter((item) => matches([item.name, item.macro, item.type]));
  const empty = watches.length === 0 && globals.length === 0 && locals.length === 0;

  return html`
    <div class="vars">
      ${rate(run)}
      <label class="variable-search">
        <span class="visually-hidden">${t('Run.Variables')}</span>
        <input type="search" .value=${query} placeholder=${t('Run.Variables')}
          @input=${(event: Event) => actions.query((event.target as HTMLInputElement).value)} />
      </label>
      ${watches.length === 0 ? nothing : html`
        <div class="watch-grid">
          ${watches.map((watch) => html`
            <div class="watch">
              <span>${watch.name}</span><span>${watch.type}</span><span>${watch.value}</span>
            </div>
          `)}
        </div>
      `}
      ${globals.length === 0 ? nothing : html`
        <h4>${t('Variable.Globals')}</h4>
        <div class="var-grid">
          ${globals.map((item) => html`
            <div class="var"><span>${item.name}</span><span>${item.type}</span><span>${item.value}</span></div>
          `)}
        </div>
      `}
      ${locals.length === 0 ? nothing : html`
        <h4>${t('Variable.Locals')}</h4>
        <div class="var-grid">
          ${locals.map((item) => html`
            <div class="var"><span>${item.name}</span><span>${item.type}</span><span>${item.macro}</span></div>
          `)}
        </div>
      `}
      ${empty ? html`<p class="hint">${t('Run.NoVariables')}</p>` : nothing}
    </div>
  `;
}

function rate(run: RunState): TemplateResult | typeof nothing {
  const inputRate = run.inputRate ?? 0;
  const owner = run.inputRateOwner ?? '';
  if (inputRate <= 0 && owner.length === 0) {
    return nothing;
  }

  return html`
    <div class="rate">
      ${inputRate > 0
        ? html`<span class="pair">${t('Settings.InputLimit')} ${String(inputRate)} ${t('Settings.InputLimitUnit')}</span>`
        : nothing}
      ${owner.length > 0 ? html`<span class="owner">${owner}</span>` : nothing}
    </div>
  `;
}