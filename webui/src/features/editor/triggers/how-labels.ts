import { t } from '../../../shared/strings/strings.js';

const labels: Record<string, () => string> = {
  titleContains: () => t('WindowRule.Short.titleContains'),
  titleStartsWith: () => t('WindowRule.Short.titleStartsWith'),
  titleEndsWith: () => t('WindowRule.Short.titleEndsWith'),
  titleEquals: () => t('WindowRule.Short.titleEquals'),
  titleRegex: () => t('WindowRule.Short.titleRegex'),
  process: () => t('WindowRule.Short.process'),
  processStartsWith: () => t('WindowRule.Short.processStartsWith'),
  processEndsWith: () => t('WindowRule.Short.processEndsWith'),
  processEquals: () => t('WindowRule.Short.processEquals'),
  processRegex: () => t('WindowRule.Short.processRegex'),
  class: () => t('WindowRule.Short.class'),
  classStartsWith: () => t('WindowRule.Short.classStartsWith'),
  classEndsWith: () => t('WindowRule.Short.classEndsWith'),
  classEquals: () => t('WindowRule.Short.classEquals'),
  classRegex: () => t('WindowRule.Short.classRegex'),
  handle: () => t('WindowRule.Short.handle'),
};

/** The short name of a stored window comparison. */
export function howLabel(how: string): string {
  return labels[how]?.() ?? how;
}