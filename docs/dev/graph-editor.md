# 图编辑前端

所属：[WhaleGenie 开发说明](../dev.md)。规格见 `.codeartsdoer/specs/macro_graph_editor/`，架构决策见
[ADR 0004](../adr/0004-frontend-graph-editor.md)。

## 现状

图编辑已经挂到主工作台：`webui/src/app/workbench.ts` 的编辑页签是 `wg-graph-page`。它既能读写
独立的 `.graph.json`，也能通过 `graph.openMacro`/`graph.saveMacro` 打开工程宏名或 `.wgmacro`
包里的 `MacroItem.Graph`，保存时写回同一个宏体并落盘；独立文件保留为离线兜底。

| 模块 | 职责 |
| --- | --- |
| `webui/src/features/graph/graph-model.ts` | 图 JSON 的类型与读写，与 C# `GraphFile` 同形 |
| `graph-adapter.ts` | 文件模型与 canvas-flow 节点/端口/边的映射 |
| `graph-editor.ts` | 唯一 import `@hidemikimura/canvas-flow` 的适配层；主题、连线、运行描边 |
| `graph-commands.ts` / `graph-undo.ts` | 文档级命令与撤销 |
| `graph-validation.ts` | 即时校验；规则来自 `action-semantics.generated.ts` |
| `node-params.ts` / `node-params-panel.ts` | 参数面板模型与 Lit 组件；连线参数只读 |
| `run-highlight.ts` | 运行行到图节点的当前/断点/结果映射 |
| `graph-workbench.ts` | 组合以上模块的页面控制器与 `wg-graph-workbench` 组件 |
| `graph-page.ts` | 编辑页签：文件/宏选择、打开与保存、挂载画布 |
| `graph-bridge.ts` | 薄桥客户端契约；C# 端由 `GraphSessionBridge` 提供 `graph.*` |

## 约束

- `@hidemikimura/canvas-flow` 的 import 只出现在 `graph-editor.ts`。
- 用户可见文案走 `Strings`；画布内置工具栏/右键菜单已关闭，不能直接露出库的日文 UI。
- 颜色只取 Fluent CSS 自定义属性，不在页面另建色板。
- 编辑校验只是体验；保存/运行前的最终判定仍由 C# `GraphValidator` 做。

## 未完成

- 图参数面板接入 `LookPickBridge` 与共享值编辑（`wg-value-editor`）；当前只有只读连线参数。
- 图运行的数据边尚未把上游返回值注入下游参数；执行顺序、容器子图和运行时防御校验已接通。
- MCP 读取图快照与确认式应用的前端入口尚未接入。

## 验证

- `webui` 内 `npm run check`（lint + Vitest + tsc + build）。
- `webui/spike/` 是本机 spike：`npm run dev -- --port 5174` 后打开 `/spike/index.html`。
- 图文件、校验与执行器的 C# 用例见 `GraphFileTests`、`GraphValidatorTests` 与 `GraphExecutorTests`。