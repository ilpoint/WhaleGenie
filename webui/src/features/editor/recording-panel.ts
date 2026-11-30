import { html, nothing, type TemplateResult } from 'lit';
import { icon } from '../../shared/icons.js';
import { t } from '../../shared/strings/strings.js';
import { editor } from './editor-store.js';
import { renderRecordingOptions } from './recording-options.js';

/**
 * The recorder drawer. It sits immediately above the palette's footer, so opening it takes height
 * away from the action list and grows upward from the button that opened it instead of covering the
 * workbench. The old native editor used a separate page for these choices; keeping them here means
 * the person can see and set them at the moment they press Record.
 */
export function renderRecordingPanel(close: () => void): TemplateResult {
  const state = editor.get();
  if (state.snapshot === null) {
    return html``;
  }

  const recording = state.recording;
  return html`
    <section id="record-options" class="record-panel" data-recording=${recording ? 'true' : 'false'}
      aria-label=${t('Editor.RecordActions')}>
      <header class="record-panel-head">
        <h3>${t('Editor.RecordActions')}</h3>
        <button type="button" class="record-close" title=${t('Common.Close')}
          aria-label=${t('Common.Close')} @click=${close}>
          ${icon('close')}
        </button>
      </header>
      ${renderRecordingOptions(recording)}
      ${state.error ? html`<p class="record-error">${state.error}</p>` : nothing}
      <button type="button" class="record-action" data-recording=${recording ? 'true' : 'false'}
        @click=${() => void editor.recording.toggleRecording()}>
        ${recording
          ? html`<span class="record-stop"></span>`
          : html`<span class="record-dot"></span>`}
        <span>${recording ? t('Editor.StopRecording') : t('Editor.Record')}</span>
        ${recording
          ? html`<span class="record-count">${state.captured}</span>`
          : nothing}
      </button>
      <p class="hint">${recording ? t('Editor.RecordActiveHint') : t('Editor.RecordPanelHint')}</p>
    </section>
  `;
}
