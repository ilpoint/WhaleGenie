# ADR 0006：图页画布改用 React Flow，节点用 React 组件

- 状态：已采纳（2026-12-10）
- 日期：2026-12-10
- 相关：[ADR 0004](0004-frontend-graph-editor.md)

## 背景

图页第一版画在 `@hidemikimura/canvas-flow`（Canvas 2D + Lit Web Component）上：适配层 233 行，参数在侧栏里改，
取值开模态窗口，子图逐层下钻。试用后作者反馈「非常难用，界面也没有想象中的美观」，并明确希望节点内容能做到
React 组件那样丰富。该库的能力并不缺（迷你地图、自动整列、节点搜索、行内编辑、右键菜单、子节点嵌套都有），
但页面只用了它的基础 API；它的文档是日文、由个人维护。

## 决策

1. 画布换成 `@xyflow/react`（React Flow v13），节点、连线、端口与交互由它负责；页面其余部分（桥、页面壳、
   词表、主题、取值窗口、参数面板）仍是 Lit。
2. 节点是 React 组件：值在节点里就地编辑；取值窗口、拾取器、子图入口与断点开关由节点上的按钮触发，
   经 DOM 事件交给页面。
3. 只有 `graph-flow-canvas.tsx` 直接依赖这个库；工作台仍通过 `WorkbenchCanvas` 小接口与画布说话，
   文件模型、校验与撤销不变。
4. 画布画在 Lit 的影子树里，库的样式表复制进影子根（文档样式进不了影子树）。

## 后果

正面：迷你地图、缩放控件、框选、删除键、连线校验开箱可用；节点内容可以做成任意 React 组件；
库成熟，文档与社区大。

负面：前端多一套 React 运行时，Vite 打包体积变大；打包时有一条 `use client` 指令被忽略的告警（不影响产物）。
画布往返仍须无损：画布画不出的值以文档为准。

## 落地（2026-12-10）

- `graph-flow-model.ts`：文件模型与流图形状的双向映射，端口沿用文件里的名字。
- `graph-flow-node.tsx` / `graph-flow-row.tsx`：节点与行内编辑。
- `graph-flow-canvas.tsx`：适配层；`graph-flow-css.ts`：Fluent 令牌样式。
- 删除 `graph-editor.ts`、`graph-adapter.ts`、`graph-sync.ts` 与 `@hidemikimura/canvas-flow` 依赖。
- 真机验证：加节点、行内改值、拖动、连线、选中、删除键。
