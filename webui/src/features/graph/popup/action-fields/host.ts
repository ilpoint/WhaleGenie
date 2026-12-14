import type { EditorActionField, EditorWindowPreview, WindowRuleState } from '../popup-types.js';

/** What a field's view needs from the element that owns it. */
export interface ActionFieldHost {
  field: EditorActionField;
  stepId: string;
  livePreview: EditorWindowPreview | null;
  capturing: boolean;
  beginCapture(): void;
  captureKey(event: KeyboardEvent): void;
  write(field: string, value: string): void;
  pick(name: string, mode: string): void;
  openWindowList(): void;
  openWindowRule(field: EditorActionField): void;
  windowPick(name: string): void;
  openPad(name: string, index: number, mode: string): Promise<void>;
  scheduleWindowPreview(event: CustomEvent<WindowRuleState>): void;
  submitWindowRule(event: CustomEvent<WindowRuleState>): Promise<void>;
}
