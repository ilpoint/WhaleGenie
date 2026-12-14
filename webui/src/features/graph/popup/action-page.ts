import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { EditorActionField, EditorActionRow } from './popup-types.js';
import { popup as editor } from './popup-store.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import './action-field.js';
import '../../../shared/hints/info-hint.js';

/** One page of an action form: the rows the C# form laid out, with their block headings. */
@customElement('wg-action-page')
export class WgActionPage extends LitElement {
  @property({ attribute: false })
  public rows: EditorActionRow[] = [];

  /** Parameters whose value a data edge hands in: the form shows where it comes from, not a field. */
  @property({ attribute: false })
  public locked: ReadonlySet<string> = new Set();

  /** One compact field per line, as the Inspector draws them. */
  @property({ type: Boolean, reflect: true })
  public compact = false;

  static styles = [editorBase, css`
    :host { display: grid; gap: var(--spacingVerticalM); }
    :host([compact]) .group { gap: var(--spacingVerticalXS); }
    .row.compact { grid-template-columns: minmax(0, 1fr); max-width: none; }
    .group { display: grid; gap: var(--spacingVerticalS); border-left-width: 3px; border-left-color: var(--editor-brand-line); }
    .group-title { display: flex; align-items: center; gap: var(--spacingHorizontalS); color: var(--colorNeutralForeground1); font-weight: var(--fontWeightSemibold); }
    .group-title .index { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 4px; border: var(--strokeWidthThin) solid var(--editor-brand-line); border-radius: var(--borderRadiusSmall); background: var(--editor-brand-soft); color: var(--editor-brand-ink); font-family: var(--fontFamilyMonospace); font-size: var(--fontSizeBase100); }
    .row { display: grid; gap: var(--spacingHorizontalS); align-items: start; min-width: 0; }
    .row.one { grid-template-columns: minmax(0, 760px); max-width: 760px; }
    .row.one.full { grid-template-columns: minmax(0, 1fr); max-width: none; }
    .row.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .row.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .row.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  `];

  render() {
    return this.groups().map((rows) => {
      const shown = rows.filter((row) => row.cells.some((cell) => !this.locked.has(cell.name)));
      if (shown.length === 0) {
        return nothing;
      }

      const first = rows[0]!;
      return html`
        <section class="group surface-card">
          ${first.groupTitle
            ? html`<div class="group-title">
                <span class="index">${first.groupIndex}</span>
                <span>${first.groupTitle}</span>
                ${first.groupHint
                  ? html`<wg-info-hint .text=${first.groupHint} .label=${first.groupTitle}></wg-info-hint>`
                  : nothing}
              </div>`
            : nothing}
          ${shown.map((row) => this.renderRow(row))}
        </section>
      `;
    });
  }

  private groups(): EditorActionRow[][] {
    const groups: EditorActionRow[][] = [];
    for (const row of this.rows) {
      if (groups.length === 0 || row.isGroupStart) {
        groups.push([]);
      }

      groups[groups.length - 1]!.push(row);
    }

    return groups;
  }

  private renderRow(row: EditorActionRow) {
    const cells = row.cells.filter((cell) => !this.locked.has(cell.name));
    const first = row.cells[0];
    return html`
      <div class=${'row ' + (this.compact ? 'compact' : this.columns(cells))
          + (this.isTableRow(cells) ? ' full' : '')}>
        ${cells.map((cell) => html`<wg-action-field .field=${cell} .compact=${this.compact}></wg-action-field>`)}
      </div>
      ${row.picker && first && !this.locked.has(first.name)
        ? html`<button class="chip" type="button" title=${row.picker.hint}
            @click=${() => void this.pick(row)}>${row.picker.label}</button>`
        : nothing}
    `;
  }

  private columns(cells: readonly EditorActionField[]): string {
    return cells.length >= 4 ? 'four' : cells.length === 3 ? 'three' : cells.length === 2 ? 'two' : 'one';
  }

  private isTableRow(cells: readonly EditorActionField[]): boolean {
    if (cells.length !== 1) {
      return false;
    }

    const cell = cells[0]!;
    return cell.isRegionList || cell.isImageList || cell.isColourPoints
      || cell.isColourRows || cell.isKeySequence || cell.isNarrow;
  }

  private pick(row: EditorActionRow): void {
    const name = row.cells[0]?.name;
    if (!name || !row.picker) {
      return;
    }

    void editor.action.pickAction(name, row.picker.mode);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-action-page': WgActionPage;
  }
}
