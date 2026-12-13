/**
 * The canvas's own look, in Fluent tokens: the page owns the palette, not the library. Run
 * highlights are classes rather than colours, so a theme change repaints them without a redraw.
 * The sizes of a card are the ones `graph-card-size` adds up: a 32px title, a row of 28px for
 * every value, and for a container a 28px title row and an area per child list.
 */
export const flowCss = `
.react-flow { background: var(--colorNeutralBackground1); }
.react-flow__node { font-family: var(--fontFamilyBase); font-size: 12px; color: var(--colorNeutralForeground1); }
.flow-node { min-width: 220px; max-width: 340px; border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground2); box-shadow: var(--shadow4); }
.flow-node.selected { border-color: var(--colorBrandStroke1); box-shadow: 0 0 0 1px var(--colorBrandStroke1); }
.flow-node.run-current { border-color: var(--colorStrokeFocus2); box-shadow: 0 0 0 2px var(--colorStrokeFocus2); }
.flow-node.run-breakpoint { border-color: var(--colorPaletteMarigoldBorder2); box-shadow: 0 0 0 2px var(--colorPaletteMarigoldBorder2); }
.flow-node-title { display: flex; align-items: center; gap: 6px; min-height: 32px; padding: 6px 8px; font-weight: 600; border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusMedium) var(--borderRadiusMedium) 0 0; background: var(--colorNeutralBackground3); }
.flow-node-title span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.flow-break { flex: none; width: 12px; height: 12px; padding: 0; border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: 50%; background: transparent; cursor: pointer; }
.flow-break.on { border-color: var(--colorPaletteRedBorder2); background: var(--colorPaletteRedBackground3); }
.flow-break:disabled { opacity: 0.4; cursor: default; }
.flow-node-rows { padding: 10px 0; }
.flow-row { position: relative; display: flex; align-items: center; gap: 6px; box-sizing: border-box; height: 28px; padding: 2px 8px; }
.flow-row-name { flex: none; max-width: 96px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--colorNeutralForeground2); }
.flow-row-input { flex: 1; min-width: 0; height: 22px; padding: 0 4px; border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusSmall); background: var(--colorNeutralBackground1); color: var(--colorNeutralForeground1); font: inherit; }
.flow-row-value, .flow-row-shape, .flow-row-linked, .flow-row-count { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--colorNeutralForeground3); font-family: var(--fontFamilyMonospace); }
.flow-row-button { flex: none; height: 20px; padding: 0 6px; border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusSmall); background: var(--colorNeutralBackground1); color: var(--colorBrandForeground2); font: inherit; cursor: pointer; }
.flow-row.result { justify-content: flex-end; }
.flow-handle { width: 9px; height: 9px; border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); background: var(--colorNeutralBackground1); }
.flow-handle.exec { width: 11px; height: 11px; border-color: var(--colorBrandStroke1); }
.flow-handle.error { width: 9px; height: 9px; border-color: var(--colorPaletteRedBorder2); background: var(--colorPaletteRedBackground3); }
.flow-handle.hidden { opacity: 0; pointer-events: none; }
/* The parameters a wire let go over a card may be joined to. */
.flow-choose { position: fixed; z-index: 20; display: grid; gap: 2px; min-width: 120px; padding: 4px; border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground1); box-shadow: var(--shadow8); font-family: var(--fontFamilyBase); font-size: 12px; }
.flow-choose button { height: 26px; padding: 0 8px; border: 0; border-radius: var(--borderRadiusSmall); background: transparent; color: var(--colorNeutralForeground1); font: inherit; text-align: left; cursor: pointer; }
.flow-choose button:hover { background: var(--colorNeutralBackground1Hover); }
/* Execution ports sit on the title row, clear of the rows: at the middle of the node they landed
   under whichever parameter or result port happened to be at mid-height, and a drop there was
   read as that port instead. */
.flow-handle.exec { top: 16px; }
/* A container is drawn at the size its child lists need, and the steps of a list are drawn over
   the area below the list's title row. The card's own border is the first pixel of every side,
   so the area starts one pixel in. */
.flow-node.container { box-sizing: border-box; width: 100%; height: 100%; max-width: none; padding-bottom: 15px; }
.flow-list { margin: 1px 0 12px 15px; }
.flow-list.last { margin-bottom: 0; }
.flow-list-title { display: flex; align-items: center; gap: 6px; box-sizing: border-box; height: 28px; padding: 0 8px 0 11px; border-left: 3px solid transparent; }
.flow-list-title.target { border-left-color: var(--colorBrandStroke1); background: var(--colorBrandBackground2); }
.flow-list-add { width: 20px; padding: 0; line-height: 1; }
.flow-list-area { box-sizing: border-box; border: var(--strokeWidthThin) dashed var(--colorNeutralStroke2); border-radius: var(--borderRadiusSmall, 2px); background: var(--colorNeutralBackground1); }
.react-flow__edge-path { stroke: var(--colorNeutralStroke1); stroke-width: 1.5; }
.react-flow__edge.selected .react-flow__edge-path, .react-flow__edge:hover .react-flow__edge-path { stroke: var(--colorBrandStroke1); stroke-width: 2.5; }
.react-flow__edge.data .react-flow__edge-path { stroke-dasharray: 5 4; }
.react-flow__edge.error .react-flow__edge-path { stroke: var(--colorPaletteRedBorder2); stroke-dasharray: 6 4; }
.react-flow__controls button { border-color: var(--colorNeutralStroke1); background: var(--colorNeutralBackground1); fill: var(--colorNeutralForeground1); }
.react-flow__minimap { border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); background: var(--colorNeutralBackground2); }
.flow-node-start { flex: none; padding: 0 6px; border: var(--strokeWidthThin) solid var(--colorBrandStroke1); border-radius: var(--borderRadiusSmall, 2px); background: var(--colorBrandBackground2); color: var(--colorNeutralForeground2); font-size: 11px; font-weight: 400; }
.flow-trigger { display: flex; flex-direction: column; gap: 2px; width: 180px; padding: 6px 10px; border: var(--strokeWidthThin) solid var(--colorBrandStroke1); border-radius: var(--borderRadiusMedium); background: var(--colorBrandBackground2); color: var(--colorNeutralForeground1); }
.flow-trigger.selected { box-shadow: 0 0 0 1px var(--colorBrandStroke1); }
.flow-trigger.off { border-color: var(--colorNeutralStroke1); background: var(--colorNeutralBackground2); color: var(--colorNeutralForeground3); }
.flow-trigger-kind { font-weight: 600; }
.flow-trigger-summary { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--colorNeutralForeground2); }
.flow-edge.trigger .react-flow__edge-path { stroke: var(--colorBrandStroke1); stroke-dasharray: 4 3; }
`;
