import { describe, expect, it } from 'vitest';
import {
  comparesFor,
  compareOfHow,
  fieldOfHow,
  howOf,
} from '../../src/shared/window-rule/window-rule-mode.js';

describe('window rule mode', () => {
  it('maps every flat way to a field and a comparison', () => {
    expect(fieldOfHow('titleContains')).toBe('title');
    expect(compareOfHow('titleContains')).toBe('contains');
    expect(fieldOfHow('titleRegex')).toBe('title');
    expect(compareOfHow('titleRegex')).toBe('regex');
    expect(fieldOfHow('process')).toBe('process');
    expect(compareOfHow('process')).toBe('contains');
    expect(fieldOfHow('processStartsWith')).toBe('process');
    expect(compareOfHow('processStartsWith')).toBe('startsWith');
    expect(fieldOfHow('classEndsWith')).toBe('class');
    expect(compareOfHow('classEndsWith')).toBe('endsWith');
    expect(fieldOfHow('classEquals')).toBe('class');
    expect(compareOfHow('classEquals')).toBe('equals');
    expect(fieldOfHow('handle')).toBe('handle');
    expect(compareOfHow('handle')).toBe('equals');
  });

  it('offers only the exact numeric comparison for a handle', () => {
    expect(comparesFor('title')).toEqual(['contains', 'startsWith', 'endsWith', 'equals', 'regex']);
    expect(comparesFor('process')).toEqual(['contains', 'startsWith', 'endsWith', 'equals', 'regex']);
    expect(comparesFor('class')).toEqual(['contains', 'startsWith', 'endsWith', 'equals', 'regex']);
    expect(comparesFor('handle')).toEqual(['equals']);
  });

  it('round-trips the existing and new flat values', () => {
    for (const field of ['title', 'process', 'class'] as const) {
      for (const compare of ['contains', 'startsWith', 'endsWith', 'equals', 'regex'] as const) {
        const how = howOf(field, compare);
        expect(fieldOfHow(how)).toBe(field);
        expect(compareOfHow(how)).toBe(compare);
      }
    }

    expect(howOf('handle', 'equals')).toBe('handle');
  });
});