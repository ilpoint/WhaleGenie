import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type {
  GraphTriggerCommand,
  GraphTriggerSnapshot,
  WindowRuleState,
} from '../../shared/bridge/generated/types.js';
import { keyboardChord } from '../../shared/input/capture.js';
import { icon } from '../../shared/icons.js';
import { t } from '../../shared/strings/strings.js';
import '../../shared/input/hotkey-keys.js';
import '../../shared/window-rule/window-rule-dialog.js';

/** A choice list as [stored value, vocabulary key] pairs, so the labels are read when a row draws. */
type Choice = ReadonlyArray<readonly [string, string]>;
/** What the window keydown listener is waiting for; none means nothing is being captured. */
type CaptureMode = '' | 'binding' | 'end' | 'hotkey';

const TIMER_MODES: Choice = [['Interval', 'Schedule.Interval'], ['Daily', 'Schedule.Daily']];
const TIMER_UNITS: Choice = [['Seconds', 'Schedule.Unit.Seconds'], ['Minutes', 'Schedule.Unit.Minutes'], ['Hours', 'Schedule.Unit.Hours']];
const FILE_CHANGES: Choice = [['Any', 'FileChange.Any'], ['Created', 'FileChange.Created'], ['Changed', 'FileChange.Changed'], ['Deleted', 'FileChange.Deleted']];
const PROCESS_CHANGES: Choice = [['Any', 'ProcessChange.Any'], ['Started', 'ProcessChange.Started'], ['Stopped', 'ProcessChange.Stopped']];
const WINDOW_CHANGES: Choice = [['Appeared', 'WindowChange.Appeared'], ['Disappeared', 'WindowChange.Disappeared'], ['Any', 'WindowChange.Any']];
const COLOR_MATCHES: Choice = [['ColorMatches', 'ColorMatch.Matches'], ['ColorNotMatches', 'ColorMatch.NotMatches']];
const LOOPS: Choice = [['Press', 'Loop.Press'], ['Hold', 'Loop.Hold'], ['Toggle', 'Loop.Toggle'], ['Release', 'Loop.Release']];
const ONCE_KINDS = ['Key', 'Color', 'Timer', 'File', 'Process', 'Window', 'Idle'];
const MODIFIERS = ['Control', 'Shift', 'Alt', 'Meta'];

/**
 * The stored comparison as the values are written. Rows written by the older form carry the
 * capitalised spelling, which the C# side reads as the oldest fallback — the title holding the
 * text — so a rule that said "process" compared a title instead.
 */
function ruleHow(value: string): string {
  const written = value.trim();
  return written.length === 0 ? '' : written.charAt(0).toLowerCase() + written.slice(1);
}

/** The short name of a stored window comparison; one this build does not know shows as stored. */
function howLabel(how: string): string {
  const key = 'WindowRule.Short.' + how;
  const label = t(key);
  return label === key ? how : label;
}

/**
 * The fields of one trigger entry: the title row, the conditions the kind has, and the switches
 * every kind shares. Each edit leaves as a command the moment it is made; the document and the
 * undo stack stay outside, and the parent hands a fresh snapshot back.
 */
@customElement('wg-trigger-details')
export class TriggerDetails extends LitElement {
  @property({ attribute: false }) trigger: GraphTriggerSnapshot | null = null;

  @property({ attribute: false }) command: (command: GraphTriggerCommand) => void = () => undefined;

  @state()
  private capturing: CaptureMode = '';

  @state()
  private ruleOpen = false;

