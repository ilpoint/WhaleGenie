import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type {
  EditorActionField,
  EditorKeyPad,
  EditorWindowPreview,
  WindowEntryState,
} from './popup-types.js';
import { emptyRule } from '../../../shared/window-rule/window-rule-dialog.js';
import type { WindowRuleState } from './popup-types.js';
import { keyboardChord } from '../../../shared/input/capture.js';
import { t } from '../../../shared/strings/strings.js';
import { popup as editor } from './popup-store.js';
import { renderEditor } from './action-fields/render.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import './value-field.js';
import './action-rows.js';
import './key-pad.js';
import '../../../shared/hints/info-hint.js';
import '../../../shared/input/hotkey-keys.js';
import '../../../shared/window-rule/window-rule-dialog.js';
import '../../../shared/window/window-list.js';

/**
 * One field of an action draft. The field's kind and the buttons beside it come from the snapshot;
 * the page never decides that a name means a window or a number means a duration.
 */
@customElement('wg-action-field')
export class WgActionField extends LitElement {
  @property({ attribute: false })
  public field!: EditorActionField;

  /** Draw the label beside the control, as the floating Inspector does. */
  @property({ type: Boolean, reflect: true })
  public compact = false;

  /** The Inspector shell supplies its own label beside the control. */
  @property({ type: Boolean, reflect: true })
  public hideLabel = false;

  @state()
  capturing = false;

  @state()
  private pad: EditorKeyPad | null = null;

  @state()
  private windowRuleField: EditorActionField | null = null;

  @state()
  private windowRule: WindowRuleState = emptyRule();

  @state()
  livePreview: EditorWindowPreview | null = null;

  @state()
  private windowListOpen = false;

  private previewTimer = 0;

  private padTarget = { name: '', index: -1, mode: 'key' };

  static styles = [editorBase, css`
    :host { display: grid; gap: var(--spacingVerticalXS); min-width: 0; }
    .label { display: flex; align-items: center; gap: var(--spacingHorizontalXS); color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); }
    .label .required { color: var(--colorStatusDangerForeground1); }
    .label .formula { display: inline-grid; place-items: center; width: 14px; height: 14px; border-radius: var(--borderRadiusSmall); background: var(--colorNeutralBackground3); color: var(--colorNeutralForeground3); font-family: var(--fontFamilyMonospace); font-size: 10px; }
    .hint { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); white-space: pre-line; }
    .missing { color: var(--colorStatusDangerForeground1); }
    .inline { display: flex; gap: var(--spacingHorizontalXS); align-items: center; min-width: 0; }
    fluent-switch { justify-self: start; }
    .inline > input, .inline > select, .inline > wg-value-field { flex: 1; min-width: 0; }
    .hotkey-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--spacingHorizontalS); }
    .hotkey-binding { display: inline-flex; flex: 1; align-items: center; min-width: 0; min-height: var(--editor-control-height, 34px); padding: 2px var(--spacingHorizontalXS); border: var(--strokeWidthThin) solid transparent; border-radius: var(--borderRadiusSmall); background: transparent; color: var(--colorNeutralForeground1); font: inherit; cursor: pointer; }
    .hotkey-binding:hover { background: var(--colorNeutralBackground1Hover); }
    .hotkey-binding:focus-visible { outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2); outline-offset: -2px; }
    .hotkey-binding.capture-target { border-color: var(--colorBrandStroke1); background: var(--colorBrandBackground2); color: var(--colorBrandForeground2); cursor: default; }
    input, select, textarea { min-width: 0; }
    textarea { min-height: 68px; resize: vertical; }
    .condition { display: grid; gap: var(--spacingVerticalXS); }
    .condition-row { display: grid; grid-template-columns: minmax(0, 1fr) 96px minmax(0, 1fr) 24px; gap: 3px; align-items: center; }
    .condition-nested { display: grid; gap: 3px; padding: var(--spacingVerticalXS); border-left: 2px solid var(--colorNeutralStroke2); background: var(--colorNeutralBackground1); }
    .condition-add { display: flex; gap: var(--spacingHorizontalXS); flex-wrap: wrap; }
    .chips { display: flex; gap: 3px; flex-wrap: wrap; }
    .chip { border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusSmall); background: var(--colorNeutralBackground1); color: var(--colorBrandForeground2); font-size: var(--fontSizeBase100); padding: 1px 5px; cursor: pointer; }
    .window { display: grid; gap: 3px; padding: var(--spacingVerticalS) var(--spacingHorizontalS); border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground2); }
    .preview { display: grid; gap: 3px; justify-items: start; }
    .preview img { display: block; max-width: 240px; max-height: 110px; object-fit: contain; border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground2); }
    .preview .file { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); overflow-wrap: anywhere; }
    .preview .problem { color: var(--colorStatusDangerForeground1); font-size: var(--fontSizeBase100); }
    .window .summary { color: var(--colorNeutralForeground1); }
    .window .note { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); }
    .preview-note { display: grid; gap: 2px; padding-top: var(--spacingVerticalXS); border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2); color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase100); }
    .param.compact { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: var(--spacingHorizontalS); align-items: start; }
    .param.compact > .label { justify-content: flex-end; text-align: right; padding-top: 7px; }
    .param.compact > :not(.label) { grid-column: 2; min-width: 0; }
    .param.compact > .hint, .param.compact > .missing { grid-column: 2; }
    .param.hide-label > .label { display: none; }
    .param.hide-label { grid-template-columns: minmax(0, 1fr); }
  `];

