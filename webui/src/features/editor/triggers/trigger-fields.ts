import { html, nothing, type TemplateResult } from 'lit';
import type { EditorTrigger } from '../../../shared/bridge/protocol.js';
import { icon } from '../../../shared/icons.js';
import { t } from '../../../shared/strings/strings.js';
import '../../../shared/input/hotkey-keys.js';
import { editor } from '../editor-store.js';
import type { TriggerFieldHost } from './trigger-field-host.js';
import { renderIdleFields } from './trigger-idle.js';

export function renderTriggerFields(host: TriggerFieldHost, trigger: EditorTrigger): TemplateResult {
    const fields: TemplateResult[] = [];
    if (trigger.kind === 'Key') {
      fields.push(html`
        <div class="field">
          <span>${t('Editor.BindKey')}</span>
          <div class="hotkey-row">
            <button type="button"
              class="hotkey-binding ${host.capturingTrigger === trigger.id ? 'capture-target' : ''}"
              data-trigger-capture=${trigger.id} aria-label=${t('Editor.BindKey')}
              @click=${() => host.startTriggerCapture(trigger.id)}
              @keydown=${(event: KeyboardEvent) => {
                if (host.capturingTrigger !== trigger.id) {
                  return;
                }

                if (event.key === 'Escape') {
                  event.preventDefault();
                  host.capturingTrigger = '';
                  return;
                }

                if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) {
                  return;
                }

                event.preventDefault();
                const key = host.keyName(event);
                host.capturingTrigger = '';
                void editor.triggers.setTriggerBinding(trigger.id, key);
              }}>
              ${host.capturingTrigger === trigger.id
                ? html`<span>${t('Settings.HotkeyPress')}</span>`
                : html`<wg-hotkey-keys .display=${trigger.binding}></wg-hotkey-keys>`}
            </button>
            ${host.capturingTrigger === trigger.id
              ? nothing
              : html`<button class="link-button" type="button"
                  @click=${() => host.startTriggerCapture(trigger.id)}>
                  ${t('Settings.HotkeySet')}
                </button>`}
            <button class="link-button" type="button"
              @click=${() => void editor.triggers.setTriggerBinding(trigger.id, '')}>
              ${t('Settings.HotkeyClear')}
            </button>
          </div>
        </div>
      `);
    } else if (trigger.kind === 'Timer') {
      fields.push(html`
        <label class="field">
          <span>${t('Editor.Schedule')}</span>
          <select .value=${trigger.timerMode}
            @change=${(event: Event) => void editor.triggers.setTriggerTimer(trigger.id, 'mode',
              (event.target as HTMLSelectElement).value)}>
            <option value="Interval">${t('Schedule.Interval')}</option>
            <option value="Daily">${t('Schedule.Daily')}</option>
          </select>
        </label>
        ${trigger.timerMode === 'Daily'
          ? html`
            <label class="field">
              <span>${t('Editor.ScheduleTime')}</span>
              <input .value=${trigger.time} placeholder=${t('Editor.ScheduleTimeHint')}
                @change=${(event: Event) => void editor.triggers.setTriggerTimer(trigger.id, 'time',
                  (event.target as HTMLInputElement).value)} />
            </label>
          `
          : html`
            <div class="two">
              <label class="field">
                <span>${t('Editor.Interval')}</span>
                <input type="number" min="1" .value=${trigger.interval}
                  @change=${(event: Event) => void editor.triggers.setTriggerTimer(trigger.id, 'interval',
                    (event.target as HTMLInputElement).value)} />
              </label>
              <label class="field">
                <span>${t('Editor.Schedule')}</span>
                <select .value=${trigger.unit}
                  @change=${(event: Event) => void editor.triggers.setTriggerTimer(trigger.id, 'unit',
                    (event.target as HTMLSelectElement).value)}>
                  <option value="Seconds">${t('Schedule.Unit.Seconds')}</option>
                  <option value="Minutes">${t('Schedule.Unit.Minutes')}</option>
                  <option value="Hours">${t('Schedule.Unit.Hours')}</option>
                </select>
              </label>
            </div>
          `}
      `);
    } else if (trigger.kind === 'File') {
      fields.push(html`
        <label class="field">
          <span>${t('Editor.WatchPath')}</span>
          <input .value=${trigger.filePath} placeholder=${t('Editor.WatchPathHint')}
            @change=${(event: Event) => void editor.triggers.setTriggerFile(trigger.id, 'path',
              (event.target as HTMLInputElement).value)} />
        </label>
        <div class="two">
          <label class="field">
            <span>${t('Editor.WatchChange')}</span>
            <select .value=${trigger.fileChange}
              @change=${(event: Event) => void editor.triggers.setTriggerFile(trigger.id, 'change',
                (event.target as HTMLSelectElement).value)}>
              <option value="Any">${t('FileChange.Any')}</option>
              <option value="Created">${t('FileChange.Created')}</option>
              <option value="Changed">${t('FileChange.Changed')}</option>
              <option value="Deleted">${t('FileChange.Deleted')}</option>
            </select>
          </label>
          <label class="field">
            <span>${t('Editor.WatchFilter')}</span>
            <input .value=${trigger.fileFilter} placeholder=${t('Editor.WatchFilter')}
              @change=${(event: Event) => void editor.triggers.setTriggerFile(trigger.id, 'filter',
                (event.target as HTMLInputElement).value)} />
          </label>
        </div>
        <label class="inline">
          <input type="checkbox" .checked=${trigger.fileSubfolders}
            @change=${(event: Event) => void editor.triggers.setTriggerFile(trigger.id, 'subfolders',
              String((event.target as HTMLInputElement).checked))} />
          <span>${t('Editor.WatchSubfolders')}</span>
        </label>
      `);
    } else if (trigger.kind === 'Process') {
      fields.push(html`
        <label class="field">
          <span>${t('Editor.ProcessName')}</span>
          <input .value=${trigger.processName} placeholder=${t('Editor.ProcessNameHint')}
            @change=${(event: Event) => void editor.triggers.setTriggerProcess(trigger.id, 'name',
              (event.target as HTMLInputElement).value)} />
        </label>
        <label class="field">
          <span>${t('Editor.ProcessWhen')}</span>
          <select .value=${trigger.processChange}
            @change=${(event: Event) => void editor.triggers.setTriggerProcess(trigger.id, 'change',
              (event.target as HTMLSelectElement).value)}>
            <option value="Any">${t('ProcessChange.Any')}</option>
            <option value="Started">${t('ProcessChange.Started')}</option>
            <option value="Stopped">${t('ProcessChange.Stopped')}</option>
          </select>
        </label>
      `);
    } else if (trigger.kind === 'Window' || trigger.kind === 'Interface') {
      const isWindow = trigger.kind === 'Window';
      const how = ruleHow(isWindow ? trigger.windowHow : trigger.interfaceHow);
      // The rule is set with the same window-rule form an action uses: it is the one place that
      // knows the ten comparisons, can take a window off the desktop, and keeps whichever part of
      // the window the comparison names. Four fields typed by hand is how an interface group ends
      // up naming a window that never appears.
      fields.push(html`
        <div class="field">
          <span>${t('WindowRule.Rule')}</span>
          <div class="inline">
            <span class="summary" data-rule-summary=${trigger.id}>${trigger.summary}${
              how ? ' · ' + howLabel(how) : ''}</span>
            <button class="link-button" type="button"
              @click=${() => host.openWindowRule(trigger)}>${t('WindowRule.Choose')}</button>
          </div>
        </div>
        ${isWindow
          ? html`
            <label class="field">
              <span>${t('WindowChange.Any')}</span>
              <select .value=${trigger.windowChange}
                @change=${(event: Event) => void editor.triggers.setTriggerWindow(trigger.id, 'change',
                  (event.target as HTMLSelectElement).value)}>
                <option value="Appeared">${t('WindowChange.Appeared')}</option>
                <option value="Disappeared">${t('WindowChange.Disappeared')}</option>
                <option value="Any">${t('WindowChange.Any')}</option>
              </select>
            </label>
          `
          : nothing}
      `);
    } else if (trigger.kind === 'Hotstring') {
      fields.push(html`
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
      `);
    } else if (trigger.kind === 'Color') {
      const colour = /^#[0-9a-f]{6}$/i.test(trigger.colorHex) ? trigger.colorHex : '#000000';
      fields.push(html`
        <div class="two">
          <label class="field">
            <span>${t('Editor.ColorTolerance')}</span>
            <select .value=${trigger.colorMatch}
              @change=${(event: Event) => void editor.triggers.setTriggerColor(trigger.id, 'match',
                (event.target as HTMLSelectElement).value)}>
              <option value="ColorMatches">${t('ColorMatch.Matches')}</option>
              <option value="ColorNotMatches">${t('ColorMatch.NotMatches')}</option>
            </select>
          </label>
          <div class="field">
            <span>${t('Editor.HexColor')}</span>
            <div class="trigger-colour-row">
              <span class="trigger-colour-preview" data-trigger-color-preview
                style=${'background:' + colour} title=${colour}></span>
              <input class="trigger-colour-input" data-trigger-color-input .value=${trigger.colorHex}
                spellcheck="false" autocomplete="off"
                @change=${(event: Event) => void editor.triggers.setTriggerColor(trigger.id, 'hex',
                  (event.target as HTMLInputElement).value)} />
              <button class="chip trigger-colour-pick" type="button" data-trigger-color-pick
                title=${t('Editor.PickColor')} aria-label=${t('Editor.PickColor')}
                @click=${() => void editor.triggers.pickTriggerColor(trigger.id)}>
                ${icon('pipette')}
              </button>
            </div>
          </div>
        </div>
        <div class="two">
          <label class="field">
            <span>${t('Editor.ColorTolerance')}</span>
            <input type="number" min="0" .value=${trigger.colorTolerance}
              @change=${(event: Event) => void editor.triggers.setTriggerColor(trigger.id, 'tolerance',
                (event.target as HTMLInputElement).value)} />
          </label>
          <div class="inline trigger-switch">
            <fluent-switch aria-label=${t('Editor.UseCursorPosition')}
              ?checked=${trigger.followCursor}
              @change=${(event: Event) => void editor.triggers.setTriggerColor(trigger.id, 'follow',
                String((event.target as HTMLElement & { checked?: unknown }).checked === true))}>
            </fluent-switch>
            <span>${t('Editor.UseCursorPosition')}</span>
          </div>
        </div>
        ${trigger.followCursor
          ? nothing
          : html`
            <div class="two">
              <label class="field">
                <span>${t('Editor.X')}</span>
                <input type="number" .value=${trigger.colorX}
                  @change=${(event: Event) => void editor.triggers.setTriggerColor(trigger.id, 'x',
                    (event.target as HTMLInputElement).value)} />
              </label>
              <label class="field">
                <span>${t('Editor.Y')}</span>
                <input type="number" .value=${trigger.colorY}
                  @change=${(event: Event) => void editor.triggers.setTriggerColor(trigger.id, 'y',
                    (event.target as HTMLInputElement).value)} />
              </label>
            </div>
          `}
      `);
    } else if (trigger.kind === 'Idle') {
      fields.push(renderIdleFields(trigger));
    } else {
      fields.push(html`<p class="hint">${trigger.summary}</p>`);
    }

    if (trigger.kind === 'Key' || trigger.kind === 'Color') {
      fields.push(html`
        <label class="field">
          <span>${t('Editor.Loop')}</span>
          <select .value=${trigger.loop}
            @change=${(event: Event) => void editor.triggers.setTriggerLoop(
              trigger.id, (event.target as HTMLSelectElement).value)}>
            <option value="Press">${t('Loop.Press')}</option>
            <option value="Hold">${t('Loop.Hold')}</option>
            <option value="Toggle">${t('Loop.Toggle')}</option>
            <option value="Release">${t('Loop.Release')}</option>
          </select>
        </label>
      `);
    }

    if (['Key', 'Color', 'Timer', 'File', 'Process', 'Window', 'Idle'].includes(trigger.kind)) {
      fields.push(html`
        <label class="inline">
          <input type="checkbox" .checked=${trigger.once}
            @change=${(event: Event) => void editor.triggers.setTriggerOnce(
              trigger.id, (event.target as HTMLInputElement).checked)} />
          <span>${t('Editor.TriggerOnce')}</span>
        </label>
      `);
    }

    if (trigger.kind === 'Hotstring') {
      fields.push(html`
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
            : nothing}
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
      `);
    }

    if (trigger.kind === 'Interface') {
      fields.push(html`
        <div class="field">
          <span>${t('Editor.InterfaceHotkey')}</span>
          <div class="hotkey-row">
            <button class="hotkey-binding" type="button"
              aria-label=${t('Editor.InterfaceHotkey')}
              @click=${() => host.beginInterfaceCapture(trigger)}>
              <wg-hotkey-keys .display=${trigger.interfaceHotkey}></wg-hotkey-keys>
            </button>
            <button class="keycap" type="button" @click=${() => host.beginInterfaceCapture(trigger)}>
              ${t('Settings.HotkeySet')}</button>
            <button class="keycap" type="button"
              @click=${() => void editor.triggers.clearTriggerInterfaceHotkey(trigger.id)}>
              ${t('Settings.HotkeyClear')}</button>
          </div>
          <span class="hint">${t('Editor.InterfaceHotkeySupport')}</span>
          ${trigger.interfaceHotkeyProblem
            ? html`<span class="problem">${trigger.interfaceHotkeyProblem}</span>`
            : nothing}
          ${trigger.interfaceGroupMembers.length > 0
            ? html`<ul class="member-list">${trigger.interfaceGroupMembers.map((member) =>
              html`<li>${member}</li>`)}</ul>`
            : nothing}
        </div>
      `);
    }

    return html`<div class="trigger-fields">${fields}</div>`;
  }

