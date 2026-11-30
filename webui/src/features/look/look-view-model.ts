import type { LookMark, LookView } from '../../shared/bridge/generated/types.js';
import { t } from '../../shared/strings/strings.js';

// The words a look reads in: roles, scores, the threshold it missed and where it came from.

/** One score as a person reads it: a picture match is a confidence, a colour is a ratio. */
export function scoreText(value: number, kind: string): string {
  switch (kind) {
    case 'template':
    case 'detection':
      return `${Math.round(value * 100)}%`;
    case 'colour':
      return value.toFixed(2);
    default:
      return String(Number(value.toFixed(1)));
  }
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'area':
      return t('Look.Role.Area');
    case 'candidate':
      return t('Look.Role.Candidate');
    case 'hit':
      return t('Look.Role.Hit');
    case 'target':
      return t('Look.Role.Target');
    default:
      return role;
  }
}

function middle(mark: LookMark): { x: number; y: number } {
  return {
    x: mark.x + Math.floor(mark.width / 2),
    y: mark.y + Math.floor(mark.height / 2),
  };
}

export function markDetail(mark: LookMark): string {
  const at = middle(mark);
  const atText = `(${at.x}, ${at.y})`;
  if (mark.role === 'target') {
    return t('Look.Centre').replace('{0}', atText);
  }

  return t('Look.Box')
    .replace('{0}', atText)
    .replace('{1}', `${mark.x}, ${mark.y}`)
    .replace('{2}', String(mark.width))
    .replace('{3}', String(mark.height));
}

export function markShort(mark: LookMark, view: LookView): string | null {
  if (view.minimum === null
      || (mark.role !== 'candidate' && mark.role !== 'hit')
      || mark.score >= view.minimum) {
    return null;
  }

  return t('Look.Short').replace('{0}', scoreText(view.minimum - mark.score, view.kind));
}

export function bestScore(view: LookView): number | null {
  let best: number | null = null;
  for (const mark of view.marks) {
    if (mark.role !== 'candidate' && mark.role !== 'hit') {
      continue;
    }

    if (best === null || mark.score > best) {
      best = mark.score;
    }
  }

  return best;
}

export function outcomeText(view: LookView): string {
  if (view.kind === 'capture') {
    return t('Look.Outcome.Capture');
  }

  if (view.kind === 'clipboard') {
    return t('Look.Outcome.Clipboard');
  }

  if (view.kind === 'pixel') {
    return t('Look.Outcome.Pixel');
  }

  const best = bestScore(view);
  if (best === null) {
    return t('Look.Outcome.Nothing');
  }

  if (view.chosenIndex > 0) {
    return t('Look.Outcome.Hit').replace('{0}', scoreText(best, view.kind));
  }

  const line = t('Look.Outcome.Miss').replace('{0}', scoreText(best, view.kind));
  return view.minimum === null
    ? line
    : line + t('Look.Needed').replace('{0}', scoreText(view.minimum, view.kind));
}

export function lookingText(view: LookView, looking: string): string {
  if (looking.length === 0) {
    return '';
  }

  return view.pictureCount > 1
    ? t('Look.Picture')
      .replace('{0}', String(view.pictureNumber))
      .replace('{1}', String(view.pictureCount))
      .replace('{2}', looking)
    : t('Look.Looking').replace('{0}', looking);
}

export function whereText(view: LookView): string {
  if (view.method.length === 0) {
    return '';
  }

  const source = view.source.length > 0
    ? t('Look.Source.window').replace('{0}', view.source)
    : t('Look.Source.desktop');
  return t('Look.Where')
    .replace('{0}', source)
    .replace('{1}', t('Look.Way.' + view.method));
}