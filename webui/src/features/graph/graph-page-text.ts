import { bridgeErrorCode } from '../../shared/errors.js';
import type { GraphDocument } from './graph-model.js';

/**
 * A refusal the host worded in its own strings is the honest answer: "the macro has nowhere to
 * go" says more than "saving failed". Only a bridge refusal carries a code and words of its own;
 * anything else — a transport failure, a thrown `Error` — falls back to the page's own key, so the
 * page never shows raw noise it cannot translate.
 */
export function bridgeMessage(error: unknown, fallback: string): string {
  if (bridgeErrorCode(error) === null) {
    return fallback;
  }

  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message.length > 0 ? message : fallback;
}

/** A graph with nothing in it, as the page starts before the host answers. */
export function emptyGraph(): GraphDocument {
  return {
    entry: '',
    nodes: [],
    edges: [],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}
