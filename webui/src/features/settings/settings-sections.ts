import { html, nothing, type TemplateResult } from 'lit';
import type { CaptureKind, EditableSetting } from './settings-model.js';
import type { SettingsState, ThemeState } from '../../shared/bridge/protocol.js';
import { t } from '../../shared/strings/strings.js';
import '../../shared/input/hotkey-keys.js';
import type { SettingsCaptureController } from './settings-capture-controller.js';
import { projectLinks } from '../../shared/project-links.js';
import { renderMenu, type MenuActions } from './settings-menu.js';
import { renderTheme, type ThemeActions } from './settings-theme.js';
import { controlRow, infoHint, rowLabel, switchRow } from './settings-rows.js';
import {
  renderWheelActions,
  renderWheelSettings,
  type WheelActions,
} from './settings-wheel.js';
import type { WheelSlotDraft } from './settings-wheel-draft.js';

export interface SettingsSectionsHost {
  settings: SettingsState | null;
  theme: ThemeState;
  capture: SettingsCaptureController;
  selectedSlot: { ring: string; index: number } | null;
  slotDraft: WheelSlotDraft | null;
  changeSetting(field: EditableSetting, event: Event): Promise<void>;
  downloadOcrModel(model: 'small' | 'medium'): Promise<void>;
  openFolder(folder: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  beginCapture(kind: CaptureKind): Promise<void>;
  setSettingValue(field: EditableSetting, value: string): Promise<void>;
  restartElevated(): Promise<void>;
  themeActions(): ThemeActions;
  menuActions(): MenuActions;
  wheelActions(): WheelActions;
}

/** Every settings card below the window bar. Kept out of the page so the layout file stays small. */
export function renderSettingsCards(host: SettingsSectionsHost): TemplateResult | typeof nothing {
  const settings = host.settings;
  if (!settings) {
    return nothing;
  }

  return html`
      <div class="cards">
        <section class="card" data-settings-section="general">
          <div class="card-head">
            <h2>${t('Settings.GeneralCard')}</h2>
            <span class="note">${t('Settings.GeneralCardNote')}</span>
          </div>
          ${controlRow('Settings.Language', html`
            <select @change=${(event: Event) => void host.changeSetting('language', event)}>
              <option value="zh-Hans" ?selected=${settings.language === 'zh-Hans'}>
                ${t('Settings.Language.Chinese')}
              </option>
              <option value="en" ?selected=${settings.language === 'en'}>
                ${t('Settings.Language.English')}
              </option>
            </select>
          `, { hint: 'Settings.LanguageHint' })}
          ${toggle(host, 'loadLastProjectAtStart', 'Settings.LoadLastProject', {
            hint: 'Settings.LoadLastProjectHint',
          })}
          ${toggle(host, 'autoSaveProject', 'Settings.AutoSaveProject', {
            hint: 'Settings.AutoSaveProjectNote',
          })}
          ${toggle(host, 'systemAtStart', 'Settings.SystemAtStart', {
            hint: 'Settings.SystemAtStartHint',
            info: 'Settings.SystemAtStartInfo',
          })}
          ${toggle(host, 'enabledFirst', 'Settings.EnabledFirst', {
            hint: 'Settings.EnabledFirstHint',
          })}
        </section>
        <section class="card" data-settings-section="general">
          <div class="card-head">
            <h2>${t('Settings.PublicMacros')}</h2>
            <span class="note">${t('Settings.PublicMacrosNote')}</span>
          </div>
          ${controlRow('Settings.PublicMacroEditorSources', html`
            <select @change=${(event: Event) => void host.changeSetting(
              'publicMacroEditorSources', event)}>
              <option value="both" ?selected=${settings.publicMacroEditorSources === 'both'}>
                ${t('Settings.PublicMacroSources.Both')}
              </option>
              <option value="project" ?selected=${settings.publicMacroEditorSources === 'project'}>
                ${t('Settings.PublicMacroSources.Project')}
              </option>
              <option value="local" ?selected=${settings.publicMacroEditorSources === 'local'}>
                ${t('Settings.PublicMacroSources.Local')}
              </option>
            </select>
          `)}
          ${toggle(host, 'exportEmbeddedLibrary', 'Settings.ExportEmbeddedLibrary')}
          ${toggle(host, 'importLibraryToProject', 'Settings.ImportLibraryToProject')}
        </section>
        ${renderTheme(host.theme, host.themeActions())}
        <section class="card" data-settings-section="input">
          <div class="card-head">
            <h2>${t('Settings.Hotkeys')}</h2>
            <span class="note">${t('Settings.HotkeysNote')}</span>
          </div>
          ${hotkey(host, 'systemHotkey', 'Settings.SystemHotkey')}
          ${hotkey(host, 'recordStopKey', 'Settings.RecordStopKey')}
        </section>
        <section class="card" data-settings-section="input">
          <div class="card-head">
            <h2>${t('Settings.Sounds')}</h2>
            <span class="note">${t('Settings.SoundsNote')}</span>
          </div>
          ${toggle(host, 'soundSystem', 'Settings.SoundSystem')}
          ${toggle(host, 'soundMacro', 'Settings.SoundMacro')}
        </section>
        <section class="card" data-settings-section="input">
          <div class="card-head">
            <h2>${t('Settings.Reading')}</h2>
            <span class="note">${t('Settings.ReadingNote')}</span>
          </div>
          ${toggle(host, 'preloadOcr', 'Settings.PreloadOcr', { hint: 'Settings.PreloadOcrHint' })}
          ${controlRow('Settings.OcrModel', html`
            <select @change=${(event: Event) => void host.changeSetting('ocrModel', event)}>
              <option value="tiny" ?selected=${settings.ocrModel === 'tiny'}>
                ${t('Settings.OcrModel.Tiny')}
              </option>
              <option value="small" ?selected=${settings.ocrModel === 'small'}>
                ${t('Settings.OcrModel.Small')}
              </option>
              <option value="medium" ?selected=${settings.ocrModel === 'medium'}>
                ${t('Settings.OcrModel.Medium')}
              </option>
            </select>
          `, { hint: 'Settings.OcrModelHint' })}
          <p class="hint">${t('Settings.OcrModelDownloadHint')}</p>
          ${ocrModelStatus(host, 'small', t('Settings.OcrModel.Small'), settings.ocrSmallReady)}
          ${ocrModelStatus(host, 'medium', t('Settings.OcrModel.Medium'), settings.ocrMediumReady)}
        </section>
        <section class="card" data-settings-section="input">
          <div class="card-head">
            <h2>${t('Settings.FramesCard')}</h2>
            <span class="note">${t('Settings.FramesCardNote')}</span>
          </div>
          ${toggle(host, 'frameRateFollow', 'Settings.FrameRateFollow')}
          ${controlRow('Settings.FrameRate', html`
            <span class="inline-unit">
              <input type="number" min="1" max=${settings.frameRateMax}
                ?disabled=${settings.frameRateFollow}
                .value=${String(settings.frameRate)}
                @change=${(event: Event) => void host.changeSetting('frameRate', event)} />
              <em>${t('Settings.FrameRateUnit')}</em>
            </span>
          `, { hint: 'Settings.FrameRateHint', info: 'Settings.FrameRateInfo' })}
          <p class="status">${settings.frameRateNote}</p>
          ${toggle(host, 'frameCache', 'Settings.FrameCache', {
            hint: 'Settings.FrameCacheHint',
            info: 'Settings.FrameCacheInfo',
          })}
          ${controlRow('Settings.FrameCacheAge', html`
            <span class="inline-unit">
              <input type="number" min="0" max=${settings.limits.frameCacheAgeMax}
                ?disabled=${!settings.frameCache}
                .value=${String(settings.frameCacheAge)}
                @change=${(event: Event) => void host.changeSetting('frameCacheAge', event)} />
              <em>${t('Settings.FrameCacheAgeUnit')}</em>
            </span>
          `, { hint: 'Settings.FrameCacheAgeHint' })}
        </section>
        <section class="card" data-settings-section="input">
          <div class="card-head">
            <h2>${t('Settings.InputCard')}</h2>
            <span class="note">${t('Settings.InputCardNote')}</span>
          </div>
          ${toggle(host, 'ignoreOwnInput', 'Settings.IgnoreOwnInput', {
            hint: 'Settings.IgnoreOwnInputHint',
            info: 'Settings.IgnoreOwnInputInfo',
          })}
          ${controlRow('Settings.InputLimit', html`
            <span class="inline-unit">
              <input type="number" min=${settings.limits.inputRateMin}
                max=${settings.limits.inputRateMax}
                .value=${String(settings.inputRate)}
                @change=${(event: Event) => void host.changeSetting('inputRate', event)} />
              <em>${t('Settings.InputLimitUnit')}</em>
            </span>
          `, { hint: 'Settings.InputLimitHint', info: 'Common.InputLimitInfo' })}
          ${controlRow('Settings.LogCount', html`
            <span class="inline-unit">
              <input type="number" min=${settings.limits.logCountMin}
                max=${settings.limits.logCountMax}
                .value=${String(settings.logCount)}
                @change=${(event: Event) => void host.changeSetting('logCount', event)} />
              <em>${t('Settings.LogCountUnit')}</em>
            </span>
          `, { hint: 'Settings.LogCountHint', info: 'Settings.LogCountInfo' })}
        </section>
        <section class="card" data-settings-section="input">
          <div class="card-head">
            <h2>${t('Settings.Driver')}</h2>
            <span class="note">${t('Settings.DriverNote')}</span>
          </div>
          <p class="hint">${t('Settings.DriverHint')}</p>
          <div class="status-row">
            <span class="status">${settings.driverStatus}</span>
            ${infoHint('Settings.DriverInfo')}
          </div>
          <div class="actions">
            <fluent-button appearance="subtle" @click=${() => void host.openExternal(projectLinks.driverDownload)}>
              ${t('Settings.DriverDownload')}
            </fluent-button>
          </div>
          ${toggle(host, 'attachDriverAtStart', 'Settings.DriverAttachAtStart', {
            hint: 'Settings.DriverAttachAtStartHint',
            info: 'Settings.DriverAttachAtStartInfo',
          })}
          ${toggle(host, 'runAsAdmin', 'Settings.RunAsAdmin', {
            hint: 'Settings.RunAsAdminHint',
            info: 'Settings.RunAsAdminInfo',
          })}
          <p class="status">${settings.adminStatus}</p>
          ${settings.canRestartElevated ? html`
            <p class="status">${settings.restartNote}</p>
            <div class="actions">
              <fluent-button appearance="subtle" @click=${() => void host.restartElevated()}>
                ${t('Settings.AdminRestart')}
              </fluent-button>
            </div>
          ` : nothing}
        </section>
        <section class="card" data-settings-section="input">
          <div class="card-head">
            <h2>${t('Settings.CaptureCard')}</h2>
          </div>
          ${controlRow('Settings.CaptureWindow', html`
            <select @change=${(event: Event) => void host.changeSetting('windowWay', event)}>
              ${settings.windowWays.map((way) => html`
                <option value=${way.value} ?selected=${way.value === settings.windowWay}>
                  ${way.label}
                </option>
              `)}
            </select>
          `, { hint: 'Settings.CaptureWindowHint', info: 'Settings.CaptureWindowInfo' })}
          ${controlRow('Settings.CaptureScreen', html`
            <select @change=${(event: Event) => void host.changeSetting('screenWay', event)}>
              ${settings.screenWays.map((way) => html`
                <option value=${way.value} ?selected=${way.value === settings.screenWay}>
                  ${way.label}
                </option>
              `)}
            </select>
          `, { hint: 'Settings.CaptureScreenHint', info: 'Settings.CaptureScreenInfo' })}
        </section>
        ${renderMenu(settings.menu, host.capture.active === 'menu', host.menuActions())}

        ${renderWheelSettings(settings.wheel, host.capture.active === 'wheelRepeat',
          host.wheelActions())}
        ${renderWheelActions(settings.wheel, host.selectedSlot, host.slotDraft,
          host.wheelActions())}
        <section class="card" data-settings-section="storage">
          <div class="card-head">
            <h2>${t('Settings.Storage')}</h2>
            <span class="note">${t('Settings.StorageNote')}</span>
          </div>
          <p class="hint">${t('Settings.StorageHint')}</p>
          ${settings.storage.map((row) => html`
            <div class="storage-row">
              <div>
                <strong>${row.name}</strong>
                <div>${row.what}</div>
                <div class="where">${row.where}</div>
              </div>
              <fluent-button appearance="subtle" @click=${() => void host.openFolder(row.folder)}>
                ${t('Settings.OpenFolder')}
              </fluent-button>
            </div>
          `)}
        </section>
      </div>
  `;
}

function ocrModelStatus(
  host: SettingsSectionsHost,
  model: 'small' | 'medium',
  label: string,
  ready: boolean,
): TemplateResult {
  return html`
    <div class="status-row">
      <span class="status">
        ${label}: ${ready ? t('Settings.OcrModelReady') : t('Settings.OcrModelNotDownloaded')}
      </span>
      ${ready ? nothing : html`
        <fluent-button appearance="subtle" @click=${() => void host.downloadOcrModel(model)}>
          ${t('Settings.OcrModelDownload')}
        </fluent-button>
      `}
    </div>
  `;
}

function toggle(
  host: SettingsSectionsHost,
  field: EditableSetting,
  label: string,
  extras: { hint?: string; info?: string } = {},
): TemplateResult {
  return switchRow(label, Boolean(host.settings![field]),
    (value) => void host.setSettingValue(field, String(value)), extras);
}

function hotkey(
  host: SettingsSectionsHost,
  field: 'systemHotkey' | 'recordStopKey',
  label: string,
): TemplateResult {
  const value = host.settings![field];
  const problem = field === 'systemHotkey'
    ? host.settings!.systemHotkeyProblem
    : host.settings!.recordStopProblem;
  const capturing = host.capture.active === field;
  const hintKey = field === 'systemHotkey' ? 'Settings.HotkeyHint' : 'Settings.RecordStopHint';
  const infoKey = field === 'systemHotkey' ? 'Settings.SystemHotkeyInfo' : 'Settings.RecordStopInfo';
  return html`
    <div class="hotkey">
      ${rowLabel(label, { hint: hintKey, info: infoKey })}
      <div class="hotkey-row">
        <button type="button" class="binding hotkey-binding ${capturing ? 'capture-target' : ''}"
          data-hotkey=${field} aria-label=${t(label)}
          @click=${() => void host.beginCapture(field)}
          @keydown=${(event: KeyboardEvent) => host.capture.key(field, event)}>
          ${capturing
            ? html`<span>${t('Settings.HotkeyPress')}</span>`
            : html`<wg-hotkey-keys .display=${value}></wg-hotkey-keys>`}
        </button>
        ${capturing
          ? nothing
          : html`<fluent-button appearance="subtle" @click=${() => void host.beginCapture(field)}>
              ${t('Settings.HotkeySet')}
            </fluent-button>`}
        <fluent-button appearance="subtle" @click=${() => void host.setSettingValue(field, '')}>
          ${t('Settings.HotkeyClear')}
        </fluent-button>
      </div>
      ${problem ? html`<p class="error">${problem}</p>` : nothing}
    </div>
  `;
}
