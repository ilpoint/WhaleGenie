import type { ActionDisplayEntry } from '../../shared/bridge/generated/types.js';

/** One row of the action library: the host's words for an action and where the library lists it. */
export type PaletteAction = ActionDisplayEntry;

/** One button of the category rail; `null` is the "all" button. */
export interface PaletteCategory {
  value: string | null;
  label: string;
  short: string;
}

/** One section of the library: a small group of actions under its label. */
export interface PaletteSection {
  label: string;
  rank: number;
  actions: PaletteAction[];
}

/** Which dock of the library is showing: the basic actions, the control flow ones or the Subflows. */
export type PaletteSource = 'basic' | 'flow' | 'subflows';

/**
 * The names and grouping the palette and the node titles show. The host owns the words; this only
 * looks them up, and a key it does not know keeps showing the key rather than an empty box.
 */
export class ActionNames {
  private readonly list: readonly ActionDisplayEntry[];

  private readonly byKey = new Map<string, ActionDisplayEntry>();

  constructor(entries: readonly ActionDisplayEntry[] = []) {
    this.list = entries;
    for (const entry of entries) {
      this.byKey.set(entry.key, entry);
    }
  }

  /** Every row the host sent, in catalogue order. */
  get all(): readonly ActionDisplayEntry[] {
    return this.list;
  }

  entryOf(key: string): ActionDisplayEntry | undefined {
    return this.byKey.get(key);
  }

  nameOf(key: string): string {
    const name = this.byKey.get(key)?.name ?? '';
    return name.length > 0 ? name : key;
  }

  groupOf(key: string): string {
    return this.byKey.get(key)?.group ?? '';
  }

  /** Whether a search box's text finds this action, by its key, name, description or category. */
  matches(key: string, needle: string): boolean {
    const entry = this.byKey.get(key);
    if (!entry) {
      return false;
    }

    return actionAnswers(entry, needle);
  }

  /** The rail: every basic category the catalogue lists, in the order the host ranks them. */
  categories(): PaletteCategory[] {
    const seen = new Map<string, PaletteCategory & { rank: number }>();
    for (const entry of this.list) {
      if (entry.category === 'Control' || seen.has(entry.category)) {
        continue;
      }

      seen.set(entry.category, {
        value: entry.category,
        label: entry.categoryLabel,
        short: entry.categoryShort.length > 0 ? entry.categoryShort : entry.categoryLabel,
        rank: entry.categoryRank,
      });
    }

    return [...seen.values()]
      .sort((left, right) => left.rank - right.rank || left.label.localeCompare(right.label))
      .map(({ value, label, short }) => ({ value, label, short }));
  }
}

/** True when the action card answers the search, including the two-character fallback. */
export function actionAnswers(action: PaletteAction, search: string): boolean {
  const needle = search.trim().toLocaleLowerCase();
  if (needle.length === 0) {
    return true;
  }

  const fields = [action.key, action.name, action.description, action.categoryLabel]
    .map((text) => text.toLocaleLowerCase());
  if (fields.some((text) => text.includes(needle))) {
    return true;
  }

  // A long Chinese phrase no longer appears whole in a renamed action; two-character pieces are
  // the shortest split that still means something (one character matches almost everything).
  if (needle.length < 4) {
    return false;
  }

  for (let at = 0; at < needle.length; at += 2) {
    const piece = needle.slice(at, at + 2);
    if (!fields.some((text) => text.includes(piece))) {
      return false;
    }
  }

  return true;
}

/** The actions a dock and category show; a search opens both action docks into one library. */
export function paletteActions(
  actions: readonly PaletteAction[],
  source: PaletteSource,
  category: string | null,
  search: string,
): PaletteAction[] {
  const everywhere = search.trim().length > 0;
  return actions
    .filter((action) => everywhere
      ? category === null || action.category === category
      : source === 'flow'
        ? action.category === 'Control'
        : action.category !== 'Control' && (category === null || action.category === category))
    .filter((action) => actionAnswers(action, search))
    .sort((left, right) => left.category.localeCompare(right.category)
      || left.groupRank - right.groupRank
      || left.name.localeCompare(right.name));
}

/** One section per small group, in the order the catalogue ranks them. */
export function actionSections(actions: readonly PaletteAction[]): PaletteSection[] {
  const byLabel = new Map<string, PaletteSection>();
  for (const action of actions) {
    const found = byLabel.get(action.groupLabel);
    if (found) {
      found.actions.push(action);
    } else {
      byLabel.set(action.groupLabel, {
        label: action.groupLabel,
        rank: action.groupRank,
        actions: [action],
      });
    }
  }

  return [...byLabel.values()].sort((left, right) => left.rank - right.rank
    || left.label.localeCompare(right.label));
}
