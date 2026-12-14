import { css } from 'lit';
import { editorBase } from './graph-shell-css.js';

/**
 * What every part of the inspector column shares: the section heading, the quiet lines (a hint,
 * an empty list), the line a refusal is written on and the small badge a variable wears. Each
 * part adds its own layout; the controls themselves are the editor's shared vocabulary.
 */
export const inspectorBase = [
  editorBase,
  css`
    h3 {
      margin: var(--spacingVerticalM) 0 var(--spacingVerticalXS);
      color: var(--colorNeutralForeground1);
      font-size: var(--fontSizeBase300);
      font-weight: 600;
    }
    .hint,
    .empty {
      margin: 0;
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
    }
    .problem {
      margin: 0;
      color: var(--colorStatusDangerForeground1);
      font-size: var(--fontSizeBase200);
    }
    .badge {
      padding: 0 var(--spacingHorizontalXS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusSmall);
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase100);
    }
    button {
      min-height: 28px;
      padding: 0 var(--spacingHorizontalS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground3);
      cursor: default;
    }
    button:disabled {
      color: var(--colorNeutralForeground3);
      cursor: not-allowed;
    }
  `,
];
