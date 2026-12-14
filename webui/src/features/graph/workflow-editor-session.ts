import { bridgeErrorCode } from '../../shared/errors.js';
import type { BridgeMethod } from '../../shared/bridge/generated/methods.js';
import type { GraphBridge, GraphSnapshot } from './graph-bridge.js';
import type { GraphDocument } from './graph-model.js';
import { GraphUndoStack } from './graph-undo.js';
import { validateGraph } from './graph-validation.js';
import type { GraphProblem } from './graph-validation-types.js';

/**
 * The editor's document seam: one history, one current document and the problems derived from it.
 * The canvas adapter writes through this object; the page reads the same document and problems.
 */
export class WorkflowEditorSession {
  private readonly history: GraphUndoStack;
  private readonly graphs: GraphBridge | undefined;
  private readonly host: ((method: BridgeMethod, params?: unknown) => Promise<unknown>) | undefined;
  private macro = '';
  private packagePath = '';
  private edited = false;
  private pending: ReturnType<typeof setTimeout> | null = null;
  private selectedId: string | null = null;

  constructor(initial: GraphDocument, graphs?: GraphBridge,
    host?: (method: BridgeMethod, params?: unknown) => Promise<unknown>) {
    this.history = new GraphUndoStack(initial);
    this.graphs = graphs;
    this.host = host;
  }

  /** Replaces the whole document and clears the history; used when another file is opened. */
  load(document: GraphDocument): void {
    this.history.replace(document);
    this.edited = false;
  }

  get locator(): string {
    return this.packagePath.length > 0 ? this.packagePath : this.macro;
  }

  get dirty(): boolean {
    return this.edited;
  }

  get macroName(): string {
    return this.macro;
  }

  /** Remembers where a snapshot says the document lives. */
  adopt(snapshot: GraphSnapshot): void {
    this.macro = snapshot.macro;
    this.packagePath = snapshot.packagePath;
    this.edited = false;
  }

  /** Tells the host a moment later that the document changed. */
  pushHost(document: GraphDocument): void {
    this.edited = true;
    if (this.pending !== null) {
      clearTimeout(this.pending);
    }

    this.pending = setTimeout(() => {
      this.pending = null;
      void this.graphs?.current(document).catch(() => {
        // The next change tries again; the page keeps its own record of what is unsaved.
      });
    }, 400);
  }

  markSaved(): void {
    this.edited = false;
  }

  markEdited(): void {
    this.edited = true;
  }

  rename(macro: string): void {
    this.macro = macro;
  }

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

      const picked = await this.askWhere();
      if (picked !== null) {
        await this.write(document, picked);
      }
    }
  }

  private async write(document: GraphDocument, locator: string): Promise<void> {
    if (!this.graphs) {
      return;
    }

    const saved = await this.graphs.saveMacro(document, locator);
    this.macro = saved.macro;
    this.packagePath = saved.path;
    this.edited = false;
  }

  private async askWhere(): Promise<string | null> {
    if (!this.host) {
      return null;
    }

    const picked = await this.host('dialog.pickSavePackage', {}) as string | null;
    return picked === null || picked.length === 0 ? null : picked;
  }

  get document(): GraphDocument {
    return this.history.document;
  }

  get canUndo(): boolean {
    return this.history.canUndo;
  }

  get canRedo(): boolean {
    return this.history.canRedo;
  }

  get problems(): GraphProblem[] {
    return validateGraph(this.history.document);
  }

  get selected(): string | null {
    return this.selectedId;
  }

  select(flowId: string | null): void {
    this.selectedId = flowId;
  }

  /** An edit that starts a new undo step. */
  push(next: GraphDocument): void {
    this.history.push(next);
  }

  /** A change inside one gesture; the gesture's first change already opened the step. */
  replace(next: GraphDocument): void {
    this.history.replace(next);
  }

  undo(): GraphDocument | null {
    return this.history.undo();
  }

  redo(): GraphDocument | null {
    return this.history.redo();
  }
}
