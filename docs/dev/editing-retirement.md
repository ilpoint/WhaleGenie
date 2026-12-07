# 退役 WhaleGenie.Editing 的执行计划

所属：[WhaleGenie 开发说明](../dev.md)。目标与验收见 `.codeartsdoer/specs/macro_graph_editor/tasks.md` 的 T13/T15。

## 依赖现状

`WhaleGenie.Editing` 不是只被旧编辑器使用。删除前必须移走以下消费方：

| 消费方 | 依赖 | 归属阶段 |
| --- | --- | --- |
| 运行调试 | `RunSession` 的断点取值编排（已抽到 `RunValues/BreakpointValueSession.cs`）；`ValuePickerViewModel`、`HeadlessValueSession`、`ValueEditorCommand` | A |
| MCP 草稿 | `McpLiveProject`、`EditorDocumentService` 的 `HeadlessEditorSession`/`EditorDocumentSet` | B |
| 触发器/热键 | 触发器值编辑与 `LookPickBridge` 的值选择 | A |
| 前端编辑 | `EditorSessionBridge.*` 的 `editor.*` 命令与 `EditorSessionContracts` | C |
| 测试 | `WhaleGenie.Tests` 中仍引用 `WhaleGenie.Editing` 的用例 | A/B |

`ValuePickerViewModel` 与 `HeadlessValueSession` 同时被运行层和编辑层使用；App 不能反向引用 Editing，所以不能先把它们直接搬进 App。必须先把编辑会话整体迁出，再迁移值编辑闭包。

## 阶段

### A. 运行值编辑脱钩

1. 把 `ValuePickerViewModel`、`HeadlessValueSession`、`ValueEditorCommand` 及其值闭包迁到一个不依赖编辑会话的共享位置；迁移前先确认编辑层只剩 `EditorDocumentService`/`EditorSessionBridge` 对它们的引用。
2. 让 `RunSession`、`RunViewModel`、触发器与 `LookPickBridge` 只依赖迁出后的类型。
3. 验收：`RunSession`/`RunViewModel` 无 `using WhaleGenie.Editing`；完整解决方案测试通过。

### B. MCP 草稿脱钩

1. 用基于 `GraphFile` 的 `GraphDocumentService` 取代 `EditorDocumentService`/`McpLiveProject` 对 `HeadlessEditorSession` 的依赖；草稿仍遵守只读 + 用户确认。
2. 更新 MCP 工具（`open_project` 读前端快照、`apply` 用户确认）与对账测试。
3. 验收：MCP 测试通过；MCP 工具清单不含控制/运行/保存工具。

### C. 编辑器桥与旧编辑器退役

1. 图编辑页接入主工作台（`wg-graph-workbench`），读取/保存图文档。
2. 薄桥只保留 `project.open/save`、`run.start/stop/state`、`mcp.snapshot/applyPreview/applyResult`。
3. 删除 `EditorSessionBridge.*`、`EditorSessionContracts`、前端 `features/editor` 中仅服务旧树编辑的部分与 `editor.*` 命令。
4. 删除 `src/WhaleGenie.Editing` 与项目引用，更新 `WhaleGenie.slnx`、`AGENTS.md`、`docs/architecture.md`。
5. 验收：完整解决方案与前端检查通过；`src/WhaleGenie.Editing` 不存在；`rg "WhaleGenie\.Editing"` 无代码引用。

## 禁止事项

- 不得把 `WhaleGenie.Editing` 的类型直接搬进 `WhaleGenie.App` 以绕过阶段 A/B；那会让 App 变成新的编辑层，并保留循环依赖。
- 不得为保持测试通过而保留旧 `editor.*` 命令或双份编辑模型。