  static styles = css`
    :host { display: block; color: var(--colorNeutralForeground1); background: var(--colorNeutralBackground1); font: var(--fontFamilyBase, 13px system-ui); }
    .title { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--colorNeutralStroke2); }
    .title .kind { font-weight: 600; white-space: nowrap; }
    .title .summary { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--colorNeutralForeground2); }
    .fields { display: grid; gap: 2px; padding-bottom: 8px; }
    .field { display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: center; padding: 6px 12px; }
    .field > span:first-child { color: var(--colorNeutralForeground2); font-size: 12px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .inline { display: flex; align-items: center; gap: 6px; padding: 6px 12px; }
    .hotkey-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
    input:not([type='checkbox']), select { min-width: 0; color: var(--colorNeutralForeground1); background: var(--colorNeutralBackground3); border: 1px solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusMedium, 4px); padding: 4px 8px; font: inherit; }
    button { display: inline-flex; align-items: center; color: var(--colorNeutralForeground1); background: var(--colorNeutralBackground3); border: 1px solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusMedium, 4px); padding: 4px 10px; font: inherit; cursor: pointer; }
    button.link-button { border-color: transparent; background: none; color: var(--colorBrandForeground1); padding: 0 4px; }
    button.hotkey-binding { min-height: 32px; }
    button.capture-target { border-color: var(--colorBrandStroke1); }
    .key-row, .end-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .keycap.on { background: var(--colorBrandBackground2); border-color: var(--colorBrandStroke1); }
    .keycap.custom { border-style: dashed; }
    .colour-row { display: flex; align-items: center; gap: 6px; }
    .colour-preview { flex: none; width: 20px; height: 20px; border: 1px solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusMedium, 4px); }
    .colour-input { flex: 1; font-family: var(--fontFamilyMonospace); }
    .hint { margin: 0; color: var(--colorNeutralForeground3); font-size: 12px; }
    .problem { color: var(--colorPaletteRedForeground2); font-size: 12px; }
    .member-list { margin: 0; padding-left: 18px; color: var(--colorNeutralForeground2); }
  `;

  render() {
    const trigger = this.trigger;
    if (!trigger) {
      return nothing;
    }

    return html`
      ${this.renderTitle(trigger)}
      <div class="fields">
        ${this.renderKind(trigger)}
        ${trigger.hasLoop ? this.renderLoop(trigger) : nothing}
        ${ONCE_KINDS.includes(trigger.kind) ? this.renderOnce(trigger) : nothing}
        ${trigger.kind === 'Interface' ? this.renderInterfaceHotkey(trigger) : nothing}
      </div>
      ${this.ruleOpen ? this.renderRule(trigger) : nothing}
    `;
  }

  /** The entry's kind, what it says about itself, and the three switches every entry has. */
  private renderTitle(trigger: GraphTriggerSnapshot) {
    return html`<div class="title">
      <input type="checkbox" data-action="enabled" .checked=${trigger.enabled}
        ?disabled=${trigger.kind === 'Wheel'} title=${t('Editor.TriggerEnabled')}
        aria-label=${t('Editor.TriggerEnabled')}
        @change=${(event: Event) => this.command({ kind: 'enabled', triggerId: trigger.id,
          enabled: (event.target as HTMLInputElement).checked })} />
      <span class="kind" data-field="kind">${trigger.kindLabel}</span>
      <span class="summary" data-field="summary">${trigger.kind === 'Key' && trigger.binding.length > 0
        ? html`<wg-hotkey-keys .display=${trigger.binding} size="compact"></wg-hotkey-keys>` : trigger.summary}</span>
      <button type="button" data-action="remove" title=${t('Editor.RemoveTrigger')}
        aria-label=${t('Editor.RemoveTrigger')} @click=${() => this.removeEntry(trigger)}>${icon('delete')}</button>
      <button type="button" data-action="close" title=${t('Common.Close')}
        aria-label=${t('Common.Close')} @click=${() => this.close()}>${icon('close')}</button>
    </div>`;
  }

  private renderKind(trigger: GraphTriggerSnapshot) {
    switch (trigger.kind) {
      case 'Key': return this.renderKey(trigger);
      case 'Timer': return this.renderTimer(trigger);
      case 'File': return this.renderFile(trigger);
      case 'Process': return this.renderProcess(trigger);
      case 'Window': return this.renderWindow(trigger, true);
      case 'Interface': return this.renderWindow(trigger, false);
      case 'Hotstring': return this.renderHotstring(trigger);
      case 'Color': return this.renderColor(trigger);
      case 'Idle': return this.renderIdle(trigger);
      default: return html`<p class="hint" data-field="hint">${trigger.summary}</p>`;
    }
  }

