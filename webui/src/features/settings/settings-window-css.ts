import { css } from 'lit';
import { scrollbarRules } from '../../shared/scrollbars.js';

/**
 * The settings window: a desktop-style window inside the shell's content area. It keeps the one
 * set of Fluent tokens the page already uses; its 40px bar matches the shell's own title bar.
 */
export const settingsWindowCss = css`
    :host {
      position: absolute;
      inset: 0;
      display: block;
      pointer-events: none;
    }

    .window {
      position: absolute;
      box-sizing: border-box;
      display: grid;
      grid-template-rows: 40px minmax(0, 1fr);
      overflow: hidden;
      pointer-events: auto;
      background: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusLarge);
      box-shadow: var(--shadow64);
      outline: none;
    }

    .window:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -2px;
    }

    .window[data-maximized='true'] {
      border-radius: 0;
      box-shadow: none;
    }

    .title {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      box-sizing: border-box;
      min-width: 0;
      padding-left: var(--spacingHorizontalM);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      background: var(--colorNeutralBackground2);
      user-select: none;
      touch-action: none;
    }

    .title .glyph {
      display: inline-flex;
      color: var(--colorNeutralForeground3);
    }

    .title .name {
      flex: 1;
      min-width: 0;
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase200);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .buttons {
      display: flex;
      align-self: stretch;
    }

    .buttons button {
      display: grid;
      place-items: center;
      width: 46px;
      padding: 0;
      border: none;
      background: transparent;
      color: var(--colorNeutralForeground1);
      cursor: default;
    }

    .buttons button:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .buttons button:active {
      background: var(--colorNeutralBackground1Pressed);
    }

    .buttons button:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -2px;
    }

    .buttons .close:hover {
      background: var(--colorPaletteRedBackground3);
      color: var(--colorNeutralForegroundOnBrand);
    }

    .buttons svg,
    .title .glyph svg {
      width: 16px;
      height: 16px;
    }

    .body {
      display: grid;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }

    .grip {
      position: absolute;
      z-index: 2;
      touch-action: none;
    }

    /* The top grip covers the title bar's first five pixels: pressing there stretches the window
       instead of starting a move, which is the one thing a title bar on its own cannot do. */
    .grip.top {
      top: 0;
      left: 8px;
      right: 8px;
      height: 5px;
      cursor: ns-resize;
    }

    .grip.bottom {
      bottom: 0;
      left: 8px;
      right: 8px;
      height: 5px;
      cursor: ns-resize;
    }

    .grip.left {
      left: 0;
      top: 8px;
      bottom: 8px;
      width: 5px;
      cursor: ew-resize;
    }

    .grip.right {
      right: 0;
      top: 8px;
      bottom: 8px;
      width: 5px;
      cursor: ew-resize;
    }

    .grip.top-left {
      top: 0;
      left: 0;
      width: 10px;
      height: 10px;
      cursor: nwse-resize;
    }

    .grip.top-right {
      top: 0;
      right: 0;
      width: 10px;
      height: 10px;
      cursor: nesw-resize;
    }

    .grip.bottom-left {
      bottom: 0;
      left: 0;
      width: 10px;
      height: 10px;
      cursor: nesw-resize;
    }

    .grip.bottom-right {
      bottom: 0;
      right: 0;
      width: 10px;
      height: 10px;
      cursor: nwse-resize;
    }

    ${scrollbarRules}
  `;
