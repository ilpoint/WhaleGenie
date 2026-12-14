import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { t } from '../../shared/strings/strings.js';
import type { GraphSettingCommand, GraphSettingsSnapshot } from '../../shared/bridge/generated/types.js';
import { inspectorBase } from './inspector-css.js';
import { changedValue, flagSetting, numberSetting, resetControls, textSetting } from './inspector-field.js';
import './inspector-field.js';
import './inspector-declarations.js';

type SettingsTab = 'general' | 'specific' | 'interface';

const TABS: Record<SettingsTab, string> = {
  general: 'Editor.MacroSettings.General',
  specific: 'Editor.MacroSettings.Specific',
  interface: 'Editor.MacroInterface',
};

const ORDER: readonly SettingsTab[] = ['general', 'specific', 'interface'];

/**
 * The workflow's own settings, in three tabs: what it is called and how it is described, what
 * belongs to it alone, and the interface its callers read. Nothing here talks to the host: a
 * change leaves as one `setting-command` for the page, which answers with a fresh snapshot.
 */
@customElement('wg-inspector-settings')
export class WgInspectorSettings extends LitElement {
  static styles = [
    inspectorBase,
    css`
      :host {
        display: block;
      }
      .tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 2px;
      }
      .tab.on {
        background: var(--editor-brand-soft);
        font-weight: 600;
      }
      .panel {
        display: flex;
        flex-direction: column;
        gap: var(--spacingVerticalS);
        padding-top: var(--spacingVerticalS);
      }
      .switch {
        display: flex;
        align-items: center;
        gap: var(--spacingHorizontalXS);
      }
    `,
  ];

  /** The settings as the host last answered them; nothing is drawn until it has. */
  @property({ attribute: false })
  snapshot: GraphSettingsSnapshot | null = null;

  /** How many commands the host refused; a change puts every field back to its answered value. */
  @property({ type: Number })
  resets = 0;

  @state()
  private tab: SettingsTab = 'general';

  render() {
    const snapshot = this.snapshot;
    if (!snapshot) {
      return nothing;
    }
    if (!snapshot.editable) {
      return html`<p class="empty">${t('Editor.SettingsNoWorkflow')}</p>`;
    }

    return html`
      <div class="tabs" role="tablist">
        ${ORDER.map((tab) => html`
          <button type="button" role="tab" class=${this.tab === tab ? 'tab on' : 'tab'}
            aria-selected=${String(this.tab === tab)} @click=${() => { this.tab = tab; }}>${t(TABS[tab])}</button>`)}
      </div>
      <div class="panel" role="tabpanel" aria-label=${t(TABS[this.tab])}>${this.panel(snapshot)}</div>
    `;
  }

  protected updated(changed: PropertyValues): void {
    if (changed.has('resets')) {
      resetControls(this.renderRoot);
    }
  }

  private panel(snapshot: GraphSettingsSnapshot) {
    if (this.tab === 'general') {
      return this.general(snapshot);
    }
    if (this.tab === 'specific') {
      return this.specific(snapshot);
    }
    return html`
      <wg-inspector-declarations .parameters=${snapshot.parameters} .results=${snapshot.results}
        .disabled=${!snapshot.editable} .resets=${this.resets}></wg-inspector-declarations>`;
  }

  private general(snapshot: GraphSettingsSnapshot) {
    return html`
      <wg-setting-text data-field="name" .label=${t('Editor.MacroName')} .value=${snapshot.name}
        .problem=${snapshot.nameProblem} .hint=${snapshot.nameEditable ? '' : t('Editor.NameReadOnlyPackaged')}
        .disabled=${!snapshot.nameEditable} .resets=${this.resets}
        @field-commit=${(event: CustomEvent<string>) => this.send(event, textSetting('name', event.detail))}>
      </wg-setting-text>
      <wg-setting-text data-field="description" .label=${t('Editor.MacroDescription')} .value=${snapshot.description}
        .resets=${this.resets}
        @field-commit=${(event: CustomEvent<string>) => this.send(event, textSetting('description', event.detail))}>
      </wg-setting-text>
      <wg-setting-text data-field="group" .label=${t('Editor.MacroGroup')} .value=${snapshot.group}
        .placeholder=${t('Editor.GroupPlaceholder')} .resets=${this.resets}
        @field-commit=${(event: CustomEvent<string>) => this.send(event, textSetting('group', event.detail))}>
      </wg-setting-text>
    `;
  }

  private specific(snapshot: GraphSettingsSnapshot) {
    return html`
      <p class="hint">${t('Editor.SpecificHint')}</p>
      <label class="switch">
        <input type="checkbox" data-answered=${String(snapshot.followInputLimit)} .checked=${snapshot.followInputLimit}
          @change=${this.onFollow} />
        <span>${t('Editor.InputLimitFollow')}</span>
      </label>
      <wg-setting-text data-field="inputLimit" numeric .label=${t('Editor.InputLimit')} .hint=${t('Editor.InputLimitHint')}
        .value=${String(snapshot.inputLimit)} .min=${0} .max=${999} .step=${1} .resets=${this.resets}
        @field-commit=${(event: CustomEvent<string>) => this.send(event, numberSetting('inputLimit', Number(event.detail)))}>
      </wg-setting-text>
      <wg-setting-text data-field="toggleKey" .label=${t('Editor.ToggleKey')} .hint=${t('Editor.ToggleKeyHint')}
        .value=${snapshot.toggleKey} .resets=${this.resets}
        @field-commit=${(event: CustomEvent<string>) => this.send(event, textSetting('toggleKey', event.detail))}>
      </wg-setting-text>
      <wg-setting-text data-field="delayScale" numeric .label=${t('Speed.Title')} .hint=${t('Speed.Explanation')}
        .value=${String(snapshot.delayScale)} .min=${0.1} .max=${10} .step=${0.1} .resets=${this.resets}
        @field-commit=${(event: CustomEvent<string>) => this.send(event, numberSetting('delayScale', Number(event.detail)))}>
      </wg-setting-text>
    `;
  }

  private readonly onFollow = (event: Event): void => {
    const next = changedValue(event.target as HTMLInputElement);
    if (next !== null) {
      this.fire(flagSetting('followInputLimit', next === 'true'));
    }
  };

  /** A field was left with something new: one command goes to the page, which owns the host. */
  private send(event: CustomEvent<string>, command: GraphSettingCommand): void {
    event.stopPropagation();
    this.fire(command);
  }

  private fire(command: GraphSettingCommand): void {
    this.dispatchEvent(new CustomEvent<GraphSettingCommand>('setting-command', {
      detail: command,
      bubbles: true,
      composed: true,
    }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-inspector-settings': WgInspectorSettings;
  }
}