  private renderKey(trigger: GraphTriggerSnapshot) {
    const capturing = this.capturing === 'binding';
    return html`<div class="field">
      <span>${t('Editor.BindKey')}</span>
      <div class="hotkey-row">
        <button type="button" class=${'keycap hotkey-binding' + (capturing ? ' capture-target' : '')}
          data-action="capture" aria-label=${t('Editor.BindKey')} @click=${() => this.begin('binding')}>
          ${capturing ? html`<span>${t('Settings.HotkeyPress')}</span>`
            : html`<wg-hotkey-keys .display=${trigger.binding}></wg-hotkey-keys>`}
        </button>
        ${capturing ? nothing : html`<button class="link-button" type="button" data-action="set"
          @click=${() => this.begin('binding')}>${t('Settings.HotkeySet')}</button>`}
        <button class="link-button" type="button" data-action="clear"
          @click=${() => this.command({ kind: 'binding', triggerId: trigger.id, binding: '' })}
          >${t('Settings.HotkeyClear')}</button>
      </div>
    </div>`;
  }

  private renderTimer(trigger: GraphTriggerSnapshot) {
    const write = (field: string) => (value: string) => this.fieldCommand('timer', field, value);
    return html`
      ${this.field('Editor.Schedule', this.choose(trigger.timerMode, 'timerMode', TIMER_MODES, write('mode')))}
      ${trigger.timerMode === 'Daily'
        ? this.field('Editor.ScheduleTime', this.input(trigger.time, 'time', write('time'), { placeholder: 'Editor.ScheduleTimeHint' }))
        : html`<div class="two">
            ${this.field('Editor.Interval', this.input(trigger.interval, 'interval', write('interval'), { type: 'number', min: '1' }))}
            ${this.field('Editor.Schedule', this.choose(trigger.unit, 'unit', TIMER_UNITS, write('unit')))}
          </div>`}
    `;
  }

  private renderFile(trigger: GraphTriggerSnapshot) {
    const write = (field: string) => (value: string) => this.fieldCommand('file', field, value);
    return html`
      ${this.field('Editor.WatchPath', this.input(trigger.filePath, 'filePath', write('path'), { placeholder: 'Editor.WatchPathHint' }))}
      <div class="two">
        ${this.field('Editor.WatchChange', this.choose(trigger.fileChange, 'fileChange', FILE_CHANGES, write('change')))}
        ${this.field('Editor.WatchFilter', this.input(trigger.fileFilter, 'fileFilter', write('filter'), { placeholder: 'Editor.WatchFilter' }))}
      </div>
      ${this.check(trigger.fileSubfolders, 'fileSubfolders', 'Editor.WatchSubfolders', (checked) => write('subfolders')(String(checked)))}
    `;
  }

  private renderProcess(trigger: GraphTriggerSnapshot) {
    const write = (field: string) => (value: string) => this.fieldCommand('process', field, value);
    return html`
      ${this.field('Editor.ProcessName', this.input(trigger.processName, 'processName', write('name'), { placeholder: 'Editor.ProcessNameHint' }))}
      ${this.field('Editor.ProcessWhen', this.choose(trigger.processChange, 'processChange', PROCESS_CHANGES, write('change')))}
    `;
  }

  /**
   * A window entry and an interface entry set their rule the same way: the shared form knows the
   * ten comparisons and can take a window off the desktop, where four boxes typed by hand end up
   * naming a window that never appears.
   */
  private renderWindow(trigger: GraphTriggerSnapshot, isWindow: boolean) {
    const how = ruleHow(isWindow ? trigger.windowHow : trigger.interfaceHow);
    return html`
      <div class="field">
        <span>${t('WindowRule.Rule')}</span>
        <div class="inline">
          <span class="summary" data-field="rule-summary">${trigger.summary}${how ? ' · ' + howLabel(how) : ''}</span>
          <button class="link-button" type="button" data-action="rule"
            @click=${() => { this.ruleOpen = true; }}>${t('WindowRule.Choose')}</button>
        </div>
      </div>
      ${isWindow
        ? this.field('WindowChange.Any', this.choose(trigger.windowChange, 'windowChange', WINDOW_CHANGES,
          (value) => this.fieldCommand('window', 'change', value)))
        : nothing}
    `;
  }

