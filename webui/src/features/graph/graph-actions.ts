import type { ActionDisplayEntry } from '../../shared/bridge/generated/types.js';

/**
 * The names the palette and the node titles show. The host owns the words; this only looks them up,
 * and a key it does not know keeps showing the key rather than an empty box.
 */
export class ActionNames {
  private readonly byKey = new Map<string, ActionDisplayEntry>();

  constructor(entries: readonly ActionDisplayEntry[] = []) {
    for (const entry of entries) {
      this.byKey.set(entry.key, entry);
    }
  }

  nameOf(key: string): string {
    const name = this.byKey.get(key)?.name ?? '';
    return name.length > 0 ? name : key;
  }

  groupOf(key: string): string {
    return this.byKey.get(key)?.group ?? '';
  }

  /** Whether a search box's text finds this action, by its name or by its key. */
  matches(key: string, needle: string): boolean {
    const lowered = needle.trim().toLowerCase();
    if (lowered.length === 0) {
      return true;
    }

    return key.toLowerCase().includes(lowered) || this.nameOf(key).toLowerCase().includes(lowered);
  }
}
