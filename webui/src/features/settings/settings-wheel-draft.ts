import type { SettingsWheelIcon } from '../../shared/bridge/protocol.js';

export interface WheelSlotDraft {
  ring: string;
  index: number;
  position: string;
  macro: string;
  note: string;
  icon: SettingsWheelIcon | null;
  inherited: boolean;
  overridden: boolean;
}