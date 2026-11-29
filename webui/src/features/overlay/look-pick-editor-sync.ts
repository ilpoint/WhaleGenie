import type { LookPickRequest } from '../../shared/bridge/generated/types.js';
import { editor } from '../editor/index.js';
import { entryAt } from './look-pick-model.js';
import type { LookEntry } from './look-pick-types.js';
import { lookTextsFromForm, openLookCell } from './look-pick-form.js';

export interface LookEditorHost {
  request(): LookPickRequest | null;
  entries(): LookEntry[];
  selected(): number;
  setEntries(entries: LookEntry[], selected: number): void;
  draw(): void;
}

/** Keeps the picker's screen rows aligned with the action draft only when the shared value editor
 * has finished editing a cell. Gestures never rewrite the draft row by row. */
export class LookEditorSync {
  private wasOpen = false;

  constructor(private readonly host: LookEditorHost) {}

  update(): void {
    const open = editor.get().valueEditor !== null;
    if (this.wasOpen && !open) {
      this.syncFromForm();
    }
    this.wasOpen = open;
  }

  add = (): void => {
    const request = this.host.request();
    if (request === null) {
      return;
    }

    const entries = [...this.host.entries(), entryAt('', request.view)];
    this.host.setEntries(entries, entries.length - 1);
    this.host.draw();
    void openLookCell(entries, entries.length - 1, 'dx');
  };

  edit = (event: CustomEvent<{ index: number; column: string }>): void => {
    void openLookCell(this.host.entries(), event.detail.index, event.detail.column);
  };

  private syncFromForm = (): void => {
    const request = this.host.request();
    const texts = lookTextsFromForm();
    if (request === null || texts === null) {
      return;
    }

    const current = this.host.entries().map((entry) => entry.text);
    if (current.length === texts.length
        && texts.every((text, index) => text === current[index])) {
      return;
    }

    const entries = texts.map((text) => entryAt(text, request.view));
    const selected = this.host.selected() >= entries.length ? -1 : this.host.selected();
    this.host.setEntries(entries, selected);
    this.host.draw();
  };
}