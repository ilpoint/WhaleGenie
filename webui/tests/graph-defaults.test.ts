import { describe, expect, it } from 'vitest';
import { ACTION_SEMANTICS } from '../src/features/graph/action-semantics.generated.js';
import { defaultMeta, defaultParams } from '../src/features/graph/graph-defaults.js';

/**
 * What a new node starts with. The values are the catalogue's, so the cases name actions and say
 * what kind of thing each default is; the last case walks the whole catalogue.
 */
describe('the defaults of a new node', () => {
  it('start a delay at the length the catalogue gives it', () => {
    expect(defaultParams('control.delay')).toEqual({ ms: 1000 });
    expect(defaultMeta('control.delay')).toEqual({ onError: 'ask' });
  });

  it('give a waiting action its interval and the step timeout the catalogue suggests', () => {
    expect(defaultParams('control.waitUntil')).toEqual({ intervalMs: 200 });
    expect(defaultMeta('control.waitUntil')).toEqual({ onError: 'ask', timeoutMs: 600000 });
  });

  it('write a flag as a flag and a choice as an option the action offers', () => {
    expect(defaultParams('control.forEach')).toEqual({ reverse: false, intervalMs: 0 });
    expect(defaultParams('control.log')).toEqual({ level: 'info' });
    expect(defaultParams('file.appendLog')).toEqual({ timestamp: true, encoding: 'utf8' });
  });

  it('leave a text to the form, which shows it in the interface language', () => {
    expect(defaultParams('control.forEach')).not.toHaveProperty('itemVariable');
    expect(defaultParams('script.python')).toEqual({ sendsInput: false });
  });

  it('start an action the catalogue does not have with nothing', () => {
    expect(defaultParams('does.not.exist')).toEqual({});
    expect(defaultMeta('does.not.exist')).toEqual({ onError: 'ask' });
  });

  it('write only parameters the action declares, each as the kind it is', () => {
    for (const [key, action] of Object.entries(ACTION_SEMANTICS)) {
      const declared = new Map(action.parameters.map((parameter) => [parameter.name, parameter]));
      for (const [name, value] of Object.entries(defaultParams(key))) {
        const parameter = declared.get(name);
        expect(parameter, `${key}.${name}`).toBeDefined();
        if (parameter?.shape === 'Number') {
          expect(typeof value, `${key}.${name}`).toBe('number');
        } else if (parameter?.shape === 'Bool') {
          expect(typeof value, `${key}.${name}`).toBe('boolean');
        } else {
          expect(parameter?.options, `${key}.${name}`).toContain(value);
        }
      }

      expect(defaultMeta(key), key).toEqual(action.stepTimeoutMs > 0
        ? { onError: 'ask', timeoutMs: action.stepTimeoutMs }
        : { onError: 'ask' });
    }
  });
});
