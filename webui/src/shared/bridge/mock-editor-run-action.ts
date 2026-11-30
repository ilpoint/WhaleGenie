import type { MockEditor } from './mock-editor.js';
import { handleActionCommand } from './mock-editor-action-commands.js';
import { actionConfirm, actionOpen } from './mock-editor-action-form.js';

const TRIAL_IMAGE = 'data:image/svg+xml;base64,'
  + 'PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMTIwIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iIzIwMjAyMCIvPjxyZWN0IHg9IjIwIiB5PSIyMCIgd2lkdGg9IjYwIiBoZWlnaHQ9IjQwIiBmaWxsPSIjZmYwMDAwIi8+PHJlY3QgeD0iMTEwIiB5PSI2MCIgd2lkdGg9IjYwIiBoZWlnaHQ9IjQwIiBmaWxsPSIjMDBmZjAwIi8+PC9zdmc+';

/** One editor command family, split out of MockEditor.run. */
function pickAction(host: MockEditor, params: Record<string, unknown>): unknown {
  const field = host.text(params, 'name');
  const mode = host.text(params, 'mode');
  return mode === 'path'
    ? handleActionCommand(host, { kind: 'field', name: field, value: 'C:\\shot.png' })
    : host.actionForm;
}
export function handleActionRun(host: MockEditor, method: string, params: Record<string, unknown>): unknown {
  switch (method) {
    case 'editor.actionOpen':
      return actionOpen(host, params);
    case 'editor.actionConfirm':
      return actionConfirm(host);
    case 'editor.actionCancel':
      host.actionForm = null;
      host.actionStep = null;
      return host.activeSnapshot();
    case 'editor.action':
      return handleActionCommand(host, params);
    case 'editor.actionPick':
      return pickAction(host, params);
    case 'editor.actionLook':
      return host.actionForm;
    case 'editor.actionWindowPreview':
      return {
        summary: '匹配到一个窗口',
        note: '',
        more: '',
        rows: [{ title: 'Calculator', partLabel: '标题', part: 'Calculator' }],
      };
    case 'editor.actionTestBrowser':
    case 'editor.actionTestElement':
    case 'editor.actionTestNarrow':
      return host.actionForm;
    case 'editor.actionKeyPad':
      return {
        mode: 'key', maxLength: 0,
        rows: [
          [{ label: 'Esc', value: 'Esc', width: 1 }, { label: 'F1', value: 'F1', width: 1 },
            { label: 'F13', value: 'F13', width: 1 }],
          [{ label: 'Num 7', value: 'NumPad7', width: 1 },
            { label: 'MediaPlay', value: 'MediaPlay', width: 1 },
            { label: 'BrowserHome', value: 'BrowserHome', width: 1 }],
        ],
      };
    case 'editor.actionWindowPick':
      return {
        chosen: true,
        rule: JSON.stringify({
          title: 'Untitled - Notepad',
          process: 'notepad',
          class: 'Notepad',
          handle: 1,
          how: 'titleContains',
          caseSensitive: false,
          trim: true,
          multiline: false,
        }),
        title: 'Untitled - Notepad',
      };
    case 'editor.actionRun':
      return {
        needsConfirm: false,
        result: {
          success: true, status: 'Completed', key: '', detail: '找到了。',
          image: TRIAL_IMAGE,
          boxes: [
            { x: 20, y: 20, width: 60, height: 40, score: 0.93, role: 'Hit', label: 'Save' },
            { x: 110, y: 60, width: 60, height: 40, score: 0.71, role: 'Candidate', label: null },
          ],
          chosenIndex: 1, looking: '按钮', originX: 0, originY: 0,
          frameWidth: 200, frameHeight: 120,
        },
      };
    default:
      throw new Error('不认识编辑器命令 ' + method + '。');
  }
}