  render() {
    const field = this.field;
    if (!field || !field.isApplicable) {
      return nothing;
    }

    return html`
      <div class=${(this.compact ? 'param compact' : 'param') + (this.hideLabel ? ' hide-label' : '')} data-parameter=${field.name}>
      <span class="label" style=${this.hideLabel ? 'display:none' : ''}>
        ${field.takesFormula ? html`<span class="formula" title=${t('Add.FieldTakesFormula')}>ƒ</span>` : nothing}
        <span>${field.label}</span>
        ${field.required ? html`<span class="required">*</span>` : nothing}
        ${this.help(field)
          ? html`<wg-info-hint .text=${this.help(field)} .label=${field.label}></wg-info-hint>`
          : nothing}
      </span>
      ${renderEditor(this, field)}
      ${field.isMissing
        ? html`<span class="hint missing">${t('Add.StillNeeded').replace('{0}', field.label)}</span>`
        : nothing}
      ${this.pad
        ? html`<wg-key-pad .pad=${this.pad}
            @wg-pad-key=${(event: CustomEvent<{ value: string }>) => void this.onPadKey(event)}
            @wg-pad-close=${() => { this.pad = null; }}></wg-key-pad>`
        : nothing}
      ${this.windowRuleField
        ? html`<wg-window-rule .rule=${this.windowRule} .title=${t('WindowRule.Choose')}
            .preview=${this.livePreview}
            @wg-rule-change=${(event: CustomEvent<WindowRuleState>) => this.scheduleWindowPreview(event)}
            @wg-rule-submit=${(event: CustomEvent<WindowRuleState>) => void this.submitWindowRule(event)}
            @wg-rule-close=${() => { this.windowRuleField = null; }}></wg-window-rule>`
        : nothing}
      ${this.windowListOpen
        ? html`<wg-window-list
            @wg-window-list-choose=${(event: CustomEvent<WindowEntryState>) => this.chooseWindowTitle(event)}
            @wg-window-list-cancel=${() => { this.windowListOpen = false; }}></wg-window-list>`
        : nothing}
      </div>
    `;
  }

  get stepId(): string {
    return editor.get().actionForm?.stepId ?? '';
  }

  private help(field: EditorActionField): string {
    return [field.hint, field.jitterRange, field.channelNote]
      .map((part) => part.trim())
      .filter((part) => part.length > 0)
      .join('\n');
  }

  write(field: string, value: string): void {
    void editor.action.patchActionField(this.field.name, field, value);
  }

  pick(name: string, mode: string): void {
    void editor.action.pickAction(name, mode);
  }

  openWindowList(): void {
    this.windowListOpen = true;
  }

  private chooseWindowTitle(event: CustomEvent<WindowEntryState>): void {
    this.windowListOpen = false;
    this.write('text', event.detail.title);
  }

  openWindowRule(field: EditorActionField): void {
    let seen: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(field.value || '{}') as unknown;
      if (parsed && typeof parsed === 'object') {
        seen = parsed as Record<string, unknown>;
      }
    } catch {
      seen = {};
    }

