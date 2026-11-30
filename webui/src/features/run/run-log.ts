import { html, nothing, type TemplateResult } from 'lit';
import type { RunLine } from '../../shared/bridge/protocol.js';
import { icon } from '../../shared/icons.js';
import { renderFollowToggle } from './run-follow-toggle.js';
import { t } from '../../shared/strings/strings.js';
import { filterLogs, logLevelClass, logLevelKey, type LogFilter } from './run-view-model.js';

export interface LogActions {
  filter(value: LogFilter): void;
  query(value: string): void;
  follow(value: boolean): void;
  copy(): void;
}

export interface LogViewState {
  filter: LogFilter;
  query: string;
  follow: boolean;
}

/** The log pane: levels, a local filter, a copy command and a follow switch of its own. */
export function renderLog(lines: RunLine[], view: LogViewState,
  actions: LogActions): TemplateResult {
  const shown = filterLogs(lines, view.filter, view.query);
  return html`
    <section class="log">
      <div class="pane-head">
        <h2>${t('Run.Log')} <span class="count">${shown.length}</span></h2>
        <div class="log-filters" role="group" aria-label=${t('Run.Log')}>
          ${filterButton('all', 'Run.LogFilterAll', view, actions)}
          ${filterButton('info', 'Run.LogFilterInfo', view, actions)}
          ${filterButton('warn', 'Run.LogFilterWarn', view, actions)}
          ${filterButton('error', 'Run.LogFilterError', view, actions)}
        </div>
        <label class="log-filter">
          <span class="visually-hidden">${t('Run.FilterLog')}</span>
          <input type="search" .value=${view.query} placeholder=${t('Run.FilterLog')}
            @input=${(event: Event) => actions.query((event.target as HTMLInputElement).value)} />
        </label>
        <button class="ghost copy-log" type="button" title=${t('Run.CopyLog')}
          aria-label=${t('Run.CopyLog')} @click=${() => actions.copy()}>
          ${icon('copy')}
        </button>
        ${renderFollowToggle(view.follow, 'Run.FollowLog', 'Run.JumpToLatest', actions.follow)}
      </div>
      <div class="log-scroll" @wheel=${() => actions.follow(false)}>
        ${shown.map((line) => html`
          <div class="log-line ${logLevelClass(line.level)}">
            <span class="time">${line.time}</span>
            <span class="level">${logLevelKey(line.level).length > 0
              ? t(logLevelKey(line.level)) : line.level}</span>
            <span class="text">${line.text}</span>
          </div>
        `)}
        ${shown.length === 0 ? html`<p class="hint">${t('Run.NoLog')}</p>` : nothing}
      </div>
    </section>
  `;
}

function filterButton(value: LogFilter, label: string, view: LogViewState,
  actions: LogActions): TemplateResult {
  return html`
    <button type="button" class="log-filter-button ${view.filter === value ? 'active' : ''}"
      data-level=${value} aria-pressed=${String(view.filter === value)}
      @click=${() => actions.filter(value)}>${t(label)}</button>
  `;
}