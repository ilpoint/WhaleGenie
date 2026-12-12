import { isAnswer } from './popup-core.js';
import { PopupCore } from './popup-core.js';
import type { PopupState } from './popup-core.js';
import { PopupActionService, PopupStepService, PopupValueService } from './popup-services.js';
import type { EditorCatalogue } from './popup-types.js';

/**
 * The popup's composition root: one state box and the three command families the restored view
 * files call. The graph page owns the document, so nothing here writes a node; confirming a draft
 * hands the node patch back to the caller.
 */
export class PopupStore {
  private readonly core = new PopupCore();

  readonly action = new PopupActionService(this.core);

  readonly value = new PopupValueService(this.core);

  readonly steps = new PopupStepService(this.core, this.action);

  get(): PopupState {
    return this.core.state;
  }

  subscribe(listener: () => void): () => void {
    return this.core.subscribe(listener);
  }

  /** The shared tables the condition editor lists; loaded by whoever opens the popup. */
  async ensureCatalogue(): Promise<boolean> {
    try {
      const catalogue = await this.core.request<EditorCatalogue>('editor.sessionActions');
      if (!isAnswer(catalogue)) {
        return this.core.failAction(new Error('editor.sessionActions answered nothing'));
      }

      this.core.state.catalogue = catalogue;
      this.core.notify();
      return true;
    } catch (error) {
      return this.core.failAction(error);
    }
  }
}

export const popup = new PopupStore();

export type { PopupState };
