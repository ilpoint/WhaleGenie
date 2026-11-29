export interface LookKeyHost {
  selected(): number;
  clearSelection(): void;
  cancel(): void;
  confirm(): void;
  editingRow(): boolean;
}

/** Escape clears the picked row before it closes; Enter takes the point or rows. */
export function handleLookKey(host: LookKeyHost, event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    if (host.selected() >= 0) {
      host.clearSelection();
    } else {
      host.cancel();
    }
    return;
  }

  if (event.key !== 'Enter'
      || event.target instanceof HTMLInputElement
      || event.target instanceof HTMLTextAreaElement
      || event.target instanceof HTMLButtonElement
      || host.editingRow()) {
    return;
  }

  event.preventDefault();
  host.confirm();
}