import type { SurfaceMenuSnapshot } from '../../shared/bridge/protocol.js';
import { bridgeApi } from '../../shared/bridge/bridge.js';
import type { PageConfirmState } from './menu-overlay.menus.js';
import { PageConfirmHeight, PageConfirmWidth, clampMenuPoint } from './menu-overlay.position.js';

export async function addPageRequest(pageId?: string): Promise<SurfaceMenuSnapshot> {
  return bridgeApi.call<SurfaceMenuSnapshot>('surface.menu.page.add',
    pageId === undefined ? {} : { pageId });
}

export async function removePageRequest(pageId: string): Promise<SurfaceMenuSnapshot> {
  return bridgeApi.call<SurfaceMenuSnapshot>('surface.menu.page.remove', { pageId });
}

/** The confirmation for one page dot, or null when this page has no removable sibling. */
export function pageConfirmAt(event: MouseEvent, pageId: string,
  pageCount: number, pageIndex: number): PageConfirmState | null {
  if (pageCount <= 1 || pageIndex <= 0) {
    return null;
  }

  const point = clampMenuPoint(event.clientX, event.clientY, PageConfirmWidth,
    PageConfirmHeight, window.innerWidth, window.innerHeight);
  return { pageId, ...point };
}