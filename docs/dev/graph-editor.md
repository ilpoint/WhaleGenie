# 图编辑前端（开发中）

所属：[WhaleGenie 开发说明](../dev.md)。规格见 `.codeartsdoer/specs/macro_graph_editor/`，架构决策见
[ADR 0004](../adr/0004-frontend-graph-editor.md)。

## 现状

图编辑的纯前端组合层已经可用，但尚未挂到主工作台；主窗口仍显示旧的步骤树编辑器。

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
| `graph-bridge.ts` | 薄桥客户端契约；C# 端路由尚未提供图语义 |

## 约束

- `@hidemikimura/canvas-flow` 的 import 只出现在 `graph-editor.ts`。
- 用户可见文案走 `Strings`；画布内置工具栏/右键菜单已关闭，不能直接露出库的日文 UI。
- 颜色只取 Fluent CSS 自定义属性，不在页面另建色板。
- 编辑校验只是体验；保存/运行前的最终判定仍由 C# `GraphValidator` 做。

## 未完成

- 把 `wg-graph-workbench` 挂到主工作台并替换旧编辑页。
- C# 薄桥：`project.open/save` 图语义、`run.*`、`mcp.snapshot/applyPreview/applyResult`。
- 删除 `WhaleGenie.Editing` 前先完成运行调试、MCP 草稿、触发器值编辑与 LookPick 的脱钩。

## 验证

- `webui` 内 `npm run check`（lint + Vitest + tsc + build）。
- `webui/spike/` 是本机 spike：`npm run dev -- --port 5174` 后打开 `/spike/index.html`。
- 图文件、校验与执行器的 C# 用例见 `GraphFileTests`、`GraphValidatorTests` 与 `GraphExecutorTests`。
