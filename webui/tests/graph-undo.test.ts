import { describe, expect, it } from 'vitest';
import { GraphUndoStack } from '../src/features/graph/graph-undo.js';
import type { GraphDocument } from '../src/features/graph/graph-model.js';

function document(entry: string): GraphDocument {
  return {
    entry,
    nodes: entry.length === 0
      ? []
      : [{ id: entry, type: 'control.delay', title: '', x: 0, y: 0, params: {}, meta: {}, pins: [], lists: {} }],
    edges: [],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

describe('graph undo stack', () => {
  it('walks back and forward through the documents it was given', () => {
    const stack = new GraphUndoStack(document('a'));
    stack.push(document('b'));

    expect(stack.canUndo).toBe(true);
    expect(stack.undo()?.entry).toBe('a');
    expect(stack.canRedo).toBe(true);
    expect(stack.redo()?.entry).toBe('b');
    expect(stack.canRedo).toBe(false);
  });

  it('forgets the future once a new document is pushed', () => {
    const stack = new GraphUndoStack(document('a'));
    stack.push(document('b'));
    stack.undo();
    stack.push(document('c'));

    expect(stack.canRedo).toBe(false);
    expect(stack.document.entry).toBe('c');
  });

  it('replaces the current document without adding a step', () => {
    const stack = new GraphUndoStack(document('a'));
    stack.push(document('b'));
    stack.replace(document('c'));

    expect(stack.document.entry).toBe('c');
    expect(stack.undo()?.entry).toBe('a');
    expect(stack.canUndo).toBe(false);
  });

  it('answers null when there is nothing to undo or redo', () => {
    const stack = new GraphUndoStack(document('a'));

    expect(stack.undo()).toBeNull();
    expect(stack.redo()).toBeNull();
  });
});
