import { LitElement, html, nothing } from 'lit';
import { windowRuleDialogCss } from './window-rule-dialog-css.js';
import { customElement, property, state } from 'lit/decorators.js';
import { bridge } from '../bridge/bridge.js';
import type {
  WindowEntryState,
  WindowRulePickerState,
  WindowRuleState,
} from '../bridge/protocol.js';
import { icon } from '../icons.js';
import { WindowEventController } from '../lit/window-event-controller.js';
import { t } from '../strings/strings.js';
import {
  comparesFor,
  compareOfHow,
  fieldOfHow,
  howOf,
  windowFields,
  type WindowCompare,
  type WindowField,
} from './window-rule-mode.js';

/** The preview the settings page draws while a window rule is being filled in. */
interface EditorWindowPreview {
  summary: string;
  note: string;
  more: string;
  rows: { title: string; part: string }[];
}

export function emptyRule(): WindowRuleState {
  return {
    title: '', process: '', className: '', handle: 0,
    how: 'titleContains', caseSensitive: false, trim: true, multiline: false,
  };
}

/**
 * The window rule form shared by the menu's lower region and a wheel scene. It lists the windows
 * that are open, or takes one from the desktop through the native overlay; the page owns the form
 * and only the pointing needs a window of its own.
 */
@customElement('wg-window-rule')
export class WgWindowRule extends LitElement {
  @property({ attribute: false })
  public rule: WindowRuleState = emptyRule();

  @property()
  public title = '';

  @property({ attribute: false })
  public preview: EditorWindowPreview | null = null;

  /**
   * Whether the handle comparison is offered. A step may name the very window instance, but a rule
   * that has to keep naming it — an interface group's — cannot: the handle dies with that window.
   */
  @property({ attribute: false })
  public allowHandle = true;

  @state()
  private windows: WindowEntryState[] = [];

  @state()
  private filter = '';

  @state()
  private selectedHandle = 0;

  @state()
  private error = '';

  @state()
  private busy = false;

  static styles = windowRuleDialogCss;

