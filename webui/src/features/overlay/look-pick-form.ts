import type {
  EditorActionFieldSnapshot,
  EditorColourPointRowSnapshot,
} from '../../shared/bridge/generated/types.js';
import { editor } from '../editor/index.js';
import { isWorkbench } from '../../shared/window/window-kind.js';
import { entryParts, entryText, type LookEntry } from './look-pick-types.js';

/** True only where the action draft and the shared value editor are on the same page. */
export function canUseValueEditor(): boolean {
  return isWorkbench() && editor.get().actionForm !== null;
}

function pointsField(): EditorActionFieldSnapshot | null {
  const form = editor.get().actionForm;
  if (form === null) {
    return null;
  }

  return [...form.rows, ...form.advancedRows]
    .flatMap((row) => row.cells)
    .find((cell) => cell.name === 'points') ?? null;
}

export function lookTextsFromForm(): string[] | null {
  const field = pointsField();
  return field === null ? null : field.colourPoints.map(rowText);
}

function rowText(row: EditorColourPointRowSnapshot): string {
  return entryText({
    dx: row.dx,
    dy: row.dy,
    colours: row.colour.split('|').map((token) => token.trim()).filter(Boolean),
    mustNot: row.mustNot,
    tolerance: row.tolerance,
  });
}

/**
 * Makes the draft rows say what the picker is showing. The picker keeps its own screen model for
 * gestures; this is the one point where it hands that model to the action draft, so the shared
 * value editor can edit the same rows.
 */
export async function syncLookForm(entries: LookEntry[]): Promise<void> {
  if (!canUseValueEditor()) {
    return;
  }

  let field = pointsField();
  if (field === null) {
    return;
  }

  while (field !== null && field.colourPoints.length < entries.length) {
    await editor.action.addActionRow('points');
    field = pointsField();
  }

  while (field !== null && field.colourPoints.length > entries.length) {
    await editor.action.removeActionRow('points', field.colourPoints.length - 1);
    field = pointsField();
  }

  const settled = field;
  if (settled === null) {
    return;
  }

  for (let index = 0; index < entries.length; index++) {
    const row = settled.colourPoints[index];
    if (row === undefined) {
      break;
    }

    await syncRow(index, row, entryParts(entries[index]?.text ?? ''));
  }
}

async function syncRow(index: number, row: EditorColourPointRowSnapshot,
  parts: ReturnType<typeof entryParts>): Promise<void> {
  const colour = parts.colours.join('|');
  if (row.dx !== parts.dx) {
    await editor.action.patchActionRow('points', index, 'dx', parts.dx);
  }
  if (row.dy !== parts.dy) {
    await editor.action.patchActionRow('points', index, 'dy', parts.dy);
  }
  if (row.colour !== colour) {
    await editor.action.patchActionRow('points', index, 'colour', colour);
  }
  if (row.mustNot !== parts.mustNot) {
    await editor.action.patchActionRow('points', index, 'mustNot',
      parts.mustNot ? 'true' : 'false');
  }
  if (row.tolerance !== parts.tolerance) {
    await editor.action.patchActionRow('points', index, 'tolerance', parts.tolerance);
  }
}

/** Opens the ordinary value window for one cell of a point row. */
export async function openLookCell(entries: LookEntry[], index: number, column: string):
  Promise<void> {
  if (!canUseValueEditor()) {
    return;
  }

  await syncLookForm(entries);
  const stepId = editor.get().actionForm?.stepId ?? '';
  if (stepId.length > 0) {
    await editor.value.openRowValue(stepId, 'points', index, column);
  }
}