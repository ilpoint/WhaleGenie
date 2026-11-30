import { html, type TemplateResult } from 'lit';
import { t } from '../../shared/strings/strings.js';
import { editor } from './editor-store.js';

/**
 * The recording options that used to live in the native recorder: which mouse position is kept,
 * which input families are captured, and the delay floor. One renderer keeps every field wired to
 * the same snapshot shape the recorder panel and the bridge command use.
 */
export function renderRecordingOptions(disabled = false): TemplateResult {
  const snapshot = editor.get().snapshot;
  if (!snapshot) {
    return html``;
  }

  const recording = snapshot.recording;
  const setOption = (field: string, value: string) => {
    void editor.session.setRecordOption(field, value);
  };

  return html`
    <label class="field">
      <span>${t('Editor.PositionCapture')}</span>
      <select data-record-option="positionCapture" .value=${String(recording.positionIndex)}
        ?disabled=${disabled}
        @change=${(event: Event) => setOption('positionCapture',
          (event.target as HTMLSelectElement).value)}>
        ${recording.positionOptions.map((option, index) => html`
          <option value=${String(index)}>${option}</option>`)}
      </select>
    </label>
    <div class="two record-option-grid">
      ${recordToggle('mouseMovement', t('Editor.MouseMovement'), recording.mouseMovement, disabled)}
      ${recordToggle('mouseButtons', t('Editor.MouseButtons'), recording.mouseButtons, disabled)}
      ${recordToggle('keyboardKeys', t('Editor.KeyboardKeys'), recording.keyboardKeys, disabled)}
      ${recordToggle('delays', t('Editor.Delays'), recording.delays, disabled)}
      ${recordToggle('gamepadButtons', t('Editor.GamepadButtons'), recording.gamepadButtons, disabled)}
    </div>
    <label class="field">
      <span>${t('Editor.IgnoreDelays')}</span>
      <input data-record-option="ignoreDelaysBelowMs" type="number" min="0" max="60000"
        .value=${String(recording.ignoreDelaysBelowMs)} ?disabled=${disabled}
        @change=${(event: Event) => setOption('ignoreDelaysBelowMs',
          (event.target as HTMLInputElement).value)} />
    </label>
  `;
}

function recordToggle(field: string, label: string, checked: boolean,
  disabled: boolean): TemplateResult {
  return html`
    <label class="inline record-toggle" title=${label}>
      <input data-record-option=${field} type="checkbox" .checked=${checked}
        ?disabled=${disabled}
        @change=${(event: Event) => void editor.session.setRecordOption(field,
          String((event.target as HTMLInputElement).checked))} />
      <span>${label}</span>
    </label>
  `;
}
