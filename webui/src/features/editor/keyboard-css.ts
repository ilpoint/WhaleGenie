import { css } from 'lit';

/** Shared physical keyboard chrome for the key picker and the literal (hotstring) keyboard. */
export const keyboardCss = css`
  .keyboard-shell {
    padding: 12px 14px 14px;
    border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    border-radius: 16px;
    background: linear-gradient(180deg,
      var(--colorNeutralBackground2),
      var(--colorNeutralBackground3));
    box-shadow: inset 0 1px 0 var(--colorNeutralBackground1),
      inset 0 -2px 0 var(--colorNeutralStroke2),
      0 2px 5px var(--colorNeutralBackground2Pressed);
  }

  .keyboard-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 184px 196px;
    grid-template-areas:
      'function . .'
      'main nav numpad';
    gap: 6px 10px;
    align-items: start;
  }

  .keyboard-layout.character {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'main';
  }

  .function-row {
    grid-area: function;
    display: flex;
    gap: 4px;
    min-width: 0;
    align-content: start;
  }

  .function-row .keycap {
    flex: 1 1 0;
    min-width: 30px;
    height: 30px;
    padding: 0 3px;
    font-size: 9px;
  }

  .main-board {
    grid-area: main;
    display: grid;
    gap: 4px;
    min-width: 0;
    align-content: start;
  }

  .key-row {
    display: flex;
    gap: 4px;
    min-width: 0;
  }

  .nav-board {
    grid-area: nav;
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-content: start;
    min-width: 0;
  }

  .nav-group {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
  }

  .nav-top {
    margin-bottom: 6px;
  }

  .numpad-board {
    grid-area: numpad;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    align-content: start;
    min-width: 0;
  }

  .arrow-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
    width: 100%;
  }

  .arrow-grid .keycap[data-arrow='Up'] {
    grid-column: 2;
    grid-row: 1;
  }

  .arrow-grid .keycap[data-arrow='Left'] {
    grid-column: 1;
    grid-row: 2;
  }

  .arrow-grid .keycap[data-arrow='Down'] {
    grid-column: 2;
    grid-row: 2;
  }

  .arrow-grid .keycap[data-arrow='Right'] {
    grid-column: 3;
    grid-row: 2;
  }

  .nav-board .keycap,
  .numpad-board .keycap {
    min-width: 0;
    height: 28px;
    padding: 0 2px;
    font-size: 8px;
  }

  .numpad-board .keycap.num-zero {
    grid-column: span 2;
  }

  .numpad-board .keycap.num-add {
    grid-column: 4;
    grid-row: 2 / span 2;
    height: auto;
    min-height: 60px;
    align-self: stretch;
  }

  .numpad-board .keycap.num-enter {
    grid-column: 4;
    grid-row: 4 / span 2;
    height: auto;
    min-height: 60px;
    align-self: stretch;
  }

  .numpad-board .key-gap {
    min-height: 28px;
    border-radius: 6px;
    background: color-mix(in srgb, var(--colorNeutralBackground3) 70%, transparent);
  }

  .keycap {
    display: flex;
    flex: 1 1 0;
    align-items: center;
    justify-content: center;
    min-width: 30px;
    height: 32px;
    padding: 0 6px;
    border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    border-bottom-width: 2px;
    border-radius: 6px;
    background: linear-gradient(180deg,
      color-mix(in srgb, var(--colorNeutralBackground1) 92%, var(--colorNeutralForeground1) 8%),
      var(--colorNeutralBackground1));
    box-shadow: inset 0 1px 0 var(--colorNeutralBackground1Hover);
    color: var(--colorNeutralForeground1);
    font: inherit;
    font-size: var(--fontSizeBase100);
    line-height: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
    user-select: none;
    transition: transform var(--editor-motion-fast), background-color var(--editor-motion-fast);
  }

  .keycap:hover {
    background: var(--colorNeutralBackground1Hover);
  }

  .keycap:active {
    transform: translateY(1px);
    border-bottom-width: 1px;
    background: var(--colorNeutralBackground1Pressed);
    box-shadow: inset 0 2px 3px var(--colorNeutralBackground2Pressed);
  }

  .keycap:focus-visible {
    outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
    outline-offset: -2px;
  }

  .keycap.on {
    border-color: var(--colorBrandStroke1);
    background: var(--colorBrandBackground2);
    color: var(--colorBrandForeground2);
  }

  .keyboard-layout.character .keycap {
    height: 36px;
    font-size: var(--fontSizeBase200);
  }

  .extra-keys {
    display: grid;
    gap: var(--spacingVerticalXS);
    padding-top: var(--spacingVerticalS);
    border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
  }

  .extra-keys h4 {
    margin: 0;
    color: var(--colorNeutralForeground2);
    font-size: var(--fontSizeBase200);
    font-weight: var(--fontWeightSemibold);
  }

  .extra-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .extra-grid .keycap {
    flex: 0 0 auto;
    width: max-content;
    min-width: 54px;
    height: 30px;
    padding: 0 9px;
    overflow: visible;
    text-overflow: clip;
  }

  @media (max-width: 900px) {
    .keyboard-layout {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        'function'
        'main'
        'nav'
        'numpad';
    }

    .arrow-grid {
      width: 100%;
    }
  }
`;