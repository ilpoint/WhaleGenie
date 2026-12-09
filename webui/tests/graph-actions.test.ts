import { describe, expect, it } from 'vitest';
import { ActionNames } from '../src/features/graph/graph-actions.js';

const names = new ActionNames([
  { key: 'control.delay', name: '延时', group: '控制' },
  { key: 'data.base64Encode', name: 'Base64 编码', group: '数据' },
]);

describe('action names', () => {
  it('shows the name the host gave an action', () => {
    expect(names.nameOf('control.delay')).toBe('延时');
    expect(names.groupOf('control.delay')).toBe('控制');
  });

  it('falls back to the key for an action it does not know', () => {
    expect(names.nameOf('made.up')).toBe('made.up');
    expect(names.groupOf('made.up')).toBe('');
  });

  it('finds an action by its name or by its key', () => {
    expect(names.matches('control.delay', '延时')).toBe(true);
    expect(names.matches('control.delay', 'delay')).toBe(true);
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
});
