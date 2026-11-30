import { html, type TemplateResult } from 'lit';
import type { RunState } from '../../shared/bridge/protocol.js';
import { icon } from '../../shared/icons.js';
import { t } from '../../shared/strings/strings.js';
import { statusClass, statusIcon } from './run-view-model.js';

export interface CommandActions {
  command(name: string): void;
}

/** The run strip: loaded macro, state and the five commands that drive one session. */
export function renderCommandBar(run: RunState, actions: CommandActions): TemplateResult {
  const paused = run.paused ?? false;
  const kind = run.statusKind ?? '';
  const running = !paused && (run.busy === true || ((run.canStop === true) && (run.canRun === false)));
  const loadedName = run.loaded || t('Run.NotLoaded');
  const statusText = run.status || t('Run.Ready');
  const runLook = paused || running ? 'subtle' : 'accent';
  const continueLook = paused ? 'accent' : 'subtle';
  const stopLook = running ? 'accent' : 'outline';
  return html`
    <div class="command-bar" role="toolbar" aria-label=${t('Run.Title')}>
      <div class="command-identity">
        <span class="eyebrow">${t('Run.Title')}</span>
        <strong class="loaded-name" title=${loadedName}>${loadedName}</strong>
      </div>
      <div class="run-status ${statusClass(kind)}" role="status" aria-live="polite"
        title=${statusText}>
        <span class="status-icon">${icon(statusIcon(kind))}</span>
        <span class="status-text">${statusText}</span>
      </div>
      <div class="command-actions">
        ${button('run', 'Run.Run', 'Run.RunTip', run.canRun ?? false, runLook, actions)}
        ${button('step', 'Run.Step', 'Run.StepTip', run.canStep ?? false, 'subtle', actions)}
        ${button('continue', 'Run.Continue', 'Run.ContinueTip', paused, continueLook, actions)}
        ${button('skip', 'Run.SkipStep', '', paused, 'subtle', actions)}
        ${button('stop', 'Run.Stop', 'Run.StopTip', run.canStop ?? false, stopLook, actions)}
      </div>
    </div>
  `;
}

function button(command: string, label: string, tip: string, enabled: boolean,
  appearance: string, actions: CommandActions): TemplateResult {
  return html`
    <fluent-button appearance=${appearance} ?disabled=${!enabled}
      title=${tip ? t(tip) : ''} @click=${() => actions.command(command)}>
      ${t(label)}
    </fluent-button>
  `;
}