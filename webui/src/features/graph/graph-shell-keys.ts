import { isEditable } from './graph-editable.js';
import type { ToolbarCommand } from './graph-toolbar.js';

/**
 * The command a key press asks for, or null when the page has none for it. A text field keeps its
 * own copy, cut, paste and undo, so a press that belongs to one is left alone.
 */
export function keyCommand(event: KeyboardEvent): ToolbarCommand | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || isEditable(event)) {
    return null;
  }

  switch (event.key.toLowerCase()) {
    case 'z':
      return event.shiftKey ? 'redo' : 'undo';
    case 'y':
      return 'redo';
    case 's':
      return 'save';
    case 'c':
      return 'copy';
    case 'x':
      return 'cut';
    case 'v':
      return 'paste';
    case 'd':
      return 'duplicate';
    default:
      return null;
  }
}
