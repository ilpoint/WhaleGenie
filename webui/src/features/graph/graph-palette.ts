import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { icon, iconForCategory } from '../../shared/icons.js';
import { t } from '../../shared/strings/strings.js';
import {
  ActionNames,
  actionSections,
  paletteActions,
  type PaletteCategory,
  type PaletteSource,
} from './graph-actions.js';
import { editorBase } from './graph-shell-css.js';
import { editorPaletteCss } from './graph-palette-css.js';

/**
 * The action library in the shell's left column: two docks (basic actions, control flow), the
 * category rail that narrows the basic dock, and a search that opens both docks into one list.
 * A card adds its action to the canvas.
 */
@customElement('wg-graph-palette')
export class WgGraphPalette extends LitElement {
  static styles = [editorBase, editorPaletteCss];

  @property({ attribute: false })
  names = new ActionNames();

  @state()
  private source: PaletteSource = 'basic';

  @state()
  private category: string | null = null;

  @state()
  private search = '';

  render() {
    const actions = paletteActions(this.names.all, this.source, this.category, this.search);
    const sections = actionSections(actions);
    return html`
      <div class="sources" role="tablist" aria-label=${t('Editor.Palette')}>
        ${this.sourceButton('basic', 'layout-grid', t('Editor.Dock.BasicActions'))}
        ${this.sourceButton('flow', 'workflow', t('Editor.Dock.Flow'))}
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
          <div class="scroll">
            ${sections.length === 0
              ? html`<p class="empty">${t('Add.NoActionFound')}</p>`
              : sections.map((section) => html`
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
                      @click=${() => this.add(action.key)}
                    >
                      <span>${action.name}</span>
                    </button>
                  `)}
                </div>
              `)}
          </div>
        </div>
      </div>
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

  private sourceButton(source: PaletteSource, iconName: 'layout-grid' | 'workflow', label: string) {
    return html`
      <button
        type="button"
        class="source"
        role="tab"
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

  /** The page adds the node; the library only says which action was asked for. */
  private add(key: string): void {
    this.dispatchEvent(new CustomEvent('action-add', { detail: key, bubbles: true, composed: true }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-palette': WgGraphPalette;
  }
}
