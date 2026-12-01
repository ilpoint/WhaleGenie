import { describe, expect, it } from 'vitest';
import { pageConfirmAt } from '../../../src/features/overlay/menu-overlay.pages.js';

describe('menu page removal confirmation', () => {
  it('does not offer to remove the first page of a region', () => {
    const event = { clientX: 10, clientY: 10 } as MouseEvent;

    expect(pageConfirmAt(event, 'first', 2, 0)).toBeNull();
  });

  it('offers confirmation for later pages', () => {
    const event = { clientX: 10, clientY: 10 } as MouseEvent;

    expect(pageConfirmAt(event, 'second', 2, 1)).toMatchObject({ pageId: 'second' });
  });
});