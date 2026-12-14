import type { SyntheticEvent } from 'react';

/**
 * A press on a button inside a node is a press on that button. Left to the node's own drag
 * handling it starts a drag, and the click that follows is swallowed before the button sees it.
 */
export const pressIsNotADrag = {
  onPointerDownCapture: (event: SyntheticEvent) => event.stopPropagation(),
  onMouseDownCapture: (event: SyntheticEvent) => event.stopPropagation(),
};
