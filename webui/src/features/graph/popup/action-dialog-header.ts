import { html, nothing, type TemplateResult } from 'lit';
import type { EditorActionForm } from './popup-types.js';
import type { PointerDrag } from '../../../shared/input/pointer-drag.js';
import { icon } from '../../../shared/icons.js';
import { t } from '../../../shared/strings/strings.js';
import { popup as editor } from './popup-store.js';

/** The title bar of the action window; the rest of the dialog scrolls below it. */
export function renderActionDialogHeader(form: EditorActionForm, drag: PointerDrag,
  dialogX: number, dialogY: number): TemplateResult {
  return html`
    <header title=${t('Add.DragHint')}
      @pointerdown=${(event: PointerEvent) => drag.begin(event, dialogX, dialogY)}
      @pointermove=${drag.move}
      @pointerup=${drag.end}
      @pointercancel=${drag.end}>
      <span class="drag-grip" aria-hidden="true">${icon('grip-vertical')}</span>
      <span class="action-mark" aria-hidden="true">${icon(form.isEditing ? 'edit' : 'plus')}</span>
      <div class="heading">
        <span class="eyebrow">${form.isEditing ? t('Add.EditTitle') : t('Add.Title')}</span>
        <div class="title-row">
          <h2 title=${form.name}>${form.name}</h2>
          ${form.description
            ? html`<wg-info-hint .text=${form.description} .label=${form.name}></wg-info-hint>`
            : nothing}
        </div>
      </div>
      <button class="ghost close" type="button" title=${t('Common.Close')}
        @click=${() => void editor.action.cancelAction()}>${icon('close')}</button>
    </header>
  `;
}
