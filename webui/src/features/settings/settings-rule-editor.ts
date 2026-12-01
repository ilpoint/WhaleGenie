import type { SettingsState } from '../../shared/bridge/protocol.js';
import { emptyRule } from '../../shared/window-rule/window-rule-dialog.js';
import { t } from '../../shared/strings/strings.js';
import type { RuleEditor } from './settings-model.js';

/** The rule a menu or wheel rule dialog starts from, including its blocked identity. */
export function ruleEditorFor(kind: RuleEditor['kind'], key: string, blocked: boolean,
  settings: SettingsState): RuleEditor {
  const menu = kind === 'menu-add' || kind === 'menu-block-add' || kind === 'menu-edit';
  return {
    kind,
    key,
    title: menu ? t('Settings.MenuWindowRules') : t('Settings.WheelTitle'),
    blocked: (kind === 'menu-edit' && blocked) || kind === 'menu-block-add',
    rule: { ...sourceRule(kind, key, blocked, settings) },
  };
}

function sourceRule(kind: RuleEditor['kind'], key: string, blocked: boolean,
  settings: SettingsState) {
  if (kind === 'menu-edit') {
    return settings.menu.rules.find((candidate) =>
      candidate.key === key && candidate.isBlocked === blocked)?.rule ?? emptyRule();
  }
  if (kind === 'wheel-edit') {
    return settings.wheel.scenes.find((scene) => scene.key === key)?.rule ?? emptyRule();
  }
  if (kind === 'wheel-block-edit') {
    return settings.wheel.blockedRules.find((candidate) => candidate.key === key)?.rule
      ?? emptyRule();
  }
  return emptyRule();
}