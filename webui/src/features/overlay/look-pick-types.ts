export type { LookCamera, LookEntry, PickPoint } from '../look/index.js';

/** The columns of one colour line, as the list and the drag code read them. */
export interface EntryParts {
  dx: string;
  dy: string;
  colours: string[];
  mustNot: boolean;
  tolerance: string;
}

const HexColour = /^#[0-9a-f]{6}$/i;

export function entryParts(text: string): EntryParts {
  const parts = text.split(',');
  return {
    dx: parts[0]?.trim() ?? '',
    dy: parts[1]?.trim() ?? '',
    colours: (parts[2] ?? '').split('|').map((token) => token.trim()).filter(Boolean),
    mustNot: parts[3]?.trim() === '1' || parts[3]?.trim().toLowerCase() === 'true',
    tolerance: parts[4]?.trim() ?? '',
  };
}

export function entryText(parts: EntryParts): string {
  const core = `${parts.dx},${parts.dy},${parts.colours.join('|')}`;
  if (!parts.mustNot && parts.tolerance.length === 0) {
    return core;
  }

  return `${core},${parts.mustNot ? '1' : ''},${parts.tolerance}`;
}

export function visibleColour(colour: string): string | null {
  return HexColour.test(colour) ? colour.toUpperCase() : null;
}