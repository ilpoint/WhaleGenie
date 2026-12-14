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
    .crumbs { display: flex; align-items: center; gap: var(--spacingHorizontalXS); min-height: 30px; padding: 0 var(--spacingHorizontalM); border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2); background: var(--colorNeutralBackground2); color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); }
    .crumb-back { border: 0; background: transparent; color: var(--colorBrandForeground2); font: inherit; cursor: default; }
    .crumb { padding: 0 var(--spacingHorizontalXS); border-left: var(--strokeWidthThin) solid var(--colorNeutralStroke1); }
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
