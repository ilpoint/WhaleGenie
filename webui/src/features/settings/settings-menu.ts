import { html, nothing } from 'lit';
import type { SettingsMenuPreviewPage, SettingsMenuState } from '../../shared/bridge/protocol.js';
import { t } from '../../shared/strings/strings.js';
import '../../shared/input/hotkey-keys.js';
import { switchRow } from './settings-rows.js';

export interface MenuActions {
  beginCapture(): void;
  captureKey(event: KeyboardEvent): void;
  capturePointer(event: PointerEvent): void;
  setMiddle(): void;
  clear(): void;
  addRule(): void;
  addBlockedRule(): void;
  previewRule(key: string): void;
  editRule(key: string, blocked: boolean): void;
  removeRule(key: string, blocked: boolean): void;
  moveRule(key: string, step: number): void;
  moveRuleTo(key: string, target: string): void;
  setRememberPinned(value: boolean): void;
  setOnlyInPrograms(value: boolean): void;
}

export function renderMenu(state: SettingsMenuState, capturing: boolean, actions: MenuActions) {
  return html`
    <section class="card" data-settings-section="menu">
      <div class="card-head">
        <h2>${t('Settings.MenuLauncher')}</h2>
        <span class="note">${t('Settings.MenuLauncherNote')}</span>
      </div>
      <p class="hint">${t('Settings.MenuLauncherHint')}</p>
      <div class="hotkey-row">
        <button type="button" class="binding hotkey-binding ${capturing ? 'capture-target' : ''}"
          data-menu-capture aria-label=${t('Settings.MenuLauncher')}
          @click=${actions.beginCapture}
          @keydown=${(event: KeyboardEvent) => actions.captureKey(event)}
          @pointerdown=${(event: PointerEvent) => actions.capturePointer(event)}
          @auxclick=${(event: MouseEvent) => event.preventDefault()}
          @contextmenu=${(event: MouseEvent) => event.preventDefault()}>
          ${capturing
            ? html`<span>${t('Settings.HotkeyPress')}</span>`
            : html`<wg-hotkey-keys .display=${state.display}></wg-hotkey-keys>`}
        </button>
        ${capturing
          ? nothing
          : html`<fluent-button appearance="subtle" @click=${actions.beginCapture}>
              ${t('Settings.HotkeySet')}
            </fluent-button>`}
        <fluent-button appearance="subtle" @click=${actions.setMiddle}>
          ${t('Settings.MiddleButton')}
        </fluent-button>
        <fluent-button appearance="subtle" @click=${actions.clear}>
          ${t('Settings.HotkeyClear')}
        </fluent-button>
      </div>
      <p class="status">${state.status}</p>
      ${switchRow('Settings.MenuOnlyInPrograms', state.onlyInPrograms,
        actions.setOnlyInPrograms,
        { hint: 'Settings.MenuOnlyInProgramsHint', info: 'Settings.MenuOnlyInProgramsInfo' })}
      ${switchRow('Settings.RememberMenuPin', state.rememberPinned, actions.setRememberPinned,
        { hint: 'Settings.RememberMenuPinNote' })}
    </section>

    <section class="card" data-settings-section="menu">
      <div class="card-head">
        <h2>${t('Settings.MenuWindowRules')}</h2>
        <span class="note">${t('Settings.MenuWindowRulesNote')}</span>
      </div>
      <p class="hint">${t('Settings.MenuRuleHint')}</p>
      <p class="hint">${t('Settings.MenuRulePagesInMenu')}</p>
      <div class="rule-list" role="list">
        ${state.rules.map((rule) => html`
          <div class="rule ${rule.key === state.previewRule ? 'selected' : ''}" role="listitem"
            draggable=${String(!rule.isDefault && !rule.isBlocked)}
            @dragstart=${(event: DragEvent) => startDrag(event, rule.key)}
            @dragover=${(event: DragEvent) => allowDrop(event, rule)}
            @drop=${(event: DragEvent) => drop(event, rule.key, actions)}>
            <div class="rule-text" @click=${() => actions.previewRule(rule.key)}>
              <strong>${rule.summary}</strong>
              <span>
                ${rule.isDefault ? t('Settings.MenuRuleDefault') : nothing}
                ${rule.isBlocked ? t('Settings.MenuRuleBlocked') : nothing}
              </span>
            </div>
            <div class="rule-buttons">
              <fluent-button appearance="subtle" ?disabled=${rule.isDefault}
                @click=${() => actions.editRule(rule.key, rule.isBlocked)}>
                ${t('Settings.MenuRuleEdit')}
              </fluent-button>
              <fluent-button appearance="subtle" ?disabled=${rule.isDefault}
                @click=${() => actions.removeRule(rule.key, rule.isBlocked)}>
                ${t('Settings.MenuRuleRemove')}
              </fluent-button>
              <fluent-button appearance="subtle" ?disabled=${rule.isDefault || rule.isBlocked}
                @click=${() => actions.moveRule(rule.key, -1)}>
                ${t('Settings.MenuRuleUp')}
              </fluent-button>
              <fluent-button appearance="subtle" ?disabled=${rule.isDefault || rule.isBlocked}
                @click=${() => actions.moveRule(rule.key, 1)}>
                ${t('Settings.MenuRuleDown')}
              </fluent-button>
            </div>
          </div>
        `)}
      </div>
      <div class="actions">
        <fluent-button appearance="accent" @click=${actions.addRule}>
          ${t('Settings.MenuRuleAdd')}
        </fluent-button>
        <fluent-button appearance="subtle" @click=${actions.addBlockedRule}>
          ${t('Settings.MenuBlockedAdd')}
        </fluent-button>
      </div>
      <div class="menu-preview">
        <div class="card-head">
          <h3>${t('Settings.MenuPreview')}</h3>
          <span class="note">${t('Settings.MenuPreviewHint')}</span>
        </div>
        ${state.previewPages.length > 0
          ? html`<div class="preview-pages">
              ${state.previewPages.map((page) => renderPreviewPage(page))}
            </div>`
          : html`<p class="hint">${t('Settings.MenuPreviewEmpty')}</p>`}
      </div>
      ${state.problem ? html`<p class="error">${state.problem}</p>` : nothing}
    </section>
  `;
}

function renderPreviewPage(page: SettingsMenuPreviewPage) {
  return html`
    <div class="preview-page">
      <span class="preview-number">${page.number}</span>
      <div class="preview-grid">
        ${Array.from({ length: 12 }, (_, index) => {
          const row = Math.floor(index / 4);
          const column = index % 4;
          const cell = page.cells.find((candidate) =>
            candidate.row === row && candidate.column === column);
          return html`
            <span class="preview-cell ${cell?.enabled ? '' : 'off'}"
              title=${cell?.macroName ?? ''}>${cell?.macroName ?? ''}</span>`;
        })}
      </div>
    </div>
  `;
}

function startDrag(event: DragEvent, key: string): void {
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', key);
  }
}

function allowDrop(event: DragEvent, rule: { isDefault: boolean; isBlocked: boolean }): void {
  if (!rule.isDefault && !rule.isBlocked) {
    event.preventDefault();
  }
}

function drop(event: DragEvent, target: string, actions: MenuActions): void {
  event.preventDefault();
  const source = event.dataTransfer?.getData('text/plain');
  if (source && source !== target) {
    actions.moveRuleTo(source, target);
  }
}