import { css } from 'lit';

/**
 * Slim scrollbars for every shadow root that opts in. Chromium ignores the `::-webkit-scrollbar`
 * pseudos once the standard `scrollbar-width`/`scrollbar-color` properties are set, so this keeps
 * only the pseudo family and leaves the standard properties untouched.
 */
export const scrollbarRules = css`
  *::-webkit-scrollbar {
    width: 10px;
    height: 10px;
  }

  *::-webkit-scrollbar-track {
    background: transparent;
  }

  *::-webkit-scrollbar-thumb {
    border: 2px solid transparent;
    border-radius: var(--borderRadiusCircular, 999px);
    background: color-mix(in srgb, var(--colorNeutralStroke1) 78%, transparent);
    background-clip: padding-box;
  }

  *::-webkit-scrollbar-thumb:hover {
    background: var(--colorNeutralStrokeAccessible);
    background-clip: padding-box;
  }

  *::-webkit-scrollbar-corner {
    background: transparent;
  }

  *::-webkit-scrollbar-button {
    display: none;
  }
`;
