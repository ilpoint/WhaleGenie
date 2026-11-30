import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import type { LookPickRequest } from '../../shared/bridge/generated/types.js';
import { t } from '../../shared/strings/strings.js';
import { isWorkbench } from '../../shared/window/window-kind.js';
import type { LookEntry, PickPoint } from './look-pick-types.js';

export interface LookPickTemplate {
  request: LookPickRequest;
  entries: LookEntry[];
  selected: number;
  picked: PickPoint | null;
  readout: string;
  grabbed: boolean;
  zoom: number;
  cancel(): void;
  confirm(): void;
  onKeyDown(event: KeyboardEvent): void;
  onWrapClick(event: Event): void;
  onPointerDown(event: PointerEvent): void;
  onPointerUp(event: PointerEvent): void;
  onPointerCancel(event: PointerEvent): void;
  onPointerMove(event: PointerEvent): void;
  hideLoupe(): void;
  onWheel(event: WheelEvent): void;
  onSelectEntry(event: CustomEvent<{ index: number }>): void;
  onRemoveEntry(event: CustomEvent<{ index: number }>): void;
  onSaveEntry(event: CustomEvent<{ index: number; text: string }>): void;
  onEditEntry(event: CustomEvent<{ index: number; column: string }>): void;
  onAddEntry(): void;
}

export function lookPickTemplate(p: LookPickTemplate): TemplateResult {
  const colours = p.request.mode === 'colours';
  const canConfirm = colours ? p.entries.length > 0 : p.picked !== null;

  return html`
    <div class="overlay" @click=${p.cancel}>
      <div
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="look-title"
        tabindex="-1"
        @click=${(event: Event) => event.stopPropagation()}
        @keydown=${p.onKeyDown}
      >
        <header>
          <div class="head-copy">
            <h2 id="look-title">${colours ? t('LookPick.ColoursTitle') : t('LookPick.OffsetTitle')}</h2>
            <p class="hint">${colours ? t('LookPick.ColoursHint') : t('LookPick.OffsetHint')}</p>
          </div>
        </header>
        <div class="readout" aria-live="polite">${p.readout}</div>
        <div class="body ${colours ? '' : 'offset'}">
          <div class="board-wrap ${p.grabbed ? 'grabbing' : ''}" id="board-wrap"
            data-zoom=${p.zoom} @click=${p.onWrapClick}>
            <canvas
              class="board"
              @pointerdown=${p.onPointerDown}
              @pointerup=${p.onPointerUp}
              @pointercancel=${p.onPointerCancel}
              @pointermove=${p.onPointerMove}
              @pointerleave=${p.hideLoupe}
              @wheel=${p.onWheel}
              @contextmenu=${(event: Event) => event.preventDefault()}
            ></canvas>
            <canvas class="markers" aria-hidden="true"></canvas>
            <canvas class="loupe" width="96" height="96" hidden></canvas>
          </div>
          ${colours ? html`
            <wg-look-entries
              .entries=${p.entries}
              .selected=${p.selected}
              .valueEditor=${isWorkbench()}
              @look-select=${p.onSelectEntry}
              @look-remove=${p.onRemoveEntry}
              @look-save=${p.onSaveEntry}
              @look-edit=${p.onEditEntry}
              @look-add=${p.onAddEntry}
            ></wg-look-entries>
          ` : nothing}
        </div>
        <footer>
          <fluent-button appearance="subtle" @click=${p.cancel}>
            ${t('Common.Cancel')}
          </fluent-button>
          <fluent-button appearance="accent" ?disabled=${!canConfirm} @click=${p.confirm}>
            ${t('Common.Ok')}
          </fluent-button>
        </footer>
      </div>
    </div>
  `;
}