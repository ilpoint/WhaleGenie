import { html } from 'lit';
import type { SettingsWheelState } from '../../shared/bridge/protocol.js';
import { t } from '../../shared/strings/strings.js';

export interface WheelBlockedActions {
  addBlockedRule(): void;
  editBlockedRule(key: string): void;
  removeBlockedRule(key: string): void;
}

export function renderWheelBlockedRules(state: SettingsWheelState,
  actions: WheelBlockedActions) {
  return html`
    <div class="blocked-rules">
      <div class="card-head">
        <h3>${t('Wheel.BlockedRules')}</h3>
        <span class="note">${t('Wheel.BlockedRulesHint')}</span>
      </div>
      ${state.blockedRules.map((rule) => html`
        <div class="rule">
          <strong>${rule.summary}</strong>
          <div class="actions">
            <fluent-button appearance="subtle"
              @click=${() => actions.editBlockedRule(rule.key)}>
              ${t('Wheel.SceneEdit')}
            </fluent-button>
            <fluent-button appearance="subtle"
              @click=${() => actions.removeBlockedRule(rule.key)}>
              ${t('Wheel.SceneRemove')}
            </fluent-button>
          </div>
        </div>
      `)}
      <div class="actions">
        <fluent-button appearance="subtle" @click=${actions.addBlockedRule}>
          ${t('Wheel.BlockedAdd')}
        </fluent-button>
      </div>
    </div>
  `;
}