import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { EditorActionRow } from './popup-types.js';
import { popup as editor } from './popup-store.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import './action-field.js';
import '../../../shared/hints/info-hint.js';

/** One page of an action form: the rows the C# form laid out, with their block headings. */
@customElement('wg-action-page')
export class WgActionPage extends LitElement {
  @property({ attribute: false })
  public rows: EditorActionRow[] = [];

  static styles = [editorBase, css`
    :host { display: grid; gap: var(--spacingVerticalM); }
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
          ${rows.map((row) => this.renderRow(row))}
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
    return html`
      <div class=${'row ' + this.columns(row) + (this.isTableRow(row) ? ' full' : '')}>
        ${row.cells.map((cell) => html`<wg-action-field .field=${cell}></wg-action-field>`)}
      </div>
      ${row.picker
        ? html`<button class="chip" type="button" title=${row.picker.hint}
            @click=${() => void this.pick(row)}>${row.picker.label}</button>`
        : nothing}
    `;
  }

  private columns(row: EditorActionRow): string {
    return row.cells.length >= 4 ? 'four' : row.cells.length === 3 ? 'three' : row.cells.length === 2 ? 'two' : 'one';
  }

  private isTableRow(row: EditorActionRow): boolean {
    if (row.cells.length !== 1) {
      return false;
    }

    const cell = row.cells[0]!;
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