  /** The typed word, its ending keys and the five matching switches. */
  private renderHotstring(trigger: GraphTriggerSnapshot) {
    const option = (field: string) => (checked: boolean) => this.fieldCommand('hotstringOption', field, String(checked));
    return html`
      <label class="field">
        <span>${t('Editor.Hotstring')}</span>
        <input data-field="hotstringText" .value=${trigger.hotstringText}
          placeholder=${t('Editor.HotstringHint')} maxlength=${trigger.hotstringMaximumLength}
          @change=${(event: Event) => this.command({ kind: 'hotstring', triggerId: trigger.id,
            value: (event.target as HTMLInputElement).value })} />
        <span class="hint">${trigger.hotstringText.length}/${trigger.hotstringMaximumLength}</span>
      </label>
      <div class="field">
        <span>${t('Editor.HotstringEndChars')}</span>
        <div class="end-grid">
          ${trigger.hotstringEndKeys.map((key) => html`
            <button class=${'keycap' + (key.checked ? ' on' : '') + (key.isCustom ? ' custom' : '')} type="button"
              data-end-key=${key.value} aria-pressed=${key.checked ? 'true' : 'false'}
              @click=${() => this.command({ kind: 'hotstringEndKey', triggerId: trigger.id,
                value: key.value, checked: !key.checked })}>${key.label}</button>`)}
        </div>
        <div class="key-row">
          <button class="keycap" type="button" data-action="end-capture"
            @click=${() => this.begin('end')}>${t('Editor.HotstringEndCapture')}</button>
          <button class="keycap" type="button" data-action="end-reset"
            @click=${() => this.command({ kind: 'hotstringEndReset', triggerId: trigger.id })}
            >${t('Editor.HotstringEndCharsReset')}</button>
        </div>
        ${trigger.hotstringEndCaptureProblem
          ? html`<span class="problem" data-field="end-capture-problem">${trigger.hotstringEndCaptureProblem}</span>`
          : nothing}
        <span class="hint">${t('Editor.HotstringEndCharsHint')}</span>
      </div>
      <div class="two">
        ${this.check(trigger.hotstringCaseSensitive, 'caseSensitive', 'Editor.HotstringCase', option('caseSensitive'))}
        ${this.check(trigger.hotstringInsideWord, 'insideWord', 'Editor.HotstringInsideWord', option('insideWord'))}
      </div>
      <div class="two">
        ${this.check(trigger.hotstringRequireEnd, 'requireEnd', 'Editor.HotstringRequireEnd', option('requireEnd'))}
        ${this.check(trigger.hotstringEraseTyped, 'eraseTyped', 'Editor.HotstringErase', option('eraseTyped'))}
      </div>
      ${this.check(trigger.hotstringKeepEnd, 'keepEnd', 'Editor.HotstringKeepEnd', option('keepEnd'))}
    `;
  }

  private renderColor(trigger: GraphTriggerSnapshot) {
    const write = (field: string) => (value: string) => this.fieldCommand('color', field, value);
    const colour = /^#[0-9a-f]{6}$/i.test(trigger.colorHex) ? trigger.colorHex : '#000000';
    return html`
      <div class="two">
        ${this.field('Editor.ColorTolerance', this.choose(trigger.colorMatch, 'colorMatch', COLOR_MATCHES, write('match')))}
        <div class="field">
          <span>${t('Editor.HexColor')}</span>
          <div class="colour-row">
            <span class="colour-preview" data-color-preview style=${'background:' + colour} title=${colour}></span>
            <input class="colour-input" data-field="colorHex" .value=${trigger.colorHex} spellcheck="false"
              autocomplete="off" @change=${(event: Event) => write('hex')((event.target as HTMLInputElement).value)} />
            <button class="keycap" type="button" data-action="color-pick" title=${t('Editor.PickColor')}
              aria-label=${t('Editor.PickColor')}
              @click=${() => this.command({ kind: 'colorPick', triggerId: trigger.id })}>${icon('pipette')}</button>
          </div>
        </div>
      </div>
      <div class="two">
        ${this.field('Editor.ColorTolerance', this.input(trigger.colorTolerance, 'colorTolerance', write('tolerance'), { type: 'number', min: '0' }))}
        ${this.check(trigger.followCursor, 'followCursor', 'Editor.UseCursorPosition', (checked) => write('follow')(String(checked)))}
      </div>
      ${trigger.followCursor ? nothing : html`<div class="two">
        ${this.field('Editor.X', this.input(trigger.colorX, 'colorX', write('x'), { type: 'number' }))}
        ${this.field('Editor.Y', this.input(trigger.colorY, 'colorY', write('y'), { type: 'number' }))}
      </div>`}
    `;
  }

