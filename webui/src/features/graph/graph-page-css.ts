import { css } from 'lit';

/**
 * The shell around the canvas: the action library on the left, the centre with its toolbar and
 * canvas, and the inspector on the right. It only lays the columns out; each column brings its own
 * controls.
 */
export const graphPageCss = css`
  :host {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
    color: var(--colorNeutralForeground1);
    background: var(--colorNeutralBackground1);
    font-family: var(--fontFamilyBase);
  }

  .workspace {
    display: flex;
    flex: 1;
    min-height: 0;
    min-width: 0;
  }

  .palette-column {
    flex: none;
    width: 280px;
    min-height: 0;
    overflow: hidden;
    border-right: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
  }

  .palette-column wg-graph-palette {
    height: 100%;
    min-height: 0;
  }

  .center {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .canvas {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }

  .inspector {
    flex: none;
    min-width: 0;
    min-height: 0;
  }
`;
