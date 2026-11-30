export type WindowField = 'title' | 'process' | 'class' | 'handle';
export type WindowCompare = 'contains' | 'startsWith' | 'endsWith' | 'equals' | 'regex';

export const windowFields: WindowField[] = ['title', 'process', 'class', 'handle'];
export const textCompares: WindowCompare[] = ['contains', 'startsWith', 'endsWith', 'equals', 'regex'];

/** The field a saved flat comparison names; unknown values keep the oldest title reading. */
export function fieldOfHow(how: string): WindowField {
  if (how.startsWith('process')) {
    return 'process';
  }

  if (how.startsWith('class')) {
    return 'class';
  }

  return how === 'handle' ? 'handle' : 'title';
}

/** The comparison a saved flat comparison names. */
export function compareOfHow(how: string): WindowCompare {
  if (how === 'handle') {
    return 'equals';
  }

  if (how.endsWith('StartsWith')) {
    return 'startsWith';
  }

  if (how.endsWith('EndsWith')) {
    return 'endsWith';
  }

  if (how.endsWith('Equals')) {
    return 'equals';
  }

  if (how.endsWith('Regex')) {
    return 'regex';
  }

  return 'contains';
}

/** Handle is one exact number; the other three parts compare text. */
export function comparesFor(field: WindowField): WindowCompare[] {
  return field === 'handle' ? ['equals'] : textCompares;
}

/** The flat value the existing rule file keeps. */
export function howOf(field: WindowField, compare: WindowCompare): string {
  if (field === 'handle') {
    return 'handle';
  }

  const stem = field === 'title' ? 'title' : field === 'process' ? 'process' : 'class';
  switch (compare) {
    case 'contains': return stem === 'title' ? 'titleContains' : stem;
    case 'startsWith': return stem + 'StartsWith';
    case 'endsWith': return stem + 'EndsWith';
    case 'equals': return stem + 'Equals';
    case 'regex': return stem + 'Regex';
  }
}