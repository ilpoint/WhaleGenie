import { describe, expect, it } from 'vitest';
import {
  ActionNames,
  actionSections,
  paletteActions,
  type PaletteAction,
} from '../src/features/graph/graph-actions.js';

const LAST = 2147483647;

function action(key: string, name: string, category: string, group: string, groupRank: number,
  categoryRank: number, description = ''): PaletteAction {
  return {
    key,
    name,
    group,
    description,
    category,
    categoryLabel: category,
    categoryShort: category,
    categoryRank,
    groupLabel: group,
    groupRank,
  };
}

const names = new ActionNames([
  action('control.delay', '延时', 'Control', 'Waiting', 2, LAST),
  action('control.if', '条件', 'Control', 'Branch', 0, LAST),
  action('input.keyPress', '按键', 'Input', 'Keyboard', 0, 0),
  action('input.mouseClick', '点击', 'Input', 'Mouse', 1, 0),
  action('data.base64Encode', 'Base64 编码', 'Data', 'Encoding', 2, 6, '把文字编码成 Base64'),
]);

describe('action names', () => {
  it('shows the name the host gave an action', () => {
    expect(names.nameOf('control.delay')).toBe('延时');
    expect(names.groupOf('control.delay')).toBe('Waiting');
  });

  it('falls back to the key for an action it does not know', () => {
    expect(names.nameOf('made.up')).toBe('made.up');
    expect(names.groupOf('made.up')).toBe('');
  });

  it('finds an action by its name, key, description or category', () => {
    expect(names.matches('control.delay', '延时')).toBe(true);
    expect(names.matches('control.delay', 'delay')).toBe(true);
    expect(names.matches('data.base64Encode', '把文字')).toBe(true);
    expect(names.matches('control.delay', 'base64')).toBe(false);
  });

  it('shows every action while the search box is empty', () => {
    expect(names.matches('control.delay', '')).toBe(true);
    expect(names.matches('control.delay', '   ')).toBe(true);
  });

  it('has nothing to say before the host answers', () => {
    const empty = new ActionNames();

    expect(empty.nameOf('control.delay')).toBe('control.delay');
    expect(empty.matches('control.delay', '延时')).toBe(false);
  });

  it('lists the basic categories in the order the host ranks them', () => {
    expect(names.categories().map((category) => category.value)).toEqual(['Input', 'Data']);
  });
});

describe('palette actions', () => {
  it('keeps the control flow actions for the flow dock, in the order of their groups', () => {
    expect(paletteActions(names.all, 'flow', null, '').map((entry) => entry.key))
      .toEqual(['control.if', 'control.delay']);
  });

  it('keeps the basic actions for the basic dock and narrows them by category', () => {
    // The list is ordered by category name, then by the section's rank, then by the action's name.
    expect(paletteActions(names.all, 'basic', null, '').map((entry) => entry.key))
      .toEqual(['data.base64Encode', 'input.keyPress', 'input.mouseClick']);
    expect(paletteActions(names.all, 'basic', 'Data', '').map((entry) => entry.key))
      .toEqual(['data.base64Encode']);
  });

  it('opens both docks into one library while a search is on', () => {
    expect(paletteActions(names.all, 'flow', null, 'delay').map((entry) => entry.key))
      .toEqual(['control.delay']);
  });

  it('answers a long phrase no field spells out by its two-character pieces', () => {
    expect(paletteActions(names.all, 'basic', null, '文字编码').map((entry) => entry.key))
      .toEqual(['data.base64Encode']);
    expect(paletteActions(names.all, 'basic', null, '键盘鼠标操作')).toEqual([]);
  });
});

describe('action sections', () => {
  it('puts one section per group in the order the catalogue ranks them', () => {
    const sections = actionSections(paletteActions(names.all, 'basic', null, ''));

    expect(sections.map((section) => section.label)).toEqual(['Keyboard', 'Mouse', 'Encoding']);
    expect(sections[0]?.actions.map((entry) => entry.key)).toEqual(['input.keyPress']);
  });
});