  private renderIdle(trigger: GraphTriggerSnapshot) {
    return this.field('Editor.IdleSeconds', this.input(trigger.idleSeconds, 'idleSeconds',
      (value) => this.command({ kind: 'idle', triggerId: trigger.id, value }), { type: 'number', min: '1' }));
  }

  private renderLoop(trigger: GraphTriggerSnapshot) {
    return this.field('Editor.Loop', this.choose(trigger.loop, 'loop', LOOPS,
      (loop) => this.command({ kind: 'loop', triggerId: trigger.id, loop })));
  }

  private renderOnce(trigger: GraphTriggerSnapshot) {
    return this.check(trigger.once, 'once', 'Editor.TriggerOnce',
      (once) => this.command({ kind: 'once', triggerId: trigger.id, once }));
  }

  /** The key that opens an interface button's group, with whatever the host says about it. */
  private renderInterfaceHotkey(trigger: GraphTriggerSnapshot) {
    return html`<div class="field">
      <span>${t('Editor.InterfaceHotkey')}</span>
      <div class="hotkey-row">
        <button class="keycap hotkey-binding" type="button" data-action="hotkey-capture"
          aria-label=${t('Editor.InterfaceHotkey')} @click=${() => this.begin('hotkey')}>
          ${this.capturing === 'hotkey' ? html`<span>${t('Settings.HotkeyPress')}</span>`
            : html`<wg-hotkey-keys .display=${trigger.interfaceHotkey}></wg-hotkey-keys>`}
        </button>
        <button class="keycap" type="button" data-action="hotkey-set"
          @click=${() => this.begin('hotkey')}>${t('Settings.HotkeySet')}</button>
        <button class="keycap" type="button" data-action="hotkey-clear"
          @click=${() => this.command({ kind: 'interfaceHotkeyClear', triggerId: trigger.id })}
          >${t('Settings.HotkeyClear')}</button>
      </div>
      <span class="hint">${t('Editor.InterfaceHotkeySupport')}</span>
      ${trigger.interfaceHotkeyProblem
        ? html`<span class="problem" data-field="hotkey-problem">${trigger.interfaceHotkeyProblem}</span>`
        : nothing}
      ${trigger.interfaceGroupMembers.length > 0
        ? html`<ul class="member-list" data-field="members">${trigger.interfaceGroupMembers.map((member) =>
          html`<li>${member}</li>`)}</ul>`
        : nothing}
    </div>`;
  }

  /** The window-rule form, once this entry asked for it. */
  private renderRule(trigger: GraphTriggerSnapshot) {
    const isWindow = trigger.kind === 'Window';
    return html`<wg-window-rule
      .rule=${this.ruleOf(trigger, isWindow)}
      .title=${t('WindowRule.Choose')}
      .allowHandle=${isWindow}
      @wg-rule-submit=${(event: CustomEvent<WindowRuleState>) => this.submitRule(isWindow, event.detail)}
      @wg-rule-close=${() => { this.ruleOpen = false; }}></wg-window-rule>`;
  }

  /** The entry's rule as the shared form reads it. */
  private ruleOf(trigger: GraphTriggerSnapshot, isWindow: boolean): WindowRuleState {
    return {
      title: isWindow ? trigger.windowTitle : trigger.interfaceTitle,
      process: isWindow ? trigger.windowProcess : trigger.interfaceProcess,
      className: trigger.windowClass,
      handle: 0,
      how: ruleHow(isWindow ? trigger.windowHow : trigger.interfaceHow) || 'titleContains',
      caseSensitive: trigger.windowCaseSensitive,
      trim: trigger.windowTrim,
      multiline: trigger.windowMultiline,
    };
  }

