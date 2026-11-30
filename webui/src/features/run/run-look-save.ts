import { bridge } from '../../shared/bridge/bridge.js';
import { t } from '../../shared/strings/strings.js';
import type { LookViewerState } from './run-look.js';

/** Saves the frame on show and returns the viewer with its notice or error filled in. */
export async function saveRunLook(stepId: string, marked: boolean,
  current: LookViewerState): Promise<LookViewerState> {
  try {
    const saved = await bridge.value.call<{ saved: boolean; path: string }>(
      'run.lookSave', { stepId, mode: marked ? 'marked' : 'raw' });
    return {
      ...current,
      error: '',
      notice: saved.saved ? t('Look.Saved').replace('{0}', saved.path) : '',
    };
  } catch (error) {
    return { ...current, error: String(error), notice: '' };
  }
}