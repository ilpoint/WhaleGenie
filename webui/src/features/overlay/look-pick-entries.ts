import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { strings, t } from '../../shared/strings/strings.js';
import { StoreController } from '../../shared/lit/store-controller.js';
import { entryParts, visibleColour, type LookEntry } from './look-pick-types.js';
import { lookEntryStyles } from './look-pick-entries.styles.js';

interface EntryEditor {
  index: number;
  text: string;
  error: string;
}

interface EntryMenu {
  x: number;
  y: number;
  index: number;
}

/**
 * The right-hand colour list. A row shows where it sits and the colours it asks for; the full
 * line, including formulas and the two trailing columns, is edited in the sheet behind the
 * context menu. There are no buttons on the row: right-click is the only way to edit or remove,
 * which keeps the list readable at the panel's width.
 */
@customElement('wg-look-entries')
export class WgLookEntries extends LitElement {
  @property({ attribute: false })
  entries: LookEntry[] = [];

  @property({ attribute: false })
  selected = -1;

  /** In the workbench, cells open the shared value window instead of this panel's local sheet. */
  @property({ attribute: false })
  valueEditor = false;

  @state()
  private editor: EntryEditor | null = null;

  @state()
  private menu: EntryMenu | null = null;

  static styles = lookEntryStyles;

  protected readonly stringsController = new StoreController(this, strings);

  render() {
    return html`
      <aside class="entries">
        <div class="entries-head">
          <fluent-button
            appearance="subtle"
            title=${t('LookPick.AddHint')}
            aria-label=${t('LookPick.AddHint')}
            @click=${this.openAdd}
          >
            +
          </fluent-button>
          <h3>${t('LookPick.Added')}</h3>
          <span class="count">${this.entries.length}</span>
        </div>
        <div class="entry-list" @click=${this.onListClick}>
          ${this.entries.length === 0
            ? html`<p class="blank" @click=${() => this.select(-1)}>${t('LookPick.NothingAdded')}</p>`
            : this.entries.map((entry, index) => this.renderEntry(entry, index))}
        </div>
      </aside>
      ${this.menu ? this.renderMenu() : nothing}
      ${this.editor ? this.renderEditor() : nothing}
    `;
  }

  private renderEntry(entry: LookEntry, index: number) {
    const parts = entryParts(entry.text);
    return html`
      <div
        class="entry ${index === this.selected ? 'selected' : ''}"
        role="option"
        aria-selected=${index === this.selected}
        title=${entry.text}
        @click=${() => this.select(index)}
        @contextmenu=${(event: MouseEvent) => this.openMenu(event, index)}
      >
        <span class="index">${index + 1}.</span>
        <span class="entry-copy">
          <span class="coords">${parts.dx || '—'}, ${parts.dy || '—'}</span>
          <span class="swatches">
            ${parts.colours.map((colour) => {
              const shown = visibleColour(colour);
              return shown
                ? html`<span class="swatch" style=${'background:' + shown} title=${colour}></span>`
                : html`<span class="swatch unknown" title=${colour}></span>`;
            })}
          </span>
        </span>
      </div>
    `;
  }

  private renderMenu() {
    const menu = this.menu;
    if (menu === null) {
      return nothing;
    }

    return html`
      <div class="scrim" @click=${this.closeMenu} @contextmenu=${(event: Event) => event.preventDefault()}></div>
      <div class="context-menu" style=${`left:${menu.x}px;top:${menu.y}px`}
        role="menu" @click=${(event: Event) => event.stopPropagation()}>
        ${this.valueEditor
          ? html`
            <button type="button" role="menuitem" @click=${() => this.editColumn('dx')}>
              ${t('LookPick.EntryX')}…
            </button>
            <button type="button" role="menuitem" @click=${() => this.editColumn('dy')}>
              ${t('LookPick.EntryY')}…
            </button>
            <button type="button" role="menuitem" @click=${() => this.editColumn('colour')}>
              ${t('LookPick.EntryColour')}…
            </button>
            <button type="button" role="menuitem" @click=${() => this.editColumn('tolerance')}>
              ${t('Editor.ColorTolerance')}…
            </button>
          `
          : html`
            <button type="button" role="menuitem" @click=${() => this.editFromMenu()}>
              ${t('LookPick.Edit')}
            </button>
          `}
        <button type="button" role="menuitem" @click=${() => this.removeFromMenu()}>
          ${t('LookPick.Remove')}
        </button>
      </div>
    `;
  }

