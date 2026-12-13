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

  constructor(initial: GraphDocument) {
    this.history = new GraphUndoStack(initial);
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
