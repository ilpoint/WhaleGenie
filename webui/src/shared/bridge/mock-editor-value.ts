import type { EditorValueOutcome, EditorValueSnapshot } from './generated/types.js';

const refusal = (message: string, code = 'BadArgument'): Error =>
  Object.assign(new Error(message), { code });

/** The value window over the draft: a small snapshot, and an outcome that closes it. */
export function handleValue(params: Record<string, unknown>): EditorValueSnapshot | EditorValueOutcome {
  const kind = String(params['kind'] ?? '');
  const snapshot = valueSnapshot(String(params['parameter'] ?? ''));
  if (kind === 'confirm') {
    return { closed: true, applied: true, snapshot };
  }

  if (kind === 'cancel') {
    return { closed: true, applied: false, snapshot };
  }

  if (kind === 'open' || kind === 'command') {
    return snapshot;
  }

  throw refusal(`editor.value ${kind}`, 'NoSuchMethod');
}

function valueSnapshot(target: string): EditorValueSnapshot {
  return {
    mode: 'text',
    title: target,
    hint: '',
    target,
    targetLine: '',
    showsBand: false,
    showsFormulaMaterials: false,
    panelSpan: 1,
    isTextMode: true,
    isRunMode: false,
    isValueMode: false,
    isNameMode: false,
    recipe: null,
    caret: 0,
    spanEnd: 0,
    caretPath: [],
    caretAfter: false,
    selectedPath: null,
    isValueEmpty: true,
    emptyBandHint: '',
    structureHint: '',
    text: '',
    note: '',
    noteIsProblem: false,
    saying: '',
    reads: false,
    hasSaying: false,
    canConfirm: true,
    canUndo: false,
    canRedo: false,
    canClear: false,
    textBody: '',
    isTypingNumber: false,
    typingText: '',
    typingPlaceholder: '',
    canInsertTyped: false,
    typingNote: '',
    hasTypingNote: false,
    functionQuery: '',
    selectedFunctionGroup: null,
    isAllFunctions: true,
    hasChosenFunction: false,
    hasChosenVariable: false,
    allowNewName: false,
    newName: '',
    canCreateName: false,
    newNameLine: '',
    operators: [],
    values: [],
    functionGroups: [],
    functions: [],
    wall: {
      filters: [],
      selectedFilter: '',
      search: '',
      looking: '',
      details: '',
      isEmpty: true,
      shown: [],
    },
  };
}