  private renderEditor() {
    const editor = this.editor;
    if (editor === null) {
      return nothing;
    }

    return html`
      <div class="sheet" @click=${() => this.editor = null}>
        <div class="editor" role="dialog" aria-modal="true" @click=${(event: Event) => event.stopPropagation()}>
          <h3>${editor.index >= 0 ? t('LookPick.EntryTitle') : t('LookPick.AddTitle')}</h3>
          <p>${t('LookPick.EntryHint')}</p>
          <input
            class="entry-input"
            .value=${editor.text}
            @input=${(event: Event) => this.editText((event.target as HTMLInputElement).value)}
            @keydown=${this.onKeyDown}
          />
          <p class="error">${editor.error}</p>
          <footer>
            <fluent-button appearance="subtle" @click=${() => this.editor = null}>
              ${t('Common.Cancel')}
            </fluent-button>
            <fluent-button appearance="accent" @click=${this.save}>
              ${t('Common.Ok')}
            </fluent-button>
          </footer>
        </div>
      </div>
    `;
  }

  private select(index: number): void {
    this.dispatchEvent(new CustomEvent('look-select', {
      detail: { index },
      bubbles: true,
      composed: true,
    }));
  }

  private onListClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.select(-1);
    }
  }

  private openMenu(event: MouseEvent, index: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.select(index);
    const x = Math.min(event.clientX, window.innerWidth - 160);
    const y = Math.min(event.clientY, window.innerHeight - (this.valueEditor ? 190 : 92));
    this.menu = { x: Math.max(0, x), y: Math.max(0, y), index };
  }

  private closeMenu = (): void => {
    this.menu = null;
  };

  private editFromMenu(): void {
    const menu = this.menu;
    this.menu = null;
    if (menu) {
      this.openEdit(menu.index);
    }
  }

  private editColumn(column: string): void {
    const menu = this.menu;
    this.menu = null;
    if (!menu) {
      return;
    }

    this.dispatchEvent(new CustomEvent('look-edit', {
      detail: { index: menu.index, column },
      bubbles: true,
      composed: true,
    }));
  }

  private removeFromMenu(): void {
    const menu = this.menu;
    this.menu = null;
    if (!menu) {
      return;
    }

    this.dispatchEvent(new CustomEvent('look-remove', {
      detail: { index: menu.index },
      bubbles: true,
      composed: true,
    }));
  }

  private openAdd(): void {
    if (this.valueEditor) {
      this.dispatchEvent(new CustomEvent('look-add', { bubbles: true, composed: true }));
      return;
    }

    this.openEditor({ index: -1, text: '', error: '' });
  }

  private openEdit(index: number): void {
    this.openEditor({ index, text: this.entries[index]?.text ?? '', error: '' });
  }

  private openEditor(editor: EntryEditor): void {
    this.editor = editor;
    void this.updateComplete.then(() => {
      const input = this.renderRoot.querySelector<HTMLInputElement>('input.entry-input');
      input?.focus();
      input?.select();
    });
  }

  private editText(text: string): void {
    if (this.editor) {
      this.editor = { ...this.editor, text, error: '' };
    }
  }

  private save(): void {
    const editor = this.editor;
    if (editor === null) {
      return;
    }

    const text = editor.text.trim();
    const error = this.validate(text);
    if (error.length > 0) {
      this.editor = { ...editor, error };
      return;
    }

    this.dispatchEvent(new CustomEvent('look-save', {
      detail: { index: editor.index, text },
      bubbles: true,
      composed: true,
    }));
    this.editor = null;
  }

  private validate(text: string): string {
    const parts = entryParts(text);
    const colours = parts.colours;
    if (parts.dx.length === 0 || parts.dy.length === 0 || colours.length === 0
        || !colours.every((colour) => /^#[0-9a-f]{6}$/i.test(colour))) {
      return t('LookPick.EntryBad');
    }

    return '';
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      this.save();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.editor = null;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-look-entries': WgLookEntries;
  }
}