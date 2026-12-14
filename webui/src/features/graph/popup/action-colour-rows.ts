import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { EditorActionField } from './popup-types.js';
import { icon } from '../../../shared/icons.js';
import { t } from '../../../shared/strings/strings.js';
import { popup as editor } from './popup-store.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import './value-field.js';

/** A colour list edited as one line, with the picked colours previewed underneath. */
@customElement('wg-colour-rows')
export class WgColourRows extends LitElement {
  @property({ attribute: false })
  public field!: EditorActionField;

  static styles = [editorBase, css`
    :host { display: grid; gap: var(--spacingVerticalS); min-width: 0; }
    .colour-line { display: flex; align-items: center; gap: var(--spacingHorizontalXS); }
    .colour-line wg-value-field { flex: 1; min-width: 0; }
    .colour-pick { width: var(--editor-control-height); min-width: var(--editor-control-height); height: var(--editor-control-height); padding: 0; }
    .colour-pick svg { width: 15px; height: 15px; }
    .colour-swatches { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--spacingHorizontalS); min-height: 24px; }
    .colour-swatch { display: grid; gap: 2px; justify-items: center; padding: 3px; border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusSmall); background: var(--colorNeutralBackground1); }
    .colour-swatch-head { display: flex; align-items: center; gap: 2px; }
    .colour-swatch .swatch { width: 42px; height: 22px; border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: 3px; }
    .colour-swatch .swatch-remove { width: 18px; min-width: 18px; height: 22px; min-height: 22px; padding: 0; border: 0; background: transparent; color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase200); line-height: 1; cursor: pointer; }
    .colour-swatch .swatch-remove:hover { background: var(--colorNeutralBackground1Hover); color: var(--colorNeutralForeground1); }
    .swatch-tolerance { display: flex; align-items: center; gap: 2px; width: 66px; color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); }
    .swatch-tolerance input { flex: 1; width: 0; min-width: 0; min-height: 22px; height: 22px; padding: 0 2px; font-size: var(--fontSizeBase100); text-align: center; }
    .swatch-tolerance span { flex: none; }
    .colour-empty { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); }
  `];

  private get stepId(): string {
    return editor.get().actionForm?.stepId ?? '';
  }

  render() {
    const field = this.field;
    return html`
      <div class="colour-line">
        <wg-value-field .stepId=${this.stepId} .parameter=${field} .showSwatch=${false}></wg-value-field>
        <button class="chip colour-pick" type="button"
          title=${t('Editor.PickColor')} aria-label=${t('Editor.PickColor')}
          @click=${() => void editor.action.pickAction(field.name, 'color')}>
          ${icon('pipette')}
        </button>
      </div>
      <div class="colour-swatches" aria-live="polite">
        ${field.colours.length === 0
          ? html`<span class="colour-empty">${t('Add.ColourSwatchEmpty')}</span>`
          : field.colours.map((row, index) => html`
            <span class="colour-swatch">
              <span class="colour-swatch-head">
                <span class="swatch" style=${'background:' + this.safeColour(row.colour)}
                  title=${row.colour}></span>
                <button class="swatch-remove" type="button"
                  title=${t('Add.ColourSwatchRemove')} aria-label=${t('Add.ColourSwatchRemove')}
                  @click=${() => void editor.action.removeActionRow(field.name, index)}>×</button>
              </span>
              <label class="swatch-tolerance" title=${t('Add.ColourSwatchTolerance')}>
                <input type="number" min="0" max="100" step="1"
                  .value=${row.tolerance}
                  placeholder=${t('Add.ColourSwatchDefault')}
                  aria-label=${t('Add.ColourSwatchTolerance')}
                  @change=${(event: Event) => void editor.action.patchActionRow(
                    field.name, index, 'tolerance', (event.target as HTMLInputElement).value)} />
                <span>%</span>
              </label>
            </span>
          `)}
      </div>
    `;
  }

  private safeColour(value: string): string {
    return /^#[0-9a-f]{6}$/i.test(value) ? value : 'transparent';
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-colour-rows': WgColourRows;
  }
}