  /**
   * Writes the rule the form handed over into the entry. Every part goes in — the text, the part of
   * the window it is held up against, and the three switches — so what the form shows is what the
   * group will be recognised by. An interface entry keeps the ten comparisons that name a window by
   * something that outlives it, so a handle rule is not offered for one.
   */
  private submitRule(isWindow: boolean, rule: WindowRuleState): void {
    this.ruleOpen = false;
    const family = isWindow ? 'window' : 'interface';
    const write = (field: string, value: string): void => this.fieldCommand(family, field, value);
    write('how', isWindow ? rule.how : rule.how === 'handle' ? 'titleContains' : rule.how);
    write('title', rule.title);
    write('process', rule.process);
    write('class', rule.className);
    write('caseSensitive', String(rule.caseSensitive));
    write('trim', String(rule.trim));
    write('multiline', String(rule.multiline));
    if (isWindow) {
      write('handle', String(rule.handle));
    }
  }

  /** Starts listening on the window for the one key that ends a capture; Escape gives up. */
  private begin(mode: CaptureMode): void {
    this.capturing = mode;
    window.addEventListener('keydown', this.onCapture, true);
  }

  private stop(): void {
    this.capturing = '';
    window.removeEventListener('keydown', this.onCapture, true);
  }

  private onCapture = (event: KeyboardEvent): void => {
    const mode = this.capturing;
    if (mode === '' || (mode === 'binding' && MODIFIERS.includes(event.key))) {
      return;
    }

    event.preventDefault();
    this.stop();
    const trigger = this.trigger;
    if (event.key === 'Escape' || !trigger) {
      return;
    }

    if (mode === 'end') {
      const character = event.key === ' ' ? ' ' : event.key === 'Tab' ? '\t' : event.key === 'Enter' ? '\n' : event.key;
      if ([...character].length === 1) {
        this.command({ kind: 'hotstringEndCapture', triggerId: trigger.id, character });
      }
      return;
    }

    const binding = keyboardChord(event);
    if (mode === 'binding') {
      this.command({ kind: 'binding', triggerId: trigger.id, binding: binding ?? '' });
    } else if (binding) {
      this.command({ kind: 'interfaceHotkey', triggerId: trigger.id, binding });
    }
  };

  disconnectedCallback(): void {
    this.stop();
    super.disconnectedCallback();
  }

  /** One labelled row; the control is whatever the kind needs. */
  private field(label: string, control: unknown) {
    return html`<label class="field"><span>${t(label)}</span>${control}</label>`;
  }

  private input(value: string, data: string, write: (next: string) => void,
    options: { type?: string; min?: string; placeholder?: string } = {}) {
    return html`<input data-field=${data} type=${options.type ?? 'text'} min=${options.min ?? nothing}
      placeholder=${options.placeholder ? t(options.placeholder) : nothing} .value=${value}
      @change=${(event: Event) => write((event.target as HTMLInputElement).value)} />`;
  }

  private choose(value: string, data: string, choices: Choice, write: (next: string) => void) {
    return html`<select data-field=${data} .value=${value}
      @change=${(event: Event) => write((event.target as HTMLSelectElement).value)}>
      ${choices.map(([key, label]) => html`<option value=${key} ?selected=${key === value}>${t(label)}</option>`)}
    </select>`;
  }

  private check(checked: boolean, data: string, label: string, write: (next: boolean) => void) {
    return html`<label class="inline">
      <input type="checkbox" data-field=${data} .checked=${checked}
        @change=${(event: Event) => write((event.target as HTMLInputElement).checked)} />
      <span>${t(label)}</span>
    </label>`;
  }

  private fieldCommand(family: string, field: string, value: string): void {
    const trigger = this.trigger;
    if (trigger) {
      this.command({ kind: 'field', triggerId: trigger.id, family, field, value });
    }
  }

  private removeEntry(trigger: GraphTriggerSnapshot): void {
    this.command({ kind: 'remove', triggerId: trigger.id });
    this.close();
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('close', { bubbles: true, composed: true }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-trigger-details': TriggerDetails;
  }
}
