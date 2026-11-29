import { css } from 'lit';

export const lookViewStyles = css`
  :host {
    display: block;
    min-height: 0;
  }

  .look-view {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
    background: var(--colorNeutralBackground1);
    color: var(--colorNeutralForeground1);
  }

  header {
    display: flex;
    align-items: flex-start;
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

  .outcome {
    margin: var(--spacingVerticalXS) 0 0;
    color: var(--colorNeutralForeground1);
    font-size: var(--fontSizeBase300);
  }

  .needle {
    margin: 0;
    padding: var(--spacingVerticalXS);
    border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    border-radius: var(--borderRadiusMedium);
    background: var(--colorNeutralBackground2);
  }

  .needle img {
    display: block;
    max-width: 140px;
    max-height: 52px;
    image-rendering: pixelated;
  }

  .body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(240px, 320px);
    gap: var(--spacingHorizontalM);
    padding: var(--spacingVerticalM) var(--spacingHorizontalL);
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

  .board {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
    touch-action: none;
  }

  .markers {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .marks {
    min-height: 0;
    display: flex;
    flex-direction: column;
    border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    border-radius: var(--borderRadiusMedium);
    overflow: hidden;
  }

  .marks-head {
    display: flex;
    align-items: center;
    gap: var(--spacingHorizontalXS);
    padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
    border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
  }

  .marks-head h3 {
    flex: 1;
    margin: 0;
    font-size: var(--fontSizeBase300);
    font-weight: var(--fontWeightSemibold);
  }

  .filter {
    margin: var(--spacingVerticalXS) var(--spacingHorizontalS) 0;
    height: 28px;
    padding: 0 var(--spacingHorizontalS);
    border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
    border-radius: var(--borderRadiusMedium);
    background: var(--colorNeutralBackground1);
    color: var(--colorNeutralForeground1);
    font-size: var(--fontSizeBase200);
  }

  .mark-list {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: var(--spacingVerticalXS);
  }

  .mark {
    display: grid;
    grid-template-columns: auto auto minmax(0, 1fr) auto;
    gap: var(--spacingHorizontalS);
    align-items: start;
    padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
    border-radius: var(--borderRadiusMedium);
    border: var(--strokeWidthThin) solid transparent;
  }

  .mark .pick {
    margin-top: 3px;
  }

  .look-view.fullscreen {
    position: fixed;
    inset: 0;
    z-index: 90;
    background: var(--colorNeutralBackground1);
  }

  .mark.highlight {
    background: var(--colorNeutralBackground2);
    border-color: var(--colorNeutralStroke1);
  }

  .chip {
    width: 10px;
    height: 10px;
    margin-top: 4px;
    border-radius: 2px;
  }

  .chip.area {
    background: var(--colorNeutralForeground3);
  }

  .chip.candidate {
    background: var(--colorPaletteYellowBackground3);
  }

  .chip.hit {
    background: var(--colorPaletteGreenBackground3);
  }

  .chip.target {
    background: var(--colorPaletteRedBackground3);
  }

  .mark-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    font-size: var(--fontSizeBase200);
  }

  .role {
    color: var(--colorNeutralForeground1);
  }

  .detail {
    color: var(--colorNeutralForeground3);
  }

  .reading {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: var(--spacingHorizontalXS);
    margin-top: 2px;
    padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
    background: var(--colorNeutralBackground3);
    border-radius: var(--borderRadiusSmall);
  }

  .tag {
    color: var(--colorNeutralForeground3);
    font-size: var(--fontSizeBase100);
  }

  code {
    font-family: var(--fontFamilyMonospace);
    font-size: var(--fontSizeBase200);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .short {
    color: var(--colorPaletteDarkOrangeForeground1);
  }

  .score {
    color: var(--colorNeutralForeground2);
    font-size: var(--fontSizeBase200);
    white-space: nowrap;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--spacingHorizontalXS);
    padding: var(--spacingVerticalS) var(--spacingHorizontalL);
    border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
  }

  @media (max-width: 760px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr) minmax(120px, auto);
    }
  }
`;