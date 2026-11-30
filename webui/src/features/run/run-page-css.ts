import { css } from 'lit';
import { scrollbarRules } from '../../shared/scrollbars.js';

export const runPageCss = css`
    :host {
      display: grid;
      grid-template-columns: 120px minmax(0, 1fr);
      gap: var(--spacingHorizontalL);
      padding: 16px 20px;
      height: 100%;
      min-height: 0;
      box-sizing: border-box;
      overflow: hidden;
      background: transparent;
      color: var(--colorNeutralForeground1);
    }

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }

    h1 {
      margin: 0;
      font-size: var(--fontSizeBase500);
      font-weight: var(--fontWeightSemibold);
    }

    .side {
      display: grid;
      grid-template-rows: auto auto minmax(0, 1fr) auto;
      gap: var(--spacingVerticalS);
      min-width: 0;
      min-height: 0;
      padding: var(--spacingVerticalM) var(--spacingHorizontalXS);
      overflow: hidden;
      border-radius: var(--borderRadiusLarge);
      background: var(--shell-sidebar-surface);
    }

    .macro-search input {
      width: 100%;
      min-height: 30px;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
      font: inherit;
    }

    .macros {
      display: grid;
      align-content: start;
      gap: 2px;
      min-height: 0;
      overflow-y: auto;
    }

    .macro-group {
      overflow: hidden;
      padding: var(--spacingVerticalS) 2px 2px;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .macro-row {
      display: grid;
      grid-template-columns: 8px minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--spacingHorizontalS);
      width: 100%;
      min-height: 34px;
      padding: 4px var(--spacingHorizontalXS);
      border: 0;
      border-left: 3px solid transparent;
      border-radius: var(--borderRadiusSmall);
      background: transparent;
      color: var(--colorNeutralForeground1);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .macro-row:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .macro-row.active {
      border-left-color: var(--colorBrandStroke1);
      background: var(--colorBrandBackground2);
    }

    .macro-row:disabled {
      cursor: default;
      opacity: 1;
    }

    .macro-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--colorNeutralForeground4);
    }

    .macro-dot.enabled {
      background: var(--colorPaletteGreenBackground3);
    }

    .macro-dot.disabled {
      background: var(--colorNeutralForeground4);
    }

    .macro-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .macro-running {
      width: 6px;
      height: 6px;
      overflow: hidden;
      border-radius: var(--borderRadiusCircular);
      background: var(--colorBrandBackground);
      font-size: 0;
      color: transparent;
    }

    .triggers {
      min-height: 0;
      max-height: 210px;
      padding-top: var(--spacingVerticalS);
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      overflow-y: auto;
    }

    .triggers summary {
      cursor: pointer;
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
    }

    .triggers .count {
      margin-left: 4px;
      color: var(--colorNeutralForeground3);
    }

    .trigger-list {
      display: grid;
      gap: var(--spacingVerticalXS);
      margin-top: var(--spacingVerticalXS);
    }

    .trigger-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 2px var(--spacingHorizontalS);
      padding: 4px 0;
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
    }

    .trigger-row .name {
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
    }

    .trigger-row .detail {
      grid-column: 1 / -1;
    }

    .workspace {
      display: grid;
      grid-template-rows: auto auto auto minmax(0, 1fr);
      gap: var(--spacingVerticalM);
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }

    .workspace > .error {
      grid-row: 1;
    }

    .command-bar {
      grid-row: 2;
    }

    .context {
      grid-row: 3;
    }

    .debug-grid {
      grid-row: 4;
      height: 100%;
    }

    .banner {
      margin: 0;
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      border: var(--strokeWidthThin) solid var(--colorPaletteRedBorder2);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorPaletteRedBackground1);
      color: var(--colorPaletteRedForeground1);
      font-size: var(--fontSizeBase200);
    }

    .command-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--spacingHorizontalM);
      min-width: 0;
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      border: var(--strokeWidthThin) solid var(--editor-card-border);
      border-radius: var(--borderRadiusMedium);
      background: var(--editor-card-surface);
      box-shadow: var(--shadow2);
    }

    .command-identity {
      display: grid;
      min-width: 130px;
      max-width: 280px;
    }

    .eyebrow {
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      line-height: 1.3;
    }

    .loaded-name {
      overflow: hidden;
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase300);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .run-status {
      display: inline-flex;
      align-items: center;
      gap: var(--spacingHorizontalXS);
      min-width: 0;
      max-width: 260px;
      padding: 3px 8px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: 999px;
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
    }

    .run-status .status-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .run-status .status-icon svg {
      display: block;
      width: 12px;
      height: 12px;
    }

    .run-status.is-running {
      border-color: var(--colorBrandStroke2);
      background: var(--colorBrandBackground2);
      color: var(--colorBrandForeground2);
    }

    .run-status.is-paused {
      border-color: var(--colorPaletteYellowBorder2);
      background: var(--colorPaletteYellowBackground1);
      color: var(--colorPaletteYellowForeground1);
    }

    .run-status.is-done {
      border-color: var(--colorPaletteGreenBorder2);
      background: var(--colorPaletteGreenBackground1);
      color: var(--colorPaletteGreenForeground1);
    }

    .run-status.is-failed {
      border-color: var(--colorPaletteRedBorder2);
      background: var(--colorPaletteRedBackground1);
      color: var(--colorPaletteRedForeground1);
    }

    .command-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalXS);
      margin-left: auto;
    }

    .context {
      display: grid;
      gap: var(--spacingVerticalS);
      min-width: 0;
    }

    .swap {
      margin: 0;
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      border-left: var(--strokeWidthThick) solid var(--colorBrandStroke1);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground2);
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
    }

    .args,
    .ask {
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground1);
    }

    .args h3 {
      margin: 0 0 var(--spacingVerticalXS);
      font-size: var(--fontSizeBase300);
      font-weight: var(--fontWeightSemibold);
    }

    .args-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
      gap: var(--spacingVerticalS) var(--spacingHorizontalM);
    }

    .arg {
      display: grid;
      gap: 3px;
      min-width: 0;
    }

    .arg-label {
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
    }

    .arg.missing .arg-label {
      color: var(--colorPaletteRedForeground1);
    }

    .arg input {
      min-height: 30px;
    }

    .ask {
      display: grid;
      gap: var(--spacingVerticalS);
      border-color: var(--colorBrandStroke1);
      background: var(--colorNeutralBackground2);
    }

    .ask-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalS);
    }

    .debug-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 340px;
      grid-template-rows: minmax(0, 1fr) 200px;
      gap: var(--spacingHorizontalM);
      min-width: 0;
      min-height: 0;
    }

    .steps,
    .inspector,
    .log {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      border: var(--strokeWidthThin) solid var(--editor-card-border);
      border-radius: var(--borderRadiusMedium);
      background: var(--editor-card-surface);
      box-shadow: var(--shadow2);
    }

    .steps {
      grid-column: 1;
      grid-row: 1;
    }

    .inspector {
      grid-column: 2;
      grid-row: 1;
    }

    .log {
      grid-column: 1 / span 2;
      grid-row: 2;
    }

    .pane-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--spacingHorizontalS);
      min-height: 38px;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalM);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      background: var(--colorNeutralBackground2);
    }

    .pane-head h2 {
      display: inline-flex;
      align-items: baseline;
      gap: 5px;
      margin: 0;
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase300);
      font-weight: var(--fontWeightSemibold);
    }

    .count {
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      font-weight: var(--fontWeightRegular);
    }

    .step-filter,
    .log-filter {
      min-width: 0;
      flex: 1 1 120px;
    }

    .step-filter input,
    .log-filter input,
    .variable-search input {
      width: 100%;
      min-height: 28px;
      padding: 2px var(--spacingHorizontalS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase200);
    }

    .follow-toggle,
    .ghost {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 26px;
      padding: 2px 6px;
      border: var(--strokeWidthThin) solid transparent;
      border-radius: var(--borderRadiusSmall);
      background: transparent;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      cursor: pointer;
    }

    .follow-toggle:hover,
    .ghost:hover {
      background: var(--colorNeutralBackground1Hover);
      color: var(--colorNeutralForeground1);
    }

    .follow-toggle.active {
      border-color: var(--colorNeutralStroke2);
      background: var(--colorNeutralBackground1);
      color: var(--colorBrandForeground2);
    }

    .follow-toggle svg,
    .ghost svg {
      width: 13px;
      height: 13px;
    }

    .steps-scroll,
    .inspector-scroll,
    .log-scroll {
      min-height: 0;
      overflow-y: auto;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
    }

    .step {
      display: grid;
      grid-template-columns: 16px minmax(0, 1fr);
      gap: var(--spacingHorizontalXS);
      align-items: start;
      min-width: 0;
      padding: 5px 6px;
      border-left: 3px solid transparent;
      border-radius: var(--borderRadiusSmall);
    }

    .step:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .step.is-current {
      border-left-color: var(--colorBrandStroke1);
      background: var(--colorBrandBackground2);
    }

    .step.is-failed {
      border-left-color: var(--colorPaletteRedBorder2);
    }

    .break {
      width: 14px;
      height: 14px;
      margin-top: 3px;
      padding: 0;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: 50%;
      background: transparent;
      cursor: pointer;
    }

    .break:hover {
      border-color: var(--colorPaletteRedBorder2);
    }

    .break.on {
      border-color: var(--colorPaletteRedBorder2);
      background: var(--colorPaletteRedBackground3);
    }

    .break-placeholder {
      display: block;
      width: 14px;
    }

    .step-body {
      min-width: 0;
    }

    .step-line {
      display: flex;
      align-items: baseline;
      gap: var(--spacingHorizontalXS);
      min-width: 0;
    }

    .step-state {
      flex: none;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--colorNeutralForeground4);
    }

    .step.is-done .step-state {
      background: var(--colorPaletteGreenBackground3);
    }

    .step.is-failed .step-state {
      background: var(--colorPaletteRedBackground3);
    }

    .step.is-skipped .step-state {
      background: var(--colorPaletteYellowBackground3);
    }

    .step.is-current .step-state {
      background: var(--colorBrandBackground);
      box-shadow: 0 0 0 2px var(--colorBrandBackground2);
    }

    .step .label {
      min-width: 0;
      overflow-wrap: anywhere;
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase200);
    }

    .step.is-current .label {
      font-weight: var(--fontWeightSemibold);
    }

    .step .time {
      margin-left: auto;
      color: var(--colorNeutralForeground3);
      font-family: var(--fontFamilyMonospace);
      font-size: var(--fontSizeBase100);
      white-space: nowrap;
    }

    .step .detail,
    .step .condition {
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      overflow-wrap: anywhere;
    }

    .step .outcome {
      color: var(--colorPaletteGreenForeground1);
      font-size: var(--fontSizeBase100);
    }

    .step.is-failed .outcome {
      color: var(--colorPaletteRedForeground1);
    }

    .step .result {
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase100);
      overflow-wrap: anywhere;
    }

    .step .error {
      color: var(--colorPaletteRedForeground1);
    }

    .step-look {
      display: block;
      width: 64px;
      height: 36px;
      margin-top: 4px;
      padding: 0;
      overflow: hidden;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground3);
      cursor: zoom-in;
    }

    .step-look img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      image-rendering: pixelated;
    }

    .step-look .look-icon {
      display: grid;
      place-items: center;
      height: 100%;
      color: var(--colorNeutralForeground3);
    }

    .step-look .look-icon svg {
      width: 16px;
      height: 16px;
    }

    .rule {
      display: grid;
      grid-template-columns: 60px minmax(0, 1fr);
      gap: var(--spacingHorizontalS);
      margin-top: var(--spacingVerticalXS);
    }

    .rule input {
      min-height: 26px;
      padding: 2px 6px;
      font-size: var(--fontSizeBase200);
    }

    .condition-field {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--spacingHorizontalXS);
      min-width: 0;
      min-height: 26px;
      padding: 2px 4px 2px 6px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase200);
      text-align: left;
      cursor: pointer;
    }

    .condition-field:hover {
      border-color: var(--colorNeutralStrokeAccessible);
      background: var(--colorNeutralBackground1Hover);
    }

    .condition-value,
    .condition-placeholder {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .condition-placeholder {
      color: var(--colorNeutralForeground3);
    }

    .value-chip {
      flex: none;
      padding: 1px 5px;
      border-radius: var(--borderRadiusSmall);
      background: var(--colorBrandBackground2);
      color: var(--colorBrandForeground2);
      font-size: var(--fontSizeBase100);
    }

    .choices {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
      margin-top: 3px;
    }

    .choice {
      padding: 1px 5px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase100);
      cursor: pointer;
    }

    .choice:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .inspector-tabs {
      display: flex;
      gap: 2px;
      margin-left: auto;
    }

    .inspector-tabs button {
      padding: 3px 8px;
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
      cursor: pointer;
    }

    .inspector-tabs button.active {
      border-bottom-color: var(--colorBrandStroke1);
      color: var(--colorNeutralForeground1);
    }

    .inspector-scroll {
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
    }

    .vars {
      display: grid;
      gap: var(--spacingVerticalXS);
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase300);
      line-height: 1.45;
    }

    .variable-search {
      display: block;
      margin-bottom: var(--spacingVerticalXS);
    }

    .vars h4 {
      margin: var(--spacingVerticalS) 0 2px;
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
      font-weight: var(--fontWeightSemibold);
    }

    .rate {
      display: flex;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalS);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
    }

    .rate .pair {
      color: var(--colorNeutralForeground2);
    }

    .watch-grid,
    .var-grid {
      display: grid;
      grid-template-columns: minmax(90px, 1fr) 70px minmax(0, 1.4fr);
      gap: 5px var(--spacingHorizontalS);
      font-size: var(--fontSizeBase300);
      line-height: 1.45;
    }

    .watch,
    .var {
      display: contents;
    }

    .watch span:last-child,
    .var span:last-child {
      overflow-wrap: anywhere;
      color: var(--colorNeutralForeground2);
    }

    .watch span:first-child,
    .var span:first-child {
      color: var(--colorNeutralForeground2);
      font-family: var(--fontFamilyMonospace);
      overflow-wrap: anywhere;
    }

    .looks {
      display: grid;
      gap: var(--spacingVerticalS);
      min-width: 0;
    }

    .look-card {
      display: grid;
      gap: var(--spacingVerticalXS);
      padding: var(--spacingVerticalXS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground2);
    }

    .look-preview {
      display: block;
      min-width: 0;
      padding: 0;
      overflow: hidden;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground3);
      cursor: zoom-in;
    }

    .look-preview img {
      display: block;
      width: 100%;
      max-height: 120px;
      object-fit: contain;
      image-rendering: pixelated;
    }

    .look-copy {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      font-size: var(--fontSizeBase100);
    }

    .look-step,
    .look-detail {
      color: var(--colorNeutralForeground3);
      overflow-wrap: anywhere;
    }

    .look-summary {
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase200);
    }

    .look-count {
      color: var(--colorNeutralForeground2);
    }

    .look-pinned {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
    }

    .look-thumbs {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--spacingHorizontalXS);
    }

    .look-thumb {
      display: grid;
      gap: 2px;
      min-width: 0;
      padding: 2px;
      overflow: hidden;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      cursor: pointer;
      text-align: left;
    }

    .look-thumb.active {
      border-color: var(--colorBrandStroke1);
      color: var(--colorNeutralForeground2);
    }

    .look-thumb:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .look-thumb img {
      width: 100%;
      height: 54px;
      object-fit: cover;
      border-radius: 2px;
    }

    .look-thumb span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .look-modal {
      position: fixed;
      inset: 0;
      z-index: 80;
      display: grid;
      place-items: center;
      padding: var(--spacingHorizontalL);
      background: var(--colorNeutralBackground1);
    }

    .look-dialog {
      width: min(1180px, 100%);
      height: min(780px, 100%);
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusXLarge);
      background: var(--colorNeutralBackground1);
      box-shadow: var(--shadow28);
    }

    .look-dialog > wg-look-view {
      flex: 1;
      min-height: 0;
    }

    .look-error,
    .look-notice {
      margin: 0;
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      font-size: var(--fontSizeBase200);
    }

    .look-error {
      color: var(--colorPaletteRedForeground1);
    }

    .look-notice {
      color: var(--colorNeutralForeground2);
    }

    .log-filters {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
    }

    .log-filter-button {
      padding: 2px 6px;
      border: var(--strokeWidthThin) solid transparent;
      border-radius: var(--borderRadiusSmall);
      background: transparent;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase100);
      cursor: pointer;
    }

    .log-filter-button:hover {
      background: var(--colorNeutralBackground1Hover);
    }

    .log-filter-button.active {
      border-color: var(--colorNeutralStroke2);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
    }

    .copy-log {
      margin-left: auto;
    }

    .log-scroll {
      font-size: var(--fontSizeBase200);
    }

    .log-line {
      display: grid;
      grid-template-columns: 64px 58px minmax(0, 1fr);
      gap: var(--spacingHorizontalS);
      padding: 3px 2px;
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      font-size: var(--fontSizeBase100);
    }

    .log-line:first-child {
      border-top: none;
    }

    .log-line .time,
    .log-line .level {
      color: var(--colorNeutralForeground3);
      font-family: var(--fontFamilyMonospace);
    }

    .log-line .level {
      font-weight: var(--fontWeightSemibold);
    }

    .log-line.is-warn .level {
      color: var(--colorPaletteYellowForeground1);
    }

    .log-line.is-error .level {
      color: var(--colorPaletteRedForeground1);
    }

    .log-line .text {
      overflow-wrap: anywhere;
    }

    .hint {
      margin: 0;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
    }

    .error {
      color: var(--colorPaletteRedForeground1);
    }

    .empty-panel {
      display: grid;
      place-content: center;
      justify-items: center;
      gap: var(--spacingVerticalXS);
      min-height: 260px;
      padding: var(--spacingVerticalXXL);
      border: var(--strokeWidthThin) dashed var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusMedium);
      color: var(--colorNeutralForeground2);
      text-align: center;
    }

    @media (max-width: 1120px) {
      :host {
        grid-template-columns: 120px minmax(0, 1fr);
        gap: var(--spacingHorizontalM);
        padding: 12px;
      }

      .debug-grid {
        grid-template-columns: minmax(0, 1fr) 300px;
      }

      .command-actions {
        gap: 2px;
      }

      .command-actions fluent-button {
        min-width: 0;
      }
    }

    @media (max-width: 960px) {
      :host {
        grid-template-columns: 120px minmax(0, 1fr);
      }

      .debug-grid {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr) 240px 160px;
      }

      .inspector {
        grid-column: 1;
        grid-row: 2;
      }

      .log {
        grid-column: 1;
        grid-row: 3;
      }
    }

    ${scrollbarRules}
  `;