import { html, nothing, type TemplateResult } from 'lit';
import type { MacroEntry, ProjectState, RunState } from '../../shared/bridge/protocol.js';
import { t } from '../../shared/strings/strings.js';
import { macroMatches } from './run-view-model.js';

export interface MacroRailActions {
  query(value: string): void;
  load(name: string): void;
}

/** The left rail: which macro is loaded, what else can be loaded, and what is waiting on a trigger. */
export function renderMacroRail(project: ProjectState | null, run: RunState | null,
  query: string, actions: MacroRailActions): TemplateResult {
  const macros = project?.macros ?? [];
  const shown = macros.filter((macro) => macroMatches(macro, query));
  let previousGroup = '';
  return html`
    <h1>${t('Run.Title')}</h1>
    <label class="macro-search">
      <span class="visually-hidden">${t('Run.SearchMacro')}</span>
      <input type="search" .value=${query} placeholder=${t('Run.SearchMacro')}
        @input=${(event: Event) => actions.query((event.target as HTMLInputElement).value)} />
    </label>
    <div class="macros" role="list">
      ${shown.map((macro) => {
        const group = macro.group.trim();
        const heading = group.length > 0 && group !== previousGroup;
        previousGroup = group.length > 0 ? group : '';
        return html`
          ${heading ? html`<div class="macro-group">${group}</div>` : nothing}
          ${macroButton(macro, run?.loaded ?? '', actions)}
        `;
      })}
      ${shown.length === 0 ? html`<p class="hint">${t('Run.NoMacros')}</p>` : nothing}
    </div>
    ${renderTriggers(run)}
  `;
}

function macroButton(macro: MacroEntry, loaded: string, actions: MacroRailActions): TemplateResult {
  const active = macro.name === loaded;
  return html`
    <button type="button" class="macro-row ${active ? 'active' : ''}"
      aria-pressed=${String(active)} title=${macro.triggerSummary}
      @click=${() => actions.load(macro.name)}>
      <span class="macro-dot ${macro.enabled ? 'enabled' : 'disabled'}" aria-hidden="true"></span>
      <span class="macro-name">${macro.name}</span>
      ${macro.running
        ? html`<span class="macro-running" title=${t('Run.Running')}>${t('Run.Running')}</span>`
        : nothing}
    </button>
  `;
}

function renderTriggers(run: RunState | null): TemplateResult | typeof nothing {
  const triggers = run?.triggers ?? [];
  if (triggers.length === 0) {
    return nothing;
  }

  return html`
    <details class="triggers">
      <summary>${t('Run.Triggers')} <span class="count">${triggers.length}</span></summary>
      <p class="hint">${t('Run.TriggersHint')}</p>
      <div class="trigger-list">
        ${triggers.map((trigger) => html`
          <div class="trigger-row">
            <span class="name">${trigger.name}</span>
            <span class="kind">${trigger.kind}</span>
            ${trigger.status ? html`<span class="status">${trigger.status}</span>` : nothing}
            <span class="checked">${trigger.checked}</span>
            ${trigger.detail ? html`<span class="detail">${trigger.detail}</span>` : nothing}
          </div>
        `)}
      </div>
    </details>
  `;
}