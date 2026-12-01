import type { SettingsWheelSlot, WindowRuleState } from '../../shared/bridge/protocol.js';
import type { WheelSlotDraft } from './settings-wheel-draft.js';

export type CaptureKind = 'systemHotkey' | 'recordStopKey' | 'menu' | 'wheelRepeat' | '';

/** The settings fields the general page may write; everything else is read-only there. */
export type EditableSetting =
  | 'loadLastProjectAtStart'
  | 'autoSaveProject'
  | 'publicMacroEditorSources'
  | 'exportEmbeddedLibrary'
  | 'importLibraryToProject'
  | 'systemAtStart'
  | 'enabledFirst'
  | 'ignoreOwnInput'
  | 'soundSystem'
  | 'soundMacro'
  | 'preloadOcr'
  | 'ocrModel'
  | 'frameRateFollow'
  | 'frameCache'
  | 'attachDriverAtStart'
  | 'runAsAdmin'
  | 'inputRate'
  | 'frameRate'
  | 'frameCacheAge'
  | 'logCount'
  | 'windowWay'
  | 'screenWay'
  | 'language'
  | 'systemHotkey'
  | 'recordStopKey';

export interface RuleEditor {
  kind: 'menu-add' | 'menu-block-add' | 'menu-edit' | 'wheel-add' | 'wheel-edit' | 'wheel-block-add' | 'wheel-block-edit';
  key: string;
  title: string;
  blocked: boolean;
  rule: WindowRuleState;
}

export function draftOf(slot: SettingsWheelSlot): WheelSlotDraft {
  return {
    ring: slot.ring,
    index: slot.index,
    position: slot.position,
    macro: slot.macro,
    note: slot.note,
    icon: slot.icon,
    inherited: slot.inherited,
    overridden: slot.overridden,
  };
}
