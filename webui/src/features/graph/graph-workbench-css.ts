import { css } from 'lit';

/** The workbench element's own layout: the canvas column and its breadcrumb trail. */
export const workbenchCss = css`
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-rows: minmax(0, 1fr);
      height: 100%;
      min-height: 0;
      position: relative;
    }
    .main {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-width: 0;
      min-height: 0;
    }
    .canvas {
      position: relative;
      flex: 1;
      min-width: 0;
      min-height: 0;
    }
    .canvas > .react-flow {
      position: absolute;
      inset: 0;
    }
`;
