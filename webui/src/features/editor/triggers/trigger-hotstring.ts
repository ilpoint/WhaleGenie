import { html, type TemplateResult } from 'lit';
import type { EditorTrigger } from '../../../shared/bridge/protocol.js';
import { t } from '../../../shared/strings/strings.js';
import { editor } from '../editor-store.js';
import type { TriggerFieldHost } from './trigger-field-host.js';

/** The hotstring fields: the typed word, its ending keys and the four matching switches. */
export function renderHotstringFields(host: TriggerFieldHost,
  trigger: EditorTrigger): TemplateResult {
  return html`
    <label class="field">
      <span>${t('Editor.Hotstring')}</span>
      <div class="inline">
        <input .value=${trigger.hotstringText} placeholder=${t('Editor.HotstringHint')}
          maxlength=${trigger.hotstringMaximumLength}
          @change=${(event: Event) => void editor.triggers.setTriggerHotstring(trigger.id,
            (event.target as HTMLInputElement).value)} />
        <button class="keycap" type="button" @click=${() => void host.openCharacterPad(trigger)}>
          ${t('HotstringKeyboard.Choose')}</button>
      </div>
      <span class="hint">${trigger.hotstringText.length}/${trigger.hotstringMaximumLength}</span>
    </label>
    <label class="field">
      <span>${t('Editor.HotstringEndChars')}</span>
      <div class="end-grid">
        ${trigger.hotstringEndKeys.map((key) => html`
          <button class="keycap ${key.checked ? 'on' : ''} ${key.isCustom ? 'custom' : ''}"
            type="button" aria-pressed=${key.checked ? 'true' : 'false'}
            @click=${() => void editor.triggers.setTriggerHotstringEndKey(trigger.id, key.value, !key.checked)}>
            ${key.label}
          </button>
        `)}
      </div>
      <div class="key-row">
        <button class="keycap" type="button" @click=${() => host.beginEndCapture(trigger)}>
          ${t('Editor.HotstringEndCapture')}
        </button>
        <button class="keycap" type="button"
          @click=${() => void editor.triggers.resetTriggerHotstringEndKeys(trigger.id)}>
          ${t('Editor.HotstringEndCharsReset')}
        </button>
      </div>
      ${trigger.hotstringEndCaptureProblem
        ? html`<span class="problem">${trigger.hotstringEndCaptureProblem}</span>`
        : html``}
      <span class="hint">${t('Editor.HotstringEndCharsHint')}</span>
    </label>
    <div class="two">
      <label class="inline">
        <input type="checkbox" .checked=${trigger.hotstringCaseSensitive}
          @change=${(event: Event) => void editor.triggers.setTriggerHotstringOption(trigger.id,
            'caseSensitive', String((event.target as HTMLInputElement).checked))} />
        <span>${t('Editor.HotstringCase')}</span>
      </label>
      <label class="inline">
        <input type="checkbox" .checked=${trigger.hotstringInsideWord}
          @change=${(event: Event) => void editor.triggers.setTriggerHotstringOption(trigger.id,
            'insideWord', String((event.target as HTMLInputElement).checked))} />
        <span>${t('Editor.HotstringInsideWord')}</span>
      </label>
    </div>
    <div class="two">
      <label class="inline">
        <input type="checkbox" .checked=${trigger.hotstringRequireEnd}
          @change=${(event: Event) => void editor.triggers.setTriggerHotstringOption(trigger.id,
            'requireEnd', String((event.target as HTMLInputElement).checked))} />
        <span>${t('Editor.HotstringRequireEnd')}</span>
      </label>
      <label class="inline">
        <input type="checkbox" .checked=${trigger.hotstringEraseTyped}
          @change=${(event: Event) => void editor.triggers.setTriggerHotstringOption(trigger.id,
            'eraseTyped', String((event.target as HTMLInputElement).checked))} />
        <span>${t('Editor.HotstringErase')}</span>
      </label>
    </div>
    <label class="inline">
      <input type="checkbox" .checked=${trigger.hotstringKeepEnd}
        @change=${(event: Event) => void editor.triggers.setTriggerHotstringOption(trigger.id,
          'keepEnd', String((event.target as HTMLInputElement).checked))} />
      <span>${t('Editor.HotstringKeepEnd')}</span>
    </label>
  `;
}