    this.windowRule = {
      title: String(seen['title'] ?? ''),
      process: String(seen['process'] ?? ''),
      className: String(seen['class'] ?? seen['className'] ?? ''),
      handle: Number(seen['handle'] ?? 0) || 0,
      how: String(seen['how'] ?? 'titleContains'),
      caseSensitive: seen['caseSensitive'] === true,
      trim: seen['trim'] !== false,
      multiline: seen['multiline'] === true,
    };
    this.livePreview = field.windowPreview;
    this.windowRuleField = field;
  }

  scheduleWindowPreview(event: CustomEvent<WindowRuleState>): void {
    if (!this.windowRuleField) {
      return;
    }

    window.clearTimeout(this.previewTimer);
    const rule = event.detail;
    // Keep the parent's copy current as the form changes. A preview reply re-renders this
    // component; without this line it would hand the dialog the rule it opened with and reset
    // the newly chosen match method.
    this.windowRule = rule;
    this.previewTimer = window.setTimeout(() => {
      if (!this.windowRuleField) {
        return;
      }

      const json = JSON.stringify({
        title: rule.title, process: rule.process, class: rule.className, handle: rule.handle,
        how: rule.how, caseSensitive: rule.caseSensitive, trim: rule.trim, multiline: rule.multiline,
      });
      void editor.action.previewActionWindow(this.windowRuleField.name, json).then((preview) => {
        this.livePreview = preview;
      });
    }, 160);
  }

  async submitWindowRule(event: CustomEvent<WindowRuleState>): Promise<void> {
    const field = this.windowRuleField;
    if (!field) {
      return;
    }

    const rule = event.detail;
    const json = JSON.stringify({
      title: rule.title, process: rule.process, class: rule.className, handle: rule.handle,
      how: rule.how, caseSensitive: rule.caseSensitive, trim: rule.trim, multiline: rule.multiline,
    });
    this.windowRuleField = null;
    this.livePreview = null;
    await editor.action.applyActionWindowRule(field.name, json);
  }

  async openPad(name: string, index: number, mode: string): Promise<void> {
    const pad = await editor.action.keyPad(mode);
    if (pad) {
      this.padTarget = { name, index, mode };
      this.pad = pad;
    }
  }

  private async onPadKey(event: CustomEvent<{ value: string }>): Promise<void> {
    await editor.action.padKey(this.padTarget.name, event.detail.value,
      this.padTarget.index, this.padTarget.mode);
    if (this.padTarget.index < 0) {
      this.pad = null;
    }
  }

  async windowPick(name: string): Promise<void> {
    const picked = await editor.action.pickWindowForAction();
    if (picked?.chosen && picked.rule.length > 0) {
      const pickedRule = this.parseWindowRule(picked.rule);
      const current = this.parseWindowRule(this.field?.value ?? '');
      if (pickedRule && current) {
        // Picking a window fills in its title, process, class and handle. The comparison is the
        // person's choice and must survive that: a rule set to compare processes would otherwise
        // silently become a title rule every time the window is taken again.
        pickedRule.how = current.how;
        pickedRule.caseSensitive = current.caseSensitive;
        pickedRule.trim = current.trim;
        pickedRule.multiline = current.multiline;
      }
      await editor.action.applyActionWindowRule(name,
        pickedRule ? JSON.stringify(pickedRule) : picked.rule);
    }
  }

  private parseWindowRule(value: string): WindowRuleState | null {
    if (!value.trim().startsWith('{')) {
      return null;
    }

    try {
      const parsed = JSON.parse(value) as Partial<WindowRuleState> & { class?: unknown };
      return {
        title: String(parsed.title ?? ''),
        process: String(parsed.process ?? ''),
        className: String(parsed.className ?? parsed.class ?? ''),
        handle: Number(parsed.handle ?? 0) || 0,
        how: String(parsed.how ?? 'titleContains'),
        caseSensitive: parsed.caseSensitive === true,
        trim: parsed.trim !== false,
        multiline: parsed.multiline === true,
      };
    } catch {
      return null;
    }
  }

  beginCapture(): void {
    this.capturing = true;
    window.addEventListener('keydown', this.onWindowKey, true);
    this.requestUpdate();
  }

  private onWindowKey = (event: KeyboardEvent): void => {
    this.captureKey(event);
  };

  captureKey(event: KeyboardEvent): void {
    if (!this.capturing) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      this.capturing = false;
      window.removeEventListener('keydown', this.onWindowKey, true);
      return;
    }

    if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) {
      return;
    }

    const binding = keyboardChord(event);
    if (!binding) {
      return;
    }

    event.preventDefault();
    this.capturing = false;
    window.removeEventListener('keydown', this.onWindowKey, true);
    this.write('key', binding);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-action-field': WgActionField;
  }
}
