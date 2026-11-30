import { html, type TemplateResult } from 'lit';
import type { RunState } from '../../shared/bridge/protocol.js';
import { t } from '../../shared/strings/strings.js';
import { renderLooks, type LookActions, type LookViewerState } from './run-look.js';
import { renderVariables } from './run-variables.js';

export type InspectorTab = 'variables' | 'looks';

export interface InspectorActions {
  tab(value: InspectorTab): void;
  variableQuery(value: string): void;
  look: LookActions;
}

/** The right-hand inspector: variables for the current run, or the pictures steps left behind. */
export function renderInspector(run: RunState | null, tab: InspectorTab, variableQuery: string,
  viewer: LookViewerState, actions: InspectorActions): TemplateResult {
  const looks = run?.looks?.length ?? 0;
  return html`
    <section class="inspector">
      <div class="pane-head">
        <h2>${t('Run.Inspector')}</h2>
        <div class="inspector-tabs" role="tablist" aria-label=${t('Run.Inspector')}>
          <button type="button" role="tab" class=${tab === 'variables' ? 'active' : ''}
            aria-selected=${String(tab === 'variables')} @click=${() => actions.tab('variables')}>
            ${t('Run.TabVariables')}
          </button>
          <button type="button" role="tab" class=${tab === 'looks' ? 'active' : ''}
            aria-selected=${String(tab === 'looks')} @click=${() => actions.tab('looks')}>
            ${t('Run.TabLooks')}${looks > 0 ? html`<span class="count">${looks}</span>` : ''}
          </button>
        </div>
      </div>
      <div class="inspector-scroll">
        ${tab === 'variables'
          ? renderVariables(run, variableQuery, { query: (value) => actions.variableQuery(value) })
          : renderLooks(run, actions.look, viewer)}
      </div>
    </section>
  `;
}