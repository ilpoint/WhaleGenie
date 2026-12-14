import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../../shared/strings/strings.js';
import { popup as editor } from './popup-store.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import type { EditorActionField, EditorActionForm, EditorActionRow } from './popup-types.js';

type PickerKind = 'window' | 'region' | 'point';
interface PickerEntry { field: EditorActionField; mode: string; kind: PickerKind }

/** The three picker shortcuts at the top of the Inspector's common page. */
@customElement('wg-inspector-picker-strip')
export class WgInspectorPickerStrip extends LitElement {
  @property({ attribute: false })
  public form: EditorActionForm | null = null;

  @property({ attribute: false })
  public locked: ReadonlySet<string> = new Set();

  static styles = [editorBase, css`
    :host { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--spacingHorizontalS); }
    .card { display: grid; gap: var(--spacingVerticalXS); padding: var(--spacingVerticalS); border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground2); min-width: 0; }
    .preview { height: 44px; border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusSmall); background: var(--colorNeutralBackground3); position: relative; overflow: hidden; }
    .preview.window::before { content: ''; position: absolute; left: 8px; top: 7px; width: 42px; height: 24px; border: var(--strokeWidthThin) solid var(--colorBrandStroke1); background: var(--colorNeutralBackground1); }
    .preview.window::after { content: ''; position: absolute; left: 14px; top: 13px; width: 22px; height: 3px; background: var(--colorNeutralStroke1); box-shadow: 0 6px 0 var(--colorNeutralStroke1), 0 12px 0 var(--colorNeutralStroke1); }
    .preview.region { background: repeating-linear-gradient(0deg, var(--colorNeutralStroke3) 0 1px, transparent 1px 5px), var(--colorNeutralBackground3); }
    .preview.region::after { content: ''; position: absolute; left: 9px; top: 8px; right: 9px; bottom: 8px; border: 1px dashed var(--colorBrandStroke1); }
    .preview.point::before, .preview.point::after { content: ''; position: absolute; left: 50%; top: 50%; background: var(--colorBrandStroke1); transform: translate(-50%, -50%); }
    .preview.point::before { width: 1px; height: 32px; }
    .preview.point::after { width: 32px; height: 1px; }
    .title { color: var(--colorNeutralForeground1); font-size: var(--fontSizeBase200); font-weight: var(--fontWeightSemibold); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .value { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); min-height: 2.8em; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    button { justify-self: start; }
  `];

  render() {
    const entries = this.entries();
    if (entries.length === 0) {
      return nothing;
    }

    return entries.map((entry) => html`
      <div class="card">
        <div class=${'preview ' + entry.kind}></div>
        <span class="title">${entry.field.label}</span>
        <span class="value">${this.summary(entry)}</span>
        ${entry.mode.length > 0
          ? html`<button class="chip" type="button" @click=${() => void editor.action.pickAction(entry.field.name, entry.mode)}>${this.action(entry.kind)}</button>`
          : nothing}
      </div>
    `);
  }

  private entries(): PickerEntry[] {
    if (!this.form) {
      return [];
    }

    const found = new Map<PickerKind, PickerEntry>();
    for (const row of [...this.form.rows, ...this.form.advancedRows] as EditorActionRow[]) {
      for (const field of row.cells) {
        if (this.locked.has(field.name)) {
          continue;
        }

        const kind = this.kind(field);
        if (!kind || found.has(kind)) {
          continue;
        }

        const fallback = kind === 'window' ? 'window' : kind === 'region' ? 'region' : '';
        found.set(kind, { field, kind, mode: row.picker?.mode || fallback });
      }
    }

    return [...found.values()];
  }

  private kind(field: EditorActionField): PickerKind | null {
    if (field.isWindow || field.isWindowRule) {
      return 'window';
    }

    if (field.isRegionList) {
      return 'region';
    }

    return field.isPoint ? 'point' : null;
  }

  private summary(entry: PickerEntry): string {
    const field = entry.field;
    if (entry.kind === 'window') {
      return field.windowRuleSummary || field.windowPreview?.summary || field.display || field.value;
    }

    if (entry.kind === 'region') {
      const first = field.regions[0];
      return first ? [first.x.text, first.y.text, first.width.text, first.height.text].filter((part) => part.length > 0).join(', ') : '';
    }

    return field.display || field.value;
  }

  private action(kind: PickerKind): string {
    return kind === 'window' ? t('Add.PickWindow')
      : kind === 'region' ? t('Add.PickRegion') : t('Add.Inspector.PickPoint');
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-inspector-picker-strip': WgInspectorPickerStrip;
  }
}
