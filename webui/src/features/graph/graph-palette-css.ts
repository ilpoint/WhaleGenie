import { css } from 'lit';

export const editorPaletteCss = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      background: var(--shell-sidebar-surface);
    }

    .sources {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
      gap: 2px;
      padding: var(--spacingVerticalS) var(--spacingHorizontalS) var(--spacingVerticalXS);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }

    .source {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-width: 0;
      min-height: 44px;
      padding: var(--spacingVerticalXS) 2px;
      border: var(--strokeWidthThin) solid transparent;
      border-radius: var(--borderRadiusMedium);
      background: transparent;
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
      line-height: 1.2;
      text-align: center;
      cursor: pointer;
    }

    .source:hover {
      background: var(--colorSubtleBackgroundHover);
      color: var(--colorNeutralForeground1);
    }

    .source[aria-selected='true'] {
      background: var(--colorBrandBackground2);
      border-color: var(--colorBrandStroke1);
      color: var(--colorBrandForeground2);
    }

    .source:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -1px;
    }

    .source svg {
      width: 14px;
      height: 14px;
    }

    .body {
      display: flex;
      flex: 1;
      min-height: 0;
    }

    .rail {
      width: 64px;
      flex: none;
      overflow-y: auto;
      border-right: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      padding: var(--spacingVerticalXS) 3px;
    }

    .rail button {
      --edge: var(--colorBrandStroke1);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      width: 100%;
      min-height: 46px;
      padding: 2px;
      border: var(--strokeWidthThin) solid transparent;
      border-radius: var(--borderRadiusMedium);
      background: transparent;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      line-height: 1.2;
      cursor: pointer;
    }

    .rail button:hover {
      background: var(--colorSubtleBackgroundHover);
      color: var(--colorNeutralForeground1);
    }

    .rail button[aria-pressed='true'] {
      background: color-mix(in srgb, var(--edge) 16%, var(--colorNeutralBackground1));
      border-color: var(--edge);
      color: var(--colorNeutralForeground1);
    }

    .rail button[data-category] svg {
      color: var(--edge);
    }

    .rail button:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -1px;
    }

    .rail svg {
      width: 16px;
      height: 16px;
    }

    .items {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
    }

    .search {
      flex: none;
      margin: var(--spacingVerticalXS) var(--spacingHorizontalS) 0;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-bottom: var(--strokeWidthThicker) solid var(--colorNeutralStrokeAccessible);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
      font: inherit;
      font-size: var(--fontSizeBase200);
    }

    .search:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -1px;
    }

    .search::placeholder {
      color: var(--colorNeutralForeground4);
    }

    .scroll {
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS) var(--spacingVerticalM);
    }

    .section-title {
      margin: var(--spacingVerticalS) 0 var(--spacingVerticalXS);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      font-weight: var(--fontWeightSemibold);
      letter-spacing: .02em;
    }

    .section-title:first-child {
      margin-top: 2px;
    }

    .cards {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }

    .card {
      --edge: var(--colorNeutralStrokeAccessible);
      box-sizing: border-box;
      align-items: center;
      justify-content: center;
      gap: 4px;
      width: 100%;
      height: 34px;
      min-height: 34px;
      padding: 0 var(--spacingHorizontalS);
      border-color: var(--edge);
      border-radius: var(--borderRadiusLarge);
      text-align: center;
      white-space: nowrap;
    }

    .card > span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .card:hover {
      background: color-mix(in srgb, var(--edge) 9%, var(--colorNeutralBackground1));
      border-color: var(--edge);
    }

    .card:active {
      background: color-mix(in srgb, var(--edge) 14%, var(--colorNeutralBackground1));
      border-color: var(--edge);
    }

    .card[aria-pressed='true'] {
      background: color-mix(in srgb, var(--edge) 17%, var(--colorNeutralBackground1));
      border-color: var(--edge);
      color: var(--colorNeutralForeground1);
    }

    :is(.card, .rail button)[data-category='Control'] {
      --edge: var(--colorPaletteBlueBorderActive);
    }

    :is(.card, .rail button)[data-category='Input'] {
      --edge: var(--colorPaletteLightTealBorderActive);
    }

    :is(.card, .rail button)[data-category='Vision'] {
      --edge: var(--colorPaletteGreenBorderActive);
    }

    :is(.card, .rail button)[data-category='Ocr'] {
      --edge: var(--colorPalettePurpleBorderActive);
    }

    :is(.card, .rail button)[data-category='Uia'] {
      --edge: var(--colorPaletteCornflowerBorderActive);
    }

    :is(.card, .rail button)[data-category='Browser'] {
      --edge: var(--colorPaletteGoldBorderActive);
    }

    :is(.card, .rail button)[data-category='Script'] {
      --edge: var(--colorPaletteDarkOrangeBorderActive);
    }

    :is(.card, .rail button)[data-category='Process'] {
      --edge: var(--colorPaletteCranberryBorderActive);
    }

    :is(.card, .rail button)[data-category='Window'] {
      --edge: var(--colorPaletteNavyBorderActive);
    }

    :is(.card, .rail button)[data-category='Data'] {
      --edge: var(--colorPaletteLavenderBorderActive);
    }

    :is(.card, .rail button)[data-category='File'] {
      --edge: var(--colorPaletteMarigoldBorderActive);
    }

    :is(.card, .rail button)[data-category='Clipboard'] {
      --edge: var(--colorPalettePinkBorderActive);
    }

    :is(.card, .rail button)[data-category='System'] {
      --edge: var(--colorPalettePlatinumBorderActive);
    }

    .sub-card {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalXS);
      width: 100%;
      min-height: 34px;
      margin-bottom: var(--spacingVerticalXS);
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase200);
      text-align: left;
      cursor: pointer;
    }

    .sub-card:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .sub-card .meta {
      display: block;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
    }

    .sub-card:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -1px;
    }

    .public-hint {
      margin: 0 0 var(--spacingVerticalS);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      line-height: 1.4;
    }

    .public-manage {
      display: flex;
      justify-content: center;
      width: 100%;
      margin-top: var(--spacingVerticalS);
      font-size: var(--fontSizeBase100);
    }

    .sub-tools {
      display: flex;
      gap: var(--spacingHorizontalXS);
      margin-bottom: var(--spacingVerticalS);
    }

    .sub-tools .link-button {
      display: inline-flex;
      flex: 1;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-width: 0;
    }

    .sub-tools .link-button svg {
      width: 12px;
      height: 12px;
      flex: none;
    }

    .sub-tools .link-button:disabled {
      color: var(--colorNeutralForegroundDisabled);
      cursor: default;
    }

    .sub-row {
      gap: 0;
      padding: 0;
      cursor: default;
    }

    .sub-row .sub-open {
      display: flex;
      flex: 1;
      align-items: center;
      gap: var(--spacingHorizontalXS);
      min-width: 0;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
      border: none;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: var(--fontSizeBase200);
      text-align: left;
      cursor: pointer;
    }

    .sub-row .sub-open:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -1px;
    }

    .sub-row .sub-open span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sub-row .sub-open svg {
      width: 13px;
      height: 13px;
      flex: none;
    }

    .sub-row .sub-remove {
      flex: none;
      width: 28px;
      height: 28px;
      margin-right: 2px;
      color: var(--colorNeutralForeground3);
    }

    .sub-row .sub-remove:hover {
      color: var(--colorPaletteRedForeground1);
    }

    .empty {
      padding: var(--spacingVerticalL) var(--spacingHorizontalS);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
      line-height: 1.45;
      text-align: center;
    }

    .record-panel {
      flex: none;
      display: grid;
      gap: var(--spacingVerticalS);
      max-height: min(380px, 55vh);
      overflow-y: auto;
      padding: var(--spacingVerticalS) var(--spacingHorizontalS);
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      background: var(--colorNeutralBackground2);
      animation: record-panel-rise var(--editor-motion-normal) cubic-bezier(.2, .8, .2, 1);
      transform-origin: bottom;
    }

    .record-panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--spacingHorizontalS);
      min-width: 0;
    }

    .record-panel-head h3 {
      margin: 0;
      overflow: hidden;
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
      font-weight: var(--fontWeightSemibold);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .record-close {
      display: grid;
      place-items: center;
      width: 26px;
      height: 26px;
      flex: none;
      padding: 0;
      border: none;
      border-radius: var(--borderRadiusMedium);
      background: transparent;
      color: var(--colorNeutralForeground2);
      cursor: pointer;
    }

    .record-close:hover {
      background: var(--colorSubtleBackgroundHover);
      color: var(--colorNeutralForeground1);
    }

    .record-close:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -1px;
    }

    .record-close svg {
      width: 14px;
      height: 14px;
    }

    .record-panel .two {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--spacingVerticalXS) var(--spacingHorizontalS);
    }

    .record-panel .record-toggle {
      align-items: flex-start;
      min-width: 0;
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase100);
      line-height: 1.3;
    }

    .record-panel .record-toggle input {
      flex: none;
      margin: 1px 0 0;
    }

    .record-panel .record-toggle span {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .record-panel :disabled {
      color: var(--colorNeutralForegroundDisabled);
    }

    .record-error {
      margin: 0;
      color: var(--colorStatusDangerForeground1);
      font-size: var(--fontSizeBase100);
      line-height: 1.35;
    }

    .record-action {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--spacingHorizontalS);
      min-height: 34px;
      padding: 0 var(--spacingHorizontalM);
      border: var(--strokeWidthThin) solid var(--colorBrandStroke1);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorBrandBackground);
      color: var(--colorNeutralForegroundOnBrand);
      font-size: var(--fontSizeBase200);
      font-weight: var(--fontWeightSemibold);
      cursor: pointer;
    }

    .record-action:hover {
      background: var(--colorBrandBackgroundHover);
    }

    .record-action:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: 1px;
    }

    .record-action[data-recording='true'] {
      border-color: var(--colorPaletteRedBorder2);
      background: var(--colorPaletteRedBackground3);
    }

    .record-action[data-recording='true'] .record-stop {
      animation: record-pulse 1.2s ease-in-out infinite alternate;
    }

    .record-chevron {
      display: grid;
      place-items: center;
      width: 14px;
      height: 14px;
      transform: rotate(0deg);
      transition: transform var(--editor-motion-fast) ease;
    }

    .record-chevron svg {
      width: 12px;
      height: 12px;
    }

    .record[data-open='true'] .record-chevron {
      transform: rotate(180deg);
    }

    @keyframes record-panel-rise {
      from {
        max-height: 0;
        opacity: 0;
        transform: translateY(10px) scaleY(.92);
      }

      to {
        max-height: min(380px, 55vh);
        opacity: 1;
        transform: translateY(0) scaleY(1);
      }
    }

    .footer {
      flex: none;
      display: grid;
      gap: var(--spacingVerticalXS);
      padding: var(--spacingVerticalS) var(--spacingHorizontalS);
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }

    .footer .hint {
      font-size: var(--fontSizeBase100);
      line-height: 1.35;
    }

    .record {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--spacingHorizontalS);
      min-height: 30px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase200);
      cursor: pointer;
    }

    .record:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .record:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -1px;
    }

    .record[disabled] {
      color: var(--colorNeutralForegroundDisabled);
      cursor: default;
    }

    .record-dot,
    .record-stop {
      width: 10px;
      height: 10px;
      flex: none;
    }

    .record-dot {
      border-radius: 50%;
      background: var(--colorPaletteRedBackground3);
    }

    .record-stop {
      background: var(--colorNeutralForegroundOnBrand);
    }

    .record[data-recording='true'] {
      border-color: var(--colorPaletteRedBorder2);
      background: var(--colorPaletteRedBackground3);
      color: var(--colorNeutralForegroundOnBrand);
    }

    .record[data-recording='true'] .record-stop {
      animation: record-pulse 1.2s ease-in-out infinite alternate;
    }

    .record-count {
      font-size: var(--fontSizeBase100);
      opacity: .85;
    }

    @keyframes record-pulse {
      from { opacity: 1; }
      to { opacity: .35; }
    }

    .footer .hint,
    .record-panel .hint {
      margin: 0;
      color: var(--colorNeutralForeground3);
    }

    .sub-card {
      flex-direction: column;
      align-items: stretch;
      gap: 2px;
    }

    .sub-card .sub-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .record-panel .record-field {
      display: grid;
      gap: var(--spacingVerticalXS);
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
    }

    .record-panel .record-field select,
    .record-panel .record-field input {
      width: 100%;
      min-width: 0;
    }

    .record-panel .record-count {
      margin: 0;
      color: var(--colorNeutralForeground2);
      text-align: center;
    }

    @media (prefers-reduced-motion: reduce) {
      .record-panel {
        animation: none;
      }

      .record-chevron {
        transition: none;
      }

      .record[data-recording='true'] .record-stop,
      .record-action[data-recording='true'] .record-stop {
        animation: none;
      }
    }
  `;
