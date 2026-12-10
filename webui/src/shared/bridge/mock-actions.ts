import type { ActionDisplayEntry } from './generated/types.js';

/**
 * The action library the mock host offers, in the shape the real host sends it. The mock has no
 * engine to ask, so this is a small hand-written shelf of real action keys: enough to see the two
 * docks, the category rail and the sections. Names are the keys, as the mock has no action text.
 */
function action(key: string, category: string, group: string, groupRank: number,
  categoryRank: number): ActionDisplayEntry {
  return {
    key,
    name: key,
    group,
    description: '',
    category,
    categoryLabel: category,
    categoryShort: category,
    categoryRank,
    groupLabel: group,
    groupRank,
  };
}

const LAST = 2147483647;

export const MOCK_ACTIONS: readonly ActionDisplayEntry[] = [
  action('control.if', 'Control', 'Branch', 0, LAST),
  action('control.switch', 'Control', 'Branch', 0, LAST),
  action('control.repeat', 'Control', 'Branch', 0, LAST),
  action('control.while', 'Control', 'Branch', 0, LAST),
  action('control.try', 'Control', 'Branch', 0, LAST),
  action('control.break', 'Control', 'Jump', 1, LAST),
  action('control.return', 'Control', 'Jump', 1, LAST),
  action('control.delay', 'Control', 'Waiting', 2, LAST),
  action('control.waitUntil', 'Control', 'Waiting', 2, LAST),
  action('control.runMacro', 'Control', 'Waiting', 2, LAST),
  action('control.ask', 'Control', 'Data', 3, LAST),
  action('control.note', 'Control', 'Notes', 4, LAST),
  action('control.log', 'Control', 'Notes', 4, LAST),
  action('input.keyPress', 'Input', 'Keyboard', 0, 0),
  action('input.typeText', 'Input', 'Keyboard', 0, 0),
  action('input.mouseClick', 'Input', 'Mouse', 1, 0),
  action('input.mouseMove', 'Input', 'Mouse', 1, 0),
  action('vision.capture', 'Vision', 'Screen', 0, 1),
  action('vision.findImage', 'Vision', 'FindImage', 1, 1),
  action('vision.findColor', 'Vision', 'Colour', 2, 1),
  action('ocr.recognize', 'Vision', 'OcrText', 4, 1),
  action('uia.find', 'Uia', 'Find', 0, 2),
  action('uia.click', 'Uia', 'Element', 1, 2),
  action('browser.open', 'Browser', 'Navigate', 0, 3),
  action('browser.readText', 'Browser', 'Page', 2, 3),
  action('script.run', 'Script', 'Run', 0, 4),
  action('process.start', 'Process', 'Program', 0, 5),
  action('window.activate', 'Process', 'Window', 1, 5),
  action('control.setVariable', 'Data', 'Variables', 0, 6),
  action('data.base64Encode', 'Data', 'Encoding', 2, 6),
  action('data.base64Decode', 'Data', 'Encoding', 2, 6),
  action('file.readText', 'File', 'Text', 0, 7),
  action('file.path', 'File', 'Paths', 1, 7),
  action('clipboard.readText', 'Clipboard', 'Text', 0, 8),
  action('system.info', 'System', 'Info', 0, 9),
];