  protected readonly keyController = new WindowEventController(this, 'keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel();
    }
  });

  connectedCallback(): void {
    super.connectedCallback();
    this.rule = { ...this.rule };
    this.selectedHandle = this.rule.handle;
    void this.loadWindows();
  }

  protected firstUpdated(): void {
    this.renderRoot.querySelector<HTMLElement>('.dialog')?.focus();
  }

  render() {
    const shown = this.filteredWindows();
    const current = this.currentWindow();
    return html`
      <div class="backdrop" @pointerdown=${this.onBackdrop}>
        <div class="dialog" role="dialog" aria-modal="true" aria-label=${this.title}
          tabindex="-1" @input=${this.emitChange} @change=${this.emitChange}>
          <header class="dialog-head">
            <span class="head-icon" aria-hidden="true">${icon('app-window')}</span>
            <div>
              <h2>${this.title}</h2>
              <p class="hint">${t('WindowRule.CaptureHint')}</p>
            </div>
            <button type="button" class="close"
              title=${t('Common.Close')} aria-label=${t('Common.Close')}
              @click=${this.cancel}>${icon('close')}</button>
          </header>
          <div class="body">
            <section class="panel list-panel">
              <div class="panel-head">
                <h3>${t('WindowRule.Pick')}</h3>
                <span class="count" aria-hidden="true">${shown.length}</span>
              </div>
              <label class="search">
                <span class="search-icon" aria-hidden="true">${icon('search')}</span>
                <input type="search" .value=${this.filter} placeholder=${t('WindowRule.Search')}
                  aria-label=${t('WindowRule.Search')}
                  @input=${(event: Event) => {
                    this.filter = (event.target as HTMLInputElement).value;
                  }} />
              </label>
              <div class="windows" role="listbox" aria-label=${t('WindowRule.Pick')}>
                ${shown.map((window) => html`
                  <button type="button" class="window" role="option"
                    data-selected=${String(window.handle === this.selectedHandle)}
                    aria-selected=${String(window.handle === this.selectedHandle)}
                    @click=${() => this.chooseWindow(window)}>
                    <span class="window-mark" aria-hidden="true">${icon('app-window')}</span>
                    <span class="window-text">
                      <strong>${window.title || t('WindowPick.Untitled')}</strong>
                      <span>${window.summary}</span>
                    </span>
                    ${window.handle === this.selectedHandle
                      ? html`<span class="tick" aria-hidden="true">${icon('check')}</span>`
                      : nothing}
                  </button>
                `)}
                ${shown.length === 0
                  ? html`<div class="empty">
                      <span class="empty-icon" aria-hidden="true">${icon('app-window')}</span>
                      <p class="hint">${t('WindowRule.NoWindows')}</p>
                    </div>`
                  : nothing}
              </div>
              <div class="panel-actions">
                <fluent-button class="pick" appearance="subtle" ?disabled=${this.busy}
                  @click=${() => void this.pickWindow()}>
                  ${t('WindowRule.PickWindow')}
                </fluent-button>
              </div>
            </section>
            <section class="panel detail-panel">
              <div class="panel-head">
                <h3>${t('WindowRule.Rule')}</h3>
              </div>
              <div class="selection">
                <span class="selection-icon" aria-hidden="true">${icon('app-window')}</span>
                <div class="selection-text">
                  <strong>${current ? current.title || t('WindowPick.Untitled')
                    : t('WindowRule.NotChosen')}</strong>
                  <span>${current ? current.summary : t('WindowRule.Waiting')}</span>
                </div>
              </div>
              <label class="field">
                <span>${t('WindowRule.Field')}</span>
                <select .value=${this.field()}
                  @change=${(event: Event) => this.setField(
                    (event.target as HTMLSelectElement).value as WindowField)}>
                  ${this.fieldChoices().map((field) => html`
                    <option value=${field}>${this.fieldLabel(field)}</option>
                  `)}
                </select>
              </label>
              <label class="field">
                <span>${t('WindowRule.Compare')}</span>
                <select .value=${this.compare()} ?disabled=${this.field() === 'handle'}
                  @change=${(event: Event) => this.setCompare(
                    (event.target as HTMLSelectElement).value as WindowCompare)}>
                  ${comparesFor(this.field()).map((compare) => html`
                    <option value=${compare}>${this.compareLabel(compare)}</option>
                  `)}
                </select>
              </label>
              <label class="field">
                <span>${t('WindowRule.MatchText')}</span>
                ${this.field() === 'handle'
                  ? html`<input type="number" min="1" .value=${String(this.rule.handle || '')}
                      @input=${(event: Event) => { this.rule = {
                        ...this.rule,
                        handle: Number((event.target as HTMLInputElement).value) || 0 }; }} />`
                  : html`<input .value=${this.matchValue()}
                      @input=${(event: Event) => this.setMatchValue(
                        (event.target as HTMLInputElement).value)} />`}
              </label>
              ${this.field() === 'handle'
                ? nothing
                : html`<div class="checks">
                    <label><input type="checkbox" .checked=${this.rule.caseSensitive}
                      @change=${(event: Event) => { this.rule = {
                        ...this.rule, caseSensitive: (event.target as HTMLInputElement).checked }; }} />
                      ${t('WindowRule.CaseSensitive')}</label>
                    <label><input type="checkbox" .checked=${this.rule.trim}
                      @change=${(event: Event) => { this.rule = {
                        ...this.rule, trim: (event.target as HTMLInputElement).checked }; }} />
                      ${t('WindowRule.Trim')}</label>
                    <label><input type="checkbox" .checked=${this.rule.multiline}
                      @change=${(event: Event) => { this.rule = {
                        ...this.rule, multiline: (event.target as HTMLInputElement).checked }; }} />
                      ${t('WindowRule.Multiline')}</label>
                  </div>`}
              <p class="hint">${t(this.field() === 'handle'
                ? 'WindowRule.HandleHint'
                : this.compare() === 'regex'
                  ? 'WindowRule.RegexHint'
                  : 'WindowRule.FieldHint')}</p>
              ${this.preview
                ? html`<div class="preview">
                    <strong>${this.preview.summary}</strong>
                    ${this.preview.rows.map((row) => html`<span>${row.title}${row.part ? ' · ' + row.part : ''}</span>`)}
                    ${this.preview.more ? html`<span>${this.preview.more}</span>` : nothing}
                    ${this.preview.note ? html`<span class="hint">${this.preview.note}</span>` : nothing}
                  </div>`
                : nothing}
              ${this.error ? html`<p class="error">${this.error}</p>` : nothing}
            </section>
          </div>
          <footer class="actions dialog-actions">
            <fluent-button class="left" appearance="subtle" ?disabled=${this.busy}
              @click=${() => void this.loadWindows()}>
              ${t('WindowRule.Refresh')}
            </fluent-button>
            <fluent-button appearance="subtle" @click=${this.cancel}>
              ${t('WindowRule.Cancel')}
            </fluent-button>
            <fluent-button appearance="accent" ?disabled=${this.busy} @click=${this.use}>
              ${t('WindowRule.Use')}
            </fluent-button>
          </footer>
        </div>
      </div>
    `;
  }

  private filteredWindows(): WindowEntryState[] {
    const wanted = this.filter.trim().toLowerCase();
    if (!wanted) {
      return this.windows;
    }
    return this.windows.filter((window) =>
      window.title.toLowerCase().includes(wanted)
      || window.process.toLowerCase().includes(wanted)
      || window.className.toLowerCase().includes(wanted));
  }

  private currentWindow(): WindowEntryState | null {
    return this.windows.find((window) => window.handle === this.selectedHandle) ?? null;
  }

  private field(): WindowField {
    return fieldOfHow(this.rule.how);
  }

  private compare(): WindowCompare {
    return compareOfHow(this.rule.how);
  }

  private fieldChoices(): WindowField[] {
    return this.allowHandle ? windowFields : windowFields.filter((field) => field !== 'handle');
  }

  private fieldLabel(field: WindowField): string {
    switch (field) {
      case 'title': return t('WindowRule.FieldTitle');
      case 'process': return t('WindowRule.FieldProcess');
      case 'class': return t('WindowRule.FieldClass');
      case 'handle': return t('WindowRule.FieldHandle');
    }
  }

  private compareLabel(compare: WindowCompare): string {
    switch (compare) {
      case 'contains': return t('WindowRule.CompareContains');
      case 'startsWith': return t('WindowRule.CompareStartsWith');
      case 'endsWith': return t('WindowRule.CompareEndsWith');
      case 'equals': return t('WindowRule.CompareEquals');
      case 'regex': return t('WindowRule.CompareRegex');
    }
  }

  private setField(field: WindowField): void {
    const current = this.compare();
    this.rule = {
      ...this.rule,
      how: howOf(field, comparesFor(field).includes(current) ? current : 'contains'),
    };
    this.emitChange();
  }

  private setCompare(compare: WindowCompare): void {
    this.rule = { ...this.rule, how: howOf(this.field(), compare) };
    this.emitChange();
  }

  private matchValue(): string {
    switch (this.field()) {
      case 'process': return this.rule.process;
      case 'class': return this.rule.className;
      case 'handle': return String(this.rule.handle);
      default: return this.rule.title;
    }
  }

  private setMatchValue(value: string): void {
    switch (this.field()) {
      case 'process':
        this.rule = { ...this.rule, process: value };
        break;
      case 'class':
        this.rule = { ...this.rule, className: value };
        break;
      case 'handle':
        this.rule = { ...this.rule, handle: Number(value) || 0 };
        break;
      default:
        this.rule = { ...this.rule, title: value };
        break;
    }
  }

  private chooseWindow(window: WindowEntryState): void {
    this.selectedHandle = window.handle;
    this.rule = {
      ...this.rule,
      title: window.title,
      process: window.process,
      className: window.className,
      handle: window.handle,
    };
    this.emitChange();
  }

  private async loadWindows(): Promise<void> {
    this.busy = true;
    try {
      const state = await bridge.value.call<WindowRulePickerState>('window.list');
      this.windows = state.windows;
      this.error = '';
    } catch (error) {
      this.error = String(error);
    } finally {
      this.busy = false;
    }
  }

  private async pickWindow(): Promise<void> {
    this.busy = true;
    try {
      const window = await bridge.value.call<WindowEntryState | null>('window.pick');
      if (window) {
        this.chooseWindow(window);
        this.windows = [window, ...this.windows.filter((entry) => entry.handle !== window.handle)];
      }
      this.error = '';
    } catch (error) {
      this.error = String(error);
    } finally {
      this.busy = false;
    }
  }

  private use = (): void => {
    if (this.rule.how === 'handle') {
      if (this.rule.handle === 0) {
        this.error = t('WindowRule.BadHandle');
        return;
      }
    } else if (!this.matchValue().trim()) {
      this.error = t('Settings.WindowRuleRequired');
      return;
    }

    this.dispatchEvent(new CustomEvent<WindowRuleState>('wg-rule-submit', {
      detail: { ...this.rule },
      bubbles: true,
      composed: true,
    }));
  };

  private cancel = (): void => {
    this.dispatchEvent(new CustomEvent('wg-rule-close', { bubbles: true, composed: true }));
  };

  private emitChange = (): void => {
    this.dispatchEvent(new CustomEvent<WindowRuleState>('wg-rule-change', {
      detail: { ...this.rule },
      bubbles: true,
      composed: true,
    }));
  };

  private onBackdrop = (event: PointerEvent): void => {
    if (event.target === event.currentTarget) {
      this.cancel();
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-window-rule': WgWindowRule;
  }
}
