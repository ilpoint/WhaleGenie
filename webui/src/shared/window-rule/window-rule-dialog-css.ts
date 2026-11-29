import { css } from 'lit';
import { scrollbarRules } from '../scrollbars.js';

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
      width: min(820px, 100%);
      max-height: min(680px, 100%);
      display: grid;
      grid-template-rows: auto minmax(0, 1fr) auto;
      overflow: hidden;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusLarge);
      background: var(--colorNeutralBackground1);
      box-shadow: var(--shadow16);
    }

    h2 {
      margin: 0;
      font-size: var(--fontSizeBase400);
      font-weight: var(--fontWeightSemibold);
    }

    .dialog-head {
      display: flex;
      align-items: flex-start;
      gap: var(--spacingHorizontalM);
      padding: var(--spacingVerticalL) var(--spacingHorizontalL) var(--spacingVerticalM);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }

    .head-icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: var(--borderRadiusMedium);
      background: var(--colorBrandBackground2);
      color: var(--colorBrandForeground1);
    }

    .head-icon svg {
      width: 20px;
      height: 20px;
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
      line-height: 1.45;
    }

    .body {
      display: grid;
      grid-template-columns: minmax(250px, 0.85fr) minmax(320px, 1.15fr);
      min-height: 0;
      overflow: hidden;
    }

    .panel {
      display: grid;
      gap: var(--spacingVerticalS);
      min-height: 0;
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      align-content: start;
    }

    .list-panel {
      grid-template-rows: auto auto minmax(0, 1fr) auto;
      border-right: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      background: var(--colorNeutralBackground2);
    }

    .detail-panel {
      overflow: auto;
    }

    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--spacingHorizontalS);
    }

    .panel-head h3 {
      margin: 0;
      font-size: var(--fontSizeBase300);
      font-weight: var(--fontWeightSemibold);
    }

    .count {
      display: grid;
      place-items: center;
      min-width: 22px;
      height: 20px;
      padding: 0 var(--spacingHorizontalXS);
      border-radius: var(--borderRadiusCircular);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
    }

    .search {
      position: relative;
      display: block;
    }

    .search input {
      width: 100%;
      padding-left: 30px;
      font: inherit;
    }

    .search-icon {
      position: absolute;
      left: 8px;
      top: 50%;
      display: inline-flex;
      transform: translateY(-50%);
      color: var(--colorNeutralForeground3);
      pointer-events: none;
    }

    .search-icon svg {
      width: 14px;
      height: 14px;
    }

    .windows {
      display: grid;
      gap: 2px;
      min-height: 120px;
      overflow: auto;
      align-content: start;
    }

    .window {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      width: 100%;
      padding: 6px var(--spacingHorizontalS);
      border: var(--strokeWidthThin) solid transparent;
      border-radius: var(--borderRadiusMedium);
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: default;
    }

    .window:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .window[data-selected='true'] {
      border-color: var(--colorBrandStroke1);
      background: var(--colorBrandBackground2);
    }

    .window-mark,
    .selection-icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 30px;
      height: 30px;
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground2);
    }

    .window-mark svg,
    .selection-icon svg {
      width: 16px;
      height: 16px;
    }

    .window-text {
      display: grid;
      gap: 1px;
      flex: 1;
      min-width: 0;
    }

    .window strong {
      overflow: hidden;
      font-size: var(--fontSizeBase300);
      font-weight: var(--fontWeightSemibold);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .window-text span {
      overflow: hidden;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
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

    .empty {
      display: grid;
      place-items: center;
      gap: var(--spacingVerticalS);
      padding: var(--spacingVerticalL) var(--spacingHorizontalS);
      text-align: center;
    }

    .empty-icon {
      display: inline-flex;
      color: var(--colorNeutralForeground4);
    }

    .empty-icon svg {
      width: 24px;
      height: 24px;
    }

    .panel-actions {
      padding-top: var(--spacingVerticalS);
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }

    .panel-actions .pick {
      width: 100%;
    }

    .selection {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      padding: var(--spacingVerticalS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground2);
    }

    .selection-text {
      display: grid;
      gap: 2px;
      min-width: 0;
    }

    .selection-text strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .selection-text span {
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
      line-height: 1.4;
    }

    .field {
      display: grid;
      gap: var(--spacingVerticalXS);
      min-width: 0;
    }

    .field > span {
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
    }

    .field select,
    .field input {
      width: 100%;
      min-height: 32px;
      font: inherit;
    }

    .checks {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--spacingHorizontalS);
    }

    .checks label {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase200);
    }

    .checks input {
      accent-color: var(--colorBrandBackground);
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

    .error {
      margin: 0;
      color: var(--colorPaletteRedForeground1);
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: var(--spacingHorizontalS);
    }

    .dialog-actions {
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      background: var(--colorNeutralBackground1);
    }

    .actions .left {
      margin-right: auto;
    }

    input,
    select {
      font: inherit;
    }

    @media (max-width: 760px) {
      .dialog {
        max-height: 100%;
      }

      .body {
        grid-template-columns: minmax(0, 1fr);
        overflow: auto;
      }

      .list-panel {
        border-right: none;
        border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      }

      .detail-panel {
        overflow: visible;
      }

      .checks {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    ${scrollbarRules}
  `;
