import { css } from 'lit';

export const windowRuleDialogCss = css`
    :host {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 80;
    }

    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 80;
      display: grid;
      place-items: center;
      padding: var(--spacingVerticalXL);
      background: var(--shell-scrim);
    }

    .dialog {
      width: min(760px, 100%);
      max-height: min(640px, 100%);
      display: grid;
      grid-template-rows: auto 1fr auto;
      gap: var(--spacingVerticalM);
      padding: var(--spacingVerticalL);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusLarge);
      background: var(--colorNeutralBackground1);
      box-shadow: var(--shadow16);
    }

    h2 {
      margin: 0;
      font-size: var(--fontSizeBase400);
    }

    .dialog-head {
      display: flex;
      align-items: flex-start;
      gap: var(--spacingHorizontalM);
    }

    .dialog-head > div {
      flex: 1;
      min-width: 0;
    }

    .dialog-head .close {
      display: grid;
      place-items: center;
      flex: none;
      width: 32px;
      height: 32px;
      padding: 0;
      border: none;
      border-radius: var(--borderRadiusMedium);
      background: transparent;
      color: var(--colorNeutralForeground1);
      cursor: default;
    }

    .dialog-head .close:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .dialog-head .close:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -2px;
    }

    .dialog-head .close svg {
      width: 16px;
      height: 16px;
    }

    .dialog:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -2px;
    }

    .hint {
      margin: 0;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
    }

    .body {
      display: grid;
      grid-template-columns: minmax(220px, 0.9fr) minmax(280px, 1.1fr);
      gap: var(--spacingHorizontalL);
      min-height: 0;
    }

    .panel {
      display: grid;
      gap: var(--spacingVerticalS);
      min-height: 0;
    }

    .windows {
      overflow: auto;
      min-height: 0;
      display: grid;
      align-content: start;
      gap: var(--spacingVerticalXS);
    }

    .window {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      width: 100%;
      text-align: left;
      padding: var(--spacingVerticalS) var(--spacingHorizontalS);
      border: var(--strokeWidthThin) solid transparent;
      border-radius: var(--borderRadiusMedium);
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: default;
    }

    .window-text {
      display: grid;
      gap: 2px;
      flex: 1;
      min-width: 0;
    }

    .window:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .window[data-selected='true'] {
      border-color: var(--colorBrandStroke1);
      background: var(--colorBrandBackground2);
    }

    .window strong {
      font-size: var(--fontSizeBase300);
      font-weight: var(--fontWeightSemibold);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .window-text span {
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .window .tick {
      display: inline-flex;
      flex: none;
      color: var(--colorBrandForeground1);
    }

    .window .tick svg {
      width: 14px;
      height: 14px;
    }

    .row {
      display: grid;
      grid-template-columns: 130px minmax(0, 1fr);
      align-items: center;
      gap: var(--spacingHorizontalM);
    }

    .row label {
      color: var(--colorNeutralForeground2);
    }

    .checks {
      display: flex;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalM);
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--spacingHorizontalS);
    }

    .actions .left {
      margin-right: auto;
    }

    .error {
      color: var(--colorPaletteRedForeground1);
      margin: 0;
    }

    .preview {
      display: grid;
      gap: 2px;
      padding: var(--spacingVerticalS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground2);
      font-size: var(--fontSizeBase100);
      color: var(--colorNeutralForeground2);
    }

    .preview strong {
      color: var(--colorNeutralForeground1);
    }

    input,
    select {
      font: inherit;
      width: 100%;
    }
  `;
