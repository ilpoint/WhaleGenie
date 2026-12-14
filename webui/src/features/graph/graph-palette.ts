import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { icon, iconForCategory, type IconName } from '../../shared/icons.js';
import { t } from '../../shared/strings/strings.js';
import type {
  EditorRecordingSnapshot,
  GraphRecordCommand,
  GraphRecordState,
  GraphSubflowsSnapshot,
} from '../../shared/bridge/generated/types.js';
import {
  ActionNames,
  actionSections,
  paletteActions,
  type PaletteCategory,
  type PaletteSource,
} from './graph-actions.js';
import { CALL_ACTION, startDrag, type SubflowCall } from './graph-drop.js';
import { editorBase } from './graph-shell-css.js';
import { editorPaletteCss } from './graph-palette-css.js';

/**
 * The action library in the shell's left column: three docks (basic actions, control flow,
 * Subflows), the category rail that narrows the basic dock, and a search. A card adds its action
 * to the canvas when it is clicked and, dragged, where it is dropped; the recording panel and the
 * hint sit in the footer.
 */
@customElement('wg-graph-palette')
export class WgGraphPalette extends LitElement {
  static styles = [editorBase, editorPaletteCss];

  @property({ attribute: false })
  names = new ActionNames();

  /** The project's other workflows and the public Subflows; null until the host has answered. */
  @property({ attribute: false })
  subflows: GraphSubflowsSnapshot | null = null;

  /** Whether the recording panel is open. */
  @property({ type: Boolean })
  recordOpen = false;

  /** How the recording stands; null until the host has answered. */
  @property({ attribute: false })
  recording: GraphRecordState | null = null;

  @state()
  private source: PaletteSource = 'basic';

  @state()
  private category: string | null = null;

  @state()
  private search = '';

  render() {
    return html`
      <div class="sources" role="tablist" aria-label=${t('Editor.Palette')}>
        ${this.sourceButton('basic', 'layout-grid', t('Editor.Dock.BasicActions'))}
        ${this.sourceButton('flow', 'workflow', t('Editor.Dock.Flow'))}
        ${this.sourceButton('subflows', 'box', t('Editor.Dock.SubMacros'))}
      </div>
      <div class="body">
        ${this.source === 'basic' ? this.rail() : nothing}
        <div class="items">
          <input
            class="action-search search"
            type="search"
            .value=${this.search}
            placeholder=${t('Add.SearchAction')}
            aria-label=${t('Add.SearchAction')}
            @input=${(event: Event) => {
              this.search = (event.target as HTMLInputElement).value;
            }}
          />
          <div class="scroll" data-source=${this.source}>
            ${this.source === 'subflows' ? this.subflowLists() : this.actionCards()}
          </div>
        </div>
      </div>
      ${this.recordOpen ? this.recordPanel() : nothing}
      ${this.footer()}
    `;
  }

  private rail() {
    const all: PaletteCategory = {
      value: null,
      label: t('Add.AllActions'),
      short: t('Add.AllActionsShort'),
    };
    return html`
      <div class="rail" role="group" aria-label=${t('Editor.Palette')}>
        ${[all, ...this.names.categories()].map((category) => html`
          <button
            type="button"
            title=${category.label}
            data-category=${category.value ?? 'All'}
            aria-pressed=${this.category === category.value ? 'true' : 'false'}
            @click=${() => {
              this.category = category.value;
            }}
          >
            ${icon(category.value === null ? 'layout-grid' : iconForCategory(category.value))}
            <span>${category.short}</span>
          </button>
        `)}
      </div>
    `;
  }

  private sourceButton(source: PaletteSource, iconName: IconName, label: string) {
    return html`
      <button
        type="button"
        class="source"
        role="tab"
        data-source=${source}
        aria-selected=${this.source === source ? 'true' : 'false'}
        title=${label}
        @click=${() => {
          this.source = source;
        }}
      >
        ${icon(iconName)}
        <span>${label}</span>
      </button>
    `;
  }

  /** The action cards of a dock; a search opens both action docks into one list. */
  private actionCards() {
    const sections = actionSections(paletteActions(this.names.all, this.source, this.category, this.search));
    if (sections.length === 0) {
      return html`<p class="empty">${t('Add.NoActionFound')}</p>`;
    }

    return sections.map((section) => html`
      <div class="section-title">${section.label}</div>
      <div class="cards">
        ${section.actions.map((action) => html`
          <button
            type="button"
            class="chip card action"
            draggable="true"
            data-key=${action.key}
            data-category=${action.category}
            title=${action.description.length > 0
              ? `${action.name} — ${action.description}`
              : action.name}
            aria-label=${action.name}
            @click=${() => this.fire('action-add', action.key)}
            @dragstart=${(event: DragEvent) => startDrag(event, action.key)}
          >
            <span>${action.name}</span>
          </button>
        `)}
      </div>
    `);
  }

  /** The Subflow dock: the project's other workflows, then the public Subflows; the search filters both. */
  private subflowLists() {
    const needle = this.search.trim().toLocaleLowerCase();
    const answers = (text: string) => text.toLocaleLowerCase().includes(needle);
    const workflows = (this.subflows?.workflows ?? []).filter((entry) => answers(entry.name) || answers(entry.description));
    const published = (this.subflows?.public ?? []).filter((entry) => answers(entry.name) || answers(entry.description));
    const empty = (key: string) => html`<p class="empty">${t(needle.length > 0 ? 'Add.NoActionFound' : key)}</p>`;
    const origin = (entry: { version: number; source: string }) => `${t('Palette.MacroVersion').replace('{0}', String(entry.version))} · ${t(entry.source === 'local' ? 'Palette.MacroFromLocal' : 'Palette.MacroFromProject')}`;
    return html`
      <div class="section-title">${t('Editor.ProjectWorkflows')}</div>
      ${workflows.length === 0
        ? empty('Editor.NoProjectWorkflows')
        : workflows.map((entry) => this.callCard(entry.name, entry.description, { name: entry.name }))}
      <div class="section-title">${t('Editor.Dock.PublicMacros')}</div>
      <p class="public-hint">${t('Editor.PublicSubflowImportHint')}</p>
      ${published.length === 0
        ? empty('Palette.NoPublicMacros')
        : published.map((entry) => this.callCard(entry.name, origin(entry), {
          id: entry.id,
          version: entry.version,
          source: entry.source,
        }))}
    `;
  }

