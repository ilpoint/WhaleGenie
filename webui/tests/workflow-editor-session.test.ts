import { describe, expect, it } from 'vitest';
import { parseGraph, type GraphDocument } from '../src/features/graph/graph-model.js';
import { WorkflowEditorSession } from '../src/features/graph/workflow-editor-session.js';

function document(): GraphDocument {
  return parseGraph({ entry: 'a', nodes: [{ id: 'a', type: 'control.delay' }], edges: [] });
}

describe('the workflow editor session', () => {
  it('owns the document, its history and its derived problems', () => {
    const session = new WorkflowEditorSession(document());

    expect(session.document.entry).toBe('a');
    expect(session.problems).toEqual([]);
    expect(session.canUndo).toBe(false);
    expect(session.canRedo).toBe(false);
  });

  it('pushes one document as one undo step and restores it on undo and redo', () => {
    const session = new WorkflowEditorSession(document());
    const next = structuredClone(session.document);
    next.entry = '';

    session.push(next);
    expect(session.document.entry).toBe('');
    expect(session.problems.map((problem) => problem.code)).toContain('EntryMissing');
    expect(session.undo()?.entry).toBe('a');
    expect(session.document.entry).toBe('a');
    expect(session.redo()?.entry).toBe('');
  });

  it('replaces the current step without adding a second one', () => {
    const session = new WorkflowEditorSession(document());
    const next = structuredClone(session.document);
    next.entry = '';
    session.push(next);
    const gesture = structuredClone(next);
    gesture.nodes[0]!.x = 40;
    session.replace(gesture);

    expect(session.undo()?.entry).toBe('a');
    expect(session.canUndo).toBe(false);
    expect(session.canRedo).toBe(true);
  });
});
