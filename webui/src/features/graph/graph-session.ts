import { bridgeErrorCode } from '../../shared/errors.js';
import type { BridgeMethod } from '../../shared/bridge/generated/methods.js';
import type { GraphBridge, GraphSnapshot } from './graph-bridge.js';
import type { GraphDocument } from './graph-model.js';

/** A call to the host that is not one of the graph commands: the file dialog. */
export type HostCall = (method: BridgeMethod, params?: unknown) => Promise<unknown>;

/**
 * Where the page's document lives and how it gets written back. The host decides whether a macro
 * has a package to go into; one that has none is asked for a path here instead of being refused,
 * and a dismissed dialog writes nothing.
 */
export class GraphSession {
  private macro = '';
  private packagePath = '';
  private edited = false;
  private pending: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly graphs: GraphBridge, private readonly host: HostCall) {}

  /** The package the macro came from, or its name in the open project; empty while it has neither. */
  get locator(): string {
    return this.packagePath.length > 0 ? this.packagePath : this.macro;
  }

  /** Whether the page holds changes the host has not written. */
  get dirty(): boolean {
    return this.edited;
  }

  /** The macro this document edits, or empty for a loose graph file. */
  get macroName(): string {
    return this.macro;
  }

  /** Remembers where a snapshot says the document lives. */
  adopt(snapshot: GraphSnapshot): void {
    this.macro = snapshot.macro;
    this.packagePath = snapshot.packagePath;
    this.edited = false;
  }

  /**
   * The page changed something: tell the host a moment later, so a burst of edits is one message
   * and the host's copy follows the canvas without every step crossing the bridge.
   */
  push(document: GraphDocument): void {
    this.edited = true;
    if (this.pending !== null) {
      clearTimeout(this.pending);
    }

    this.pending = setTimeout(() => {
      this.pending = null;
      void this.graphs.current(document).catch(() => {
        // The next change tries again; the page keeps its own record of what is unsaved.
      });
    }, 400);
  }

  /** What the page showed is written; nothing is left to lose. */
  markSaved(): void {
    this.edited = false;
  }

  /**
   * The inspector changed a setting of the workflow. The host holds that change until the workflow
   * is saved, as it holds the graph, so the page has unsaved work without a document to push.
   */
  markEdited(): void {
    this.edited = true;
  }

  /** The host renamed the workflow: the page keeps its document and is called by the new name. */
  rename(macro: string): void {
    this.macro = macro;
  }

  /** Writes the graph back to the macro it came from, asking where it goes when there is nowhere yet. */
  async saveMacro(document: GraphDocument): Promise<void> {
    const locator = this.locator;
    if (locator.length === 0) {
      const picked = await this.askWhere();
      if (picked !== null) {
        await this.write(document, picked);
      }
      return;
    }

    try {
      await this.write(document, locator);
    } catch (error) {
      if (bridgeErrorCode(error) !== 'NeedsPath') {
        throw error;
      }

      // A project that was never saved has no path for its macros either: ask, then try again.
      const picked = await this.askWhere();
      if (picked !== null) {
        await this.write(document, picked);
      }
    }
  }

  private async write(document: GraphDocument, locator: string): Promise<void> {
    const saved = await this.graphs.saveMacro(document, locator);
    this.macro = saved.macro;
    this.packagePath = saved.path;
    this.edited = false;
  }

  private async askWhere(): Promise<string | null> {
    const picked = await this.host('dialog.pickSavePackage', {}) as string | null;
    return picked === null || picked.length === 0 ? null : picked;
  }
}
