/** Whether the key belongs to a text field, which keeps its own keys and its own undo. */
export function isEditable(event: Event): boolean {
  const path = event.composedPath();
  for (const entry of path) {
    if (!(entry instanceof Element)) {
      continue;
    }

    const tag = entry.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      return true;
    }

    if (entry instanceof HTMLElement && entry.isContentEditable) {
      return true;
    }
  }

  return false;
}
