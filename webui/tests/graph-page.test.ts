import { describe, expect, it } from 'vitest';

import { bridgeMessage } from '../src/features/graph/graph-page.js';

describe('the graph page error wording', () => {
  it('shows the message the host worded when it refused', () => {
    const refusal = { code: 'BadArgument', message: 'Saving a macro needs somewhere to write.' };
    expect(bridgeMessage(refusal, 'fallback')).toBe('Saving a macro needs somewhere to write.');
  });

  it('falls back to the page key when the refusal carries no words', () => {
    expect(bridgeMessage({ code: 'Internal' }, 'fallback')).toBe('fallback');
    expect(bridgeMessage({ message: '' }, 'fallback')).toBe('fallback');
    expect(bridgeMessage({ message: 42 }, 'fallback')).toBe('fallback');
    expect(bridgeMessage(null, 'fallback')).toBe('fallback');
    expect(bridgeMessage(new Error('raw noise'), 'fallback')).toBe('fallback');
  });
});
