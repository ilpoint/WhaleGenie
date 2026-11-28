import { css } from 'lit';

export const lookPickStyles = css`
    :host {
      display: contents;
    }

    .overlay {
      position: fixed;
      inset: 0;
      background: transparent;
      display: grid;
      place-items: center;
      padding: var(--spacingHorizontalL);
      z-index: 100;
    }

    .dialog {
      width: min(1180px, 100%);
      height: min(780px, 100%);
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      background: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusXLarge);
      box-shadow: var(--shadow28);
      outline: none;
      overflow: hidden;
    }

    header {
      display: flex;
      gap: var(--spacingHorizontalM);
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    }

    .head-copy {
      flex: 1;
      min-width: 0;
    }

    h2 {
      margin: 0 0 var(--spacingVerticalXS);
      font-size: var(--fontSizeBase400);
      font-weight: var(--fontWeightSemibold);
    }

    .hint {
      margin: 0;
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase300);
      line-height: var(--lineHeightBase300);
    }

    .readout {
      margin: var(--spacingVerticalS) var(--spacingHorizontalL) 0;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalM);
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground2);
      border-radius: var(--borderRadiusMedium);
      font-size: var(--fontSizeBase200);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .body {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: var(--spacingHorizontalM);
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
    }

    .body.offset {
      grid-template-columns: minmax(0, 1fr);
    }

    .board-wrap {
      position: relative;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      cursor: grab;
      background: var(--colorNeutralBackground3);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
    }

    .board-wrap.grabbing {
      cursor: grabbing;
    }

    .board {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
      cursor: crosshair;
      touch-action: none;
      pointer-events: auto;
    }

    .markers {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      image-rendering: auto;
      pointer-events: none;
      z-index: 2;
    }

    .loupe {
      position: fixed;
      z-index: 3;
      width: 96px;
      height: 96px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground1);
      box-shadow: var(--shadow8);
      pointer-events: none;
      image-rendering: pixelated;
    }

    .entries {
      width: 260px;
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
      align-items: center;
      gap: var(--spacingHorizontalXS);
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
      border-radius: var(--borderRadiusSmall);
      color: var(--colorNeutralForeground1);
      font-family: var(--fontFamilyMonospace);
      font-size: var(--fontSizeBase200);
      cursor: pointer;
    }

    .entry.selected {
      background: var(--colorNeutralBackground1Selected);
    }

    .entry-text {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .entry .index {
      color: var(--colorNeutralForeground3);
    }

    .entry fluent-button {
      --font-size: var(--fontSizeBase100);
    }

    footer {
      display: flex;
      justify-content: flex-end;
      gap: var(--spacingHorizontalS);
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    }

    .close {
      align-self: flex-start;
    }

    .blank {
      padding: var(--spacingVerticalL);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
      text-align: center;
    }

    .sheet {
      position: fixed;
      inset: 0;
      background: var(--shell-scrim);
      display: grid;
      place-items: center;
      z-index: 110;
    }

    .editor {
      width: min(520px, calc(100vw - 32px));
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

    .vars {
      display: flex;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalXS);
      margin: var(--spacingVerticalS) 0 var(--spacingVerticalM);
    }

    .editor footer {
      padding: var(--spacingVerticalM) 0 0;
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    }
  `;