  /** One card of the Subflow dock: a click or a drop adds a call node that names the workflow. */
  private callCard(name: string, meta: string, call: SubflowCall) {
    return html`
      <button
        type="button"
        class="sub-card"
        draggable="true"
        data-call=${'name' in call ? call.name : call.id}
        title=${meta.length > 0 ? `${name} — ${meta}` : name}
        @click=${() => this.fire('call-add', call)}
        @dragstart=${(event: DragEvent) => startDrag(event, CALL_ACTION, call)}
      >
        <span class="sub-text">${name}</span>
        ${meta.length > 0 ? html`<span class="meta">${meta}</span>` : nothing}
      </button>
    `;
  }

  /** The recording panel: what a recording keeps, and the button that starts and stops one. */
  private recordPanel() {
    const state = this.recording;
    const recording = state?.recording ?? false;
    return html`
      <div class="record-panel" data-recording=${recording ? 'true' : 'false'}>
        <div class="record-panel-head"><h3>${t('Editor.RecordActions')}</h3></div>
        ${state?.options ? this.recordOptions(state.options) : nothing}
        <p class="hint">${recording ? t('Editor.RecordActiveHint') : t('Editor.RecordPanelHint')}</p>
        <button
          type="button"
          class="record-action"
          data-action="record"
          data-recording=${recording ? 'true' : 'false'}
          @click=${() => this.fire('record-command', { kind: recording ? 'stop' : 'start', field: null, value: null })}
        >
          ${recording ? html`<span class="record-stop"></span>${t('Editor.StopRecording')}` : t('Editor.Record')}
        </button>
        ${recording ? html`<p class="record-count" data-captured>${state?.captured ?? 0}</p>` : nothing}
      </div>
    `;
  }

  /** The options a recording keeps; every change is one command the host answers with the options. */
  private recordOptions(options: EditorRecordingSnapshot) {
    const flag = (field: string, label: string, on: boolean) => html`
      <label class="chip record-toggle">
        <input
          type="checkbox"
          data-field=${field}
          .checked=${on}
          @change=${(event: Event) => this.option(field, String((event.target as HTMLInputElement).checked))}
        />
        <span>${label}</span>
      </label>
    `;
    return html`
      <label class="record-field">
        <span>${t('Editor.PositionCapture')}</span>
        <select data-field="positionCapture"
          @change=${(event: Event) => this.option('positionCapture', (event.target as HTMLSelectElement).value)}>
          ${options.positionOptions.map((name, index) => html`
            <option value=${index} ?selected=${index === options.positionIndex}>${name}</option>
          `)}
        </select>
      </label>
      <div class="two">
        ${flag('mouseMovement', t('Editor.MouseMovement'), options.mouseMovement)}
        ${flag('mouseButtons', t('Editor.MouseButtons'), options.mouseButtons)}
        ${flag('keyboardKeys', t('Editor.KeyboardKeys'), options.keyboardKeys)}
        ${flag('gamepadButtons', t('Editor.GamepadButtons'), options.gamepadButtons)}
        ${flag('delays', t('Editor.Delays'), options.delays)}
      </div>
      <label class="record-field">
        <span>${t('Editor.IgnoreDelays')}</span>
        <input
          type="number"
          min="0"
          max="60000"
          step="1"
          data-field="ignoreDelaysBelowMs"
          .value=${String(options.ignoreDelaysBelowMs)}
          @change=${(event: Event) => this.option('ignoreDelaysBelowMs',
            delayLimit(event.target as HTMLInputElement, options.ignoreDelaysBelowMs))}
        />
      </label>
    `;
  }

  /** The footer: how a card is added, and the switch of the recording panel. */
  private footer() {
    const recording = this.recording?.recording ?? false;
    return html`
      <div class="footer">
        <p class="hint">${t('Editor.DragToCanvasHint')}</p>
        <button
          type="button"
          class="record"
          data-action="record-panel"
          data-open=${this.recordOpen ? 'true' : 'false'}
          data-recording=${recording ? 'true' : 'false'}
          aria-expanded=${this.recordOpen ? 'true' : 'false'}
          @click=${() => this.fire('record-toggle')}
        >
          <span class="record-dot"></span>
          <span>${t('Editor.RecordActions')}</span>
          ${recording ? html`<span class="record-count">${this.recording?.captured ?? 0}</span>` : nothing}
          <span class="record-chevron">${icon('chevron-down')}</span>
        </button>
      </div>
    `;
  }

  /** The page does the work: the library only says what was asked for. */
  private fire(type: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }

  private option(field: string, value: string): void {
    this.fire('record-command', { kind: 'option', field, value } satisfies GraphRecordCommand);
  }
}

/** What the delay limit field sends: a whole number of milliseconds the host accepts. */
function delayLimit(input: HTMLInputElement, fallback: number): string {
  const value = Math.round(input.valueAsNumber);
  const kept = Number.isFinite(value) ? Math.min(60000, Math.max(0, value)) : fallback;
  input.value = String(kept);
  return String(kept);
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-palette': WgGraphPalette;
  }
}
