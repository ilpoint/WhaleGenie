import { describe, expect, it } from 'vitest';
import { hotkeyKeys } from '../../src/shared/input/hotkey-keys.js';

describe('display hotkey keys', () => {
  it('keeps a single key on one line', () => {
    expect(hotkeyKeys('Home')).toEqual(['Home']);
  });

  it('splits a chord into the keys the display shows', () => {
    expect(hotkeyKeys('Ctrl+K+L')).toEqual(['Ctrl', 'K', 'L']);
  });

  it('trims the spaces around the separators and ignores empty pieces', () => {
    expect(hotkeyKeys(' Ctrl + Alt + F9 ')).toEqual(['Ctrl', 'Alt', 'F9']);
    expect(hotkeyKeys('')).toEqual([]);
  });
});