import { bridge } from '../../../shared/bridge/bridge.js';
import type { BridgeMethod } from '../../../shared/bridge/protocol.js';
import { describeError } from '../../../shared/errors.js';
import type {
  EditorActionCommand,
  EditorActionForm,
  EditorCatalogue,
  EditorTrialResult,
  EditorValueSnapshot,
  PopupDraft,
  PopupFeed,
} from './popup-types.js';

/** What the popup draws: the draft form, the value window, the trial picture and their errors. */
export interface PopupState {
  actionForm: EditorActionForm | null;
  actionPage: string;
  actionError: string;
  trial: EditorTrialResult | null;
  valueEditor: EditorValueSnapshot | null;
  valueError: string;
  catalogue: EditorCatalogue | null;
  /** The parameters the document's data edges fed into the node when its draft opened. */
  opened: string[];
  /** Where each parameter's value comes from in this draft: the document's links and the chosen ones. */
  feeds: PopupFeed[];
  /** The parameters the node turns an input pin on for in this draft. */
  pins: string[];
  /** The upstream results each parameter could take, by parameter name. */
  sources: Record<string, PopupFeed[]>;
}

/** A method the host has not registered yet answers nothing; that is a failed command, not a crash. */
export function isAnswer<T>(answer: T | null | undefined): answer is T {
  return answer !== null && answer !== undefined && typeof answer === 'object';
}

/**
 * The popup's one mutable state box plus the bridge helpers every command family shares.
 *
 * Draft edits run through one serial queue: answers then arrive in the order the person made the
 * edits, so a slow earlier answer cannot overwrite a later form; a failed command settles and
 * lets the ones behind it run. A picker that keeps a modal open stays out of the queue, because
 * the value editor behind the same modal has to edit the draft while the picker is waiting.
 */
export class PopupCore {
  readonly state: PopupState = {
    actionForm: null,
    actionPage: '',
    actionError: '',
    trial: null,
    valueEditor: null,
    valueError: '',
    catalogue: null,
    opened: [],
    feeds: [],
    pins: [],
    sources: {},
  };

  private readonly listeners = new Set<() => void>();

  private tail: Promise<void> = Promise.resolve();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    listener();
    return () => this.listeners.delete(listener);
  }

  notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** A draft starts from what the graph says about the node: its links, its pins, its choices. */
  beginDraft(draft: PopupDraft): void {
    this.state.opened = draft.feeds.map((feed) => feed.param);
    this.state.feeds = [...draft.feeds];
    this.state.pins = [...draft.pins];
    this.state.sources = { ...draft.sources };
  }

  /** A draft is over, confirmed or dropped: none of its links may colour the next one. */
  endDraft(): void {
    this.state.opened = [];
    this.state.feeds = [];
    this.state.pins = [];
    this.state.sources = {};
  }

  /** Appends one bridge request to the queue and returns its answer. */
  request<T>(method: string, params?: unknown): Promise<T> {
    return this.serial(() => bridge.value.call<T>(method as BridgeMethod, params));
  }

  /** One draft edit answered with the whole form; queued with every other edit. */
  formCall(method: string, params?: unknown): Promise<boolean> {
    return this.serial(async () => {
      try {
        const form = await bridge.value.call<EditorActionForm>(method as BridgeMethod, params);
        return this.applyForm(method, form);
      } catch (error) {
        return this.failAction(error);
      }
    });
  }

  /** The same form answer for a command that must not hold the edit queue. */
  async formCallNow(method: string, params?: unknown): Promise<boolean> {
    try {
      const form = await bridge.value.call<EditorActionForm>(method as BridgeMethod, params);
      return this.applyForm(method, form);
    } catch (error) {
      return this.failAction(error);
    }
  }

  /** One edit through the action command union. */
  actionEdit(command: EditorActionCommand): Promise<boolean> {
    return this.formCall('editor.action', command);
  }

  /** A queued command whose answer the popup does not read; a failure still lands in the banner. */
  plainCall(method: string, params?: unknown): Promise<boolean> {
    return this.serial(async () => {
      try {
        await bridge.value.call(method as BridgeMethod, params);
        this.notify();
        return true;
      } catch (error) {
        return this.failAction(error);
      }
    });
  }

  failAction(error: unknown): boolean {
    this.state.actionError = describeError(error);
    this.notify();
    return false;
  }

  failValue(error: unknown): boolean {
    this.state.valueError = describeError(error);
    this.notify();
    return false;
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const result = this.tail.then(work, work);
    this.tail = result.then(() => undefined, () => undefined);
    return result;
  }

  private applyForm(method: string, form: EditorActionForm | null | undefined): boolean {
    if (!isAnswer(form)) {
      return this.failAction(new Error(`${method} answered nothing`));
    }

    this.state.actionForm = form.open ? form : null;
    this.state.actionPage = form.page;
    this.state.actionError = '';
    this.notify();
    return true;
  }
}
