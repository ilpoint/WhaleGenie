import { css } from 'lit';

export const lookEntryStyles = css`
    :host {
      display: block;
      width: 264px;
      min-height: 0;
    }

    .entries {
      height: 100%;
      display: flex;
      flex-direction: column;
      min-height: 0;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      overflow: hidden;
    }

    .entries-head {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    }

    .entries-head h3 {
      flex: 1;
      margin: 0;
      font-size: var(--fontSizeBase300);
      font-weight: var(--fontWeightSemibold);
    }

    .count {
      min-width: 20px;
      padding: 0 var(--spacingHorizontalXS);
      border-radius: var(--borderRadiusCircular);
      background: var(--colorNeutralBackground3);
      color: var(--colorNeutralForeground2);
      text-align: center;
      font-size: var(--fontSizeBase100);
    }

    .entry-list {
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: var(--spacingVerticalXS);
    }

    .entry {
      display: flex;
      align-items: flex-start;
      gap: var(--spacingHorizontalXS);
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
      border-radius: var(--borderRadiusSmall);
      color: var(--colorNeutralForeground1);
      font-family: var(--fontFamilyMonospace);
      font-size: var(--fontSizeBase200);
      cursor: pointer;
    }

    .entry:hover {
      background: var(--colorNeutralBackground2Hover);
    }

    .entry.selected {
      background: var(--colorNeutralBackground1Selected);
      box-shadow: inset 2px 0 0 var(--colorBrandBackground);
    }

    .index {
      flex: none;
      padding-top: 1px;
      color: var(--colorNeutralForeground3);
    }

    .entry-copy {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px var(--spacingHorizontalXS);
    }

    .coords {
      white-space: nowrap;
    }

    .swatches {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
    }

    .swatch {
      width: 12px;
      height: 12px;
      box-sizing: border-box;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: 2px;
    }

    .swatch.unknown {
      background-image:
        linear-gradient(45deg, var(--colorNeutralBackground4) 25%, transparent 25%),
        linear-gradient(-45deg, var(--colorNeutralBackground4) 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, var(--colorNeutralBackground4) 75%),
        linear-gradient(-45deg, transparent 75%, var(--colorNeutralBackground4) 75%);
      background-size: 4px 4px;
      background-position: 0 0, 0 2px, 2px -2px, -2px 0;
    }

    .blank {
      padding: var(--spacingVerticalL);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
      text-align: center;
    }

    .scrim {
      position: fixed;
      inset: 0;
      z-index: 120;
    }

    .context-menu {
      position: fixed;
      z-index: 121;
      min-width: 128px;
      padding: var(--spacingVerticalXS);
      background: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      box-shadow: var(--shadow16);
    }

    .context-menu button {
      display: block;
      width: 100%;
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      border: 0;
      border-radius: var(--borderRadiusSmall);
      background: transparent;
      color: var(--colorNeutralForeground1);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .context-menu button:hover {
      background: var(--colorNeutralBackground2Hover);
    }

    .sheet {
      position: fixed;
      inset: 0;
      background: var(--shell-scrim);
      display: grid;
      place-items: center;
      z-index: 130;
    }

    .editor {
      width: min(560px, calc(100vw - 32px));
      box-sizing: border-box;
      padding: var(--spacingVerticalL) var(--spacingHorizontalXL);
      background: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusLarge);
      box-shadow: var(--shadow16);
    }

    .editor h3 {
      margin: 0 0 var(--spacingVerticalS);
      font-size: var(--fontSizeBase400);
    }

    .editor p {
      color: var(--colorNeutralForeground2);
      margin: 0 0 var(--spacingVerticalM);
      font-size: var(--fontSizeBase200);
    }

    .editor input {
      width: 100%;
      box-sizing: border-box;
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      font-family: var(--fontFamilyMonospace);
    }

    .editor input:focus {
      outline: 2px solid var(--colorStrokeFocus2);
      outline-offset: 1px;
    }

    .error {
      min-height: 1.2em;
      margin: var(--spacingVerticalXS) 0 0;
      color: var(--colorPaletteRedForeground1);
    }

    .editor footer {
      display: flex;
      justify-content: flex-end;
      gap: var(--spacingHorizontalS);
      padding: var(--spacingVerticalM) 0 0;
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    }
  `;
