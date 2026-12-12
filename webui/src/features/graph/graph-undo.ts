import type { GraphDocument } from './graph-model.js';

/** A plain document-level undo stack. View changes (pan, zoom, selection) stay out of it. */
export class GraphUndoStack {
  private readonly past: GraphDocument[] = [];
  private readonly future: GraphDocument[] = [];
  private current: GraphDocument;

  constructor(initial: GraphDocument) {
    this.current = initial;
  }

  get document(): GraphDocument {
    return this.current;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  push(next: GraphDocument): void {
    this.past.push(this.current);
    this.current = next;
    this.future.length = 0;
  }

  /** Replaces the current document without adding a step: one gesture is one undo step. */
  replace(next: GraphDocument): void {
    this.current = next;
  }

  undo(): GraphDocument | null {
    const previous = this.past.pop();
    if (!previous) {
      return null;
    }

    this.future.push(this.current);
    this.current = previous;
    return previous;
  }

  redo(): GraphDocument | null {
    const next = this.future.pop();
    if (!next) {
      return null;
    }

    this.past.push(this.current);
    this.current = next;
    return next;
  }
}