/**
 * The short name of a comparison. Written out one by one rather than glued together from the value:
 * the page's word list is collected from the names it mentions, so a name built at run time would
 * not be in it and would show as the key itself.
 */
function howLabel(how: string): string {
  switch (how) {
    case 'titleContains': return t('WindowRule.Short.titleContains');
    case 'titleStartsWith': return t('WindowRule.Short.titleStartsWith');
    case 'titleEndsWith': return t('WindowRule.Short.titleEndsWith');
    case 'titleEquals': return t('WindowRule.Short.titleEquals');
    case 'titleRegex': return t('WindowRule.Short.titleRegex');
    case 'process': return t('WindowRule.Short.process');
    case 'processEquals': return t('WindowRule.Short.processEquals');
    case 'class': return t('WindowRule.Short.class');
    case 'classEquals': return t('WindowRule.Short.classEquals');
    case 'handle': return t('WindowRule.Short.handle');
    default: return how;
  }
}

/**
 * The stored comparison as the ten values are written. Rows written by the older form carry the
 * capitalised spelling, which the C# side reads as the oldest fallback — the title holding the
 * text — so a rule that said "process" compared a title instead.
 */
export function ruleHow(value: string): string {
  const written = value.trim();
  return written.length === 0 ? '' : written.charAt(0).toLowerCase() + written.slice(1);
}
