# WhaleGenie.Editing 退役记录

所属：[WhaleGenie 开发说明](../dev.md)。目标与验收见 `.codeartsdoer/specs/macro_graph_editor/tasks.md`
的 T13/T15。

## 结果

`WhaleGenie.Editing` 工程已删除，仓库中不再有该程序集、项目引用或代码命名空间。

| 范围 | 处理 |
| --- | --- |
| 工程与构建 | 删除 `src/WhaleGenie.Editing`；从 `WhaleGenie.slnx`、三个 `.csproj`、`tools/stryker.ps1` 与账本中移除引用 |
| 前端旧编辑器 | 删除 `webui/src/features/editor` 与 `webui/tests/features/editor`；工作台编辑页签换成 `wg-graph-page` |
| 前端编辑契约 | 删除 `protocol/editor.ts`、`protocol/editor-action.ts` 与 `mock-editor*` 家族；`editor-value.ts` 只保留共享值编辑类型 |
| 桥与契约 | 删除 `EditorSessionBridge.*`、`EditorSessionContracts` 及其余旧会话契约文件；`BridgeMethods.All` 无 `editor.*`，生成器已重跑 |
| 文档服务 | 删除 `EditorDocumentService`；`IEditorDocuments` 由 `GraphEditorDocuments` 实现，DI 指向它 |
| 退出询问 | 删除 `EditorLeavePrompt`/`IEditorLeavePrompt`；工作台关闭只问图的未保存状态，走 web 提示层 |

## 迁入位置

- `WhaleGenie.ValueEditing`：`ValuePickerViewModel`、`HeadlessValueSession`、`ValueEditorCommand`、
  形状树、变量墙、`EditorLook*` 契约与 `ViewModelBase`。命名空间为 `WhaleGenie.ValueEditing`。
- `WhaleGenie.App`：`JsonTreeNode`、`FramePlace`、`DelayScaleViewModel`、`IrreversiblePrompt`、
  `NarrowWay` 与 `BreakpointValueSession`。
- `WhaleGenie.Contracts`：`EditorValueContracts.cs` 与 `EditorValueCommands.cs` 保留共享值编辑载荷；
  `EditorValueOutcome` 随契约保留。

## 验收

2026-12-08 实测：

- `dotnet build WhaleGenie.slnx -c Release -p:WhaleGenieSkipWebUi=true --nologo`：通过，无警告。
- `dotnet test WhaleGenie.slnx -c Release -p:WhaleGenieSkipWebUi=true --nologo`：通过。
- `webui` 内 `npm run check`：通过。
- `git diff --check` 与 Markdown 相对链接检查：通过。
- `src/WhaleGenie.Editing` 不存在；`rg "WhaleGenie\.Editing" src tests webui tools core` 无代码引用。

## 范围外

本轮不切换 `.wgmacro` 包格式、不实现 `MacroItem` 图字段与引擎图执行接入；这些属于后续工作流包图化迁移，见 `docs/roadmap.md`。图编辑页当前只读写独立 `.graph.json`。