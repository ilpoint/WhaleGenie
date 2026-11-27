import { css } from 'lit';

export const infoHintCss = css`
    :host {
      display: inline-flex;
      vertical-align: middle;
    }

    .hint-button {
      display: inline-grid;
      place-items: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: none;
      border-radius: var(--borderRadiusMedium);
      background: transparent;
      color: var(--colorNeutralForeground3);
      cursor: help;
    }

    .hint-button:hover {
      background: var(--colorNeutralBackground1Hover);
      color: var(--colorNeutralForeground1);
    }

    .hint-button:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -2px;
    }

    .glyph {
      display: inline-flex;
    }

    .glyph svg {
      width: 14px;
      height: 14px;
    }

    /* 说明气泡跟着图标定位在视口里，超过可用高度时自己滚动，不把设置项挤开。 */
    .hint-bubble {
      position: fixed;
      z-index: 300;
      box-sizing: border-box;
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      overflow: auto;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground1);
      box-shadow: var(--shadow16);
      color: var(--colorNeutralForeground1);
      font-family: var(--fontFamilyBase);
      font-size: var(--fontSizeBase200);
      line-height: 1.5;
      white-space: pre-line;
    }
  `;