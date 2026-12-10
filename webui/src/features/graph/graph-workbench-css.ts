import { css } from 'lit';

/** The workbench element's own layout: the canvas column, its breadcrumb trail and the parameter panel. */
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
    .crumbs {
      flex: none;
    }
    .crumbs {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 12px;
      overflow: auto;
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground2);
      border-bottom: 1px solid var(--colorNeutralStroke2);
      font-size: 12px;
    }
    .crumbs button {
      padding: 2px 4px;
      border: none;
      border-radius: var(--borderRadiusSmall, 2px);
      background: none;
      color: var(--colorBrandForeground2);
      font: inherit;
      cursor: pointer;
    }
    .crumbs button:hover {
      background: var(--colorNeutralBackground1Hover);
    }
    .crumbs .sep {
      color: var(--colorNeutralForeground3);
    }
    .crumbs .here {
      padding: 2px 4px;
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
    .params {
      width: 280px;
      height: 100%;
      overflow: auto;
      border-left: 1px solid var(--colorNeutralStroke2);
    }
`;
