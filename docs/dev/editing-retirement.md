# WhaleGenie.Editing 过渡状态

所属：[WhaleGenie 开发说明](../dev.md)。目标与验收见 `.codeartsdoer/specs/macro_graph_editor/tasks.md`
的 T13/T15。

## 当前事实（2026-12-13）

`WhaleGenie.Editing` 工程已并入 `WhaleGenie.ActionForm`；旧 `HeadlessEditorSession` / `MacroEditorViewModel`
已删除。`WhaleGenie.ActionForm` 现在只保留节点动作表单与录制适配。

- `WhaleGenie.App` 引用 `WhaleGenie.ActionForm`；`GraphNodeFormBridge` 仍注册 `editor.action*` / `editor.value`，
  但表单由 `ActionFormBridgeSession` 直接驱动。
- 网页浮窗 `wg-action-editor` 仍是 C# `HeadlessEditorSession` 的表单壳：页面渲染快照，字段状态仍在 C#。
- 图编辑的画布、边、布局、撤销与序列化在 `webui/`；节点表单的事实来源尚未迁过去。
- 工程约 120 个文件、2.2 万行，来源是迁移前编辑层原样恢复；它不是「已退役」的历史残留。

## 迁移完成后的目标状态

1. `WhaleGenie.Editing` 工程不存在，App 不再引用它。
2. 节点表单由 webui 的 action-editor 契约驱动；C# 只保留：
   - 拾取器与窗口回归（ValueEditing / 原生覆盖层）
   - 共享值会话（`HeadlessValueSession`）
   - 试运行所需的宿主适配
3. `GraphNodeFormBridge` 不再做 `graph → steps → form → steps → graph` 往返。
4. `BridgeMethods.All` 不再包含 `editor.action*` / `editor.value`，或只保留 value 一条窄通道。
5. `node-params-panel` 这类未挂载的旧前端表单路径删除或接入唯一表单。

## 退出的前置条件

- webui 能编辑所有动作参数、行表、返回值、元数据、条件与 Subflow 参数；
- 共享值拾取、试运行、断点值仍可用；
- 图纸：`editor.*` 方法、`WhaleGenie.Editing` 程序集、相关 InternalsVisibleTo 与文档引用一并删除；
- `dotnet test`、`npm run check`、真实 WebView2 冒烟通过。

## 迁移顺序（不在一轮里假称完成）

1. 冻结 `WhaleGenie.Editing` 新增；新功能只进 webui action-editor。
2. 将表单状态与字段快照迁到 webui（P1/P2）；C# 只留 value/picker 命令。
3. 切断 `GraphNodeFormBridge` 的 graph→steps 往返，节点表单直接读写 `GraphNode`。
4. 删除 `editor.*` 桥方法与 `WhaleGenie.Editing` 工程。
5. 更新 AGENTS、architecture、ADR、开发文档与测试。

## 不再成立的历史说法

此前本文件曾写「工程已删除、无项目引用、无命名空间」。这不是当前事实；保留本段只是提醒读者不要按旧版本施工。
