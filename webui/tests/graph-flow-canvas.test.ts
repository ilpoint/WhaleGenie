import { describe, expect, it } from 'vitest';
import { pressedNode } from '../src/features/graph/graph-flow-canvas.js';

function part(className: string, id?: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  if (id) {
    el.setAttribute('data-id', id);
  }

  return el;
}

describe('flow canvas selection', () => {
  it('a press on a node selects it; a press on a port or outside the canvas decides nothing', () => {
    const pane = part('react-flow__pane');
    const first = part('react-flow__node', 'n1');
    const second = part('react-flow__node', 'n2');
    const title = document.createElement('span');
    const port = part('react-flow__handle');

    // A click that never moves still chooses the node under it.
    expect(pressedNode([title, second, pane])).toBe('n2');
    // The empty canvas clears the selection.
    expect(pressedNode([pane])).toBeNull();
    // Drawing a connection from a port does not take the selection away.
    expect(pressedNode([port, first, pane])).toBeUndefined();
    // Neither does a press on the toolbar or the minimap.
    expect(pressedNode([part('react-flow__controls')])).toBeUndefined();
    // A drawn trigger entry is chosen like any other node; a double-click opens its details.
    expect(pressedNode([title, part('react-flow__node', 'trigger:t1'), pane])).toBe('trigger:t1');
  });
});
