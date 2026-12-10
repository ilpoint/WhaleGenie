# ADR 0004：前端图编辑权威与 MCP 收缩

- 状态：已采纳（2026-12-07）
- 日期：2026-12-07
- 相关：[宏图编辑器需求规格](../../.codeartsdoer/specs/macro_graph_editor/spec.md)、[技术设计](../../.codeartsdoer/specs/macro_graph_editor/design.md)、[ADR 0002](0002-csharp-webui-split.md)、[架构](../architecture.md)

## 背景

宏编辑将从有序步骤树改为允许任意连线的数据流节点图。图编辑的交互、布局、命中测试与撤销主要发生在画布上，前端（Lit + canvas-flow）是更合适的实现位置。项目仍处开发初期，没有真实用户，不需要为旧格式与旧分层保留兼容分支。

同时，现有 MCP 工具中包含窗口控制、屏幕捕获、指针与键盘输入、剪贴板、进程列表与运行宏等执行能力，目前没有实际用途；保留它们会增加权限、审计与测试负担。

## 决策

1. **前端成为图编辑权威。**
   画布交互、编辑校验、草稿、撤销、图 JSON 序列化由 `webui/` 负责。C# 不再维护编辑会话与编辑命令。

2. **C# 保留执行与防御职责。**
   `WhaleGenie.Domain` 收缩为图执行模型、宏文件格式与运行时防御校验；`core/` 的 `GraphExecutor` 负责执行；`WhaleGenie.App` 负责文件 I/O、运行编排、系统开关、MCP 宿主与薄桥。

3. **桥收缩为薄通道。**
   只保留 `project.open/save`、`run.start/stop/state`、`mcp.snapshot/applyPreview/applyResult` 与窗口/系统开关。删除 `EditorSessionBridge`、`EditorSessionContracts` 与 `editor.*` 编辑命令族。

4. **删除 `WhaleGenie.Editing`。**
   没有 MCP 编辑会话需求后，编辑器只存在于前端。`WhaleGenie.Editor.Tests` 中可复用的动作编辑逻辑在实施时评估后迁入前端或删除。

5. **MCP 收缩为只读 + 草稿辅助编辑。**
   删除 `McpControlTools.*`（窗口、屏幕、输入、剪贴板、进程、运行宏）及“发送输入/运行宏”权限。保留读工具与草稿工具。`open_project` 读取前端当前快照（含未保存编辑）；`apply` 必须由用户在界面确认，冲突时不得静默覆盖。

6. **文件格式升级。**
   宏 JSON 的 `steps` 替换为 `graph`；`MacroPackage.FormatVersion` 从 34 升至 35；旧包加载直接拒绝，不提供迁移分支。

## 后果

正面：

- 图编辑交互集中在前端，C# 不再维护两套编辑模型与命令分派。
- MCP 的攻击面显著缩小：AI 不能操作键鼠、屏幕、窗口或运行宏。
- 文件格式只有一种权威形状，前端序列化、C# 执行读取，减少中间 DTO。

负面：

- 跨语言文件格式成为新的对账点：TS 写、C# 读，必须维护固定样例与互读测试。
- 图执行器、图校验与运行态日志迁移工作量大，且 `core/` 是独立仓库，需要 subtree 流程。
- canvas-flow 为 0.8.0、个人维护、Canvas 无障碍有限，需通过适配层隔离。

## 需同步的规则与文档

- `AGENTS.md`：把“编辑、设置、运行与全局变量的草稿、校验和历史留在 C#”改为“编辑校验与草稿在前端，运行时防御校验与执行在 C#”；MCP 条目更新为只读 + 草稿、无执行能力。
- `docs/architecture.md`、`docs/dev.md`、`docs/manual.md`、`THIRD-PARTY-NOTICES.md`。
- `LayeringTests`：移除对 `WhaleGenie.Editing` 的检查，新增前端图模型/薄桥/Contracts 的依赖检查。
- MCP `tools.list` 对账用例与权限声明。

## 后续修订（2026-12-09）

本 ADR 记录的是 2026-12-07 的决策，实现有四处与之出入，以代码与正式文档为准：

- **包格式版本**：决策写「从 34 升至 35」，当前 `MacroPackage.FormatVersion` 为 36
  （`src/WhaleGenie.Domain/Storage/MacroPackage.cs`）。
- **桥命令**：决策列的是 `project.open/save`、`run.start/stop/state`、`mcp.snapshot/applyPreview/applyResult`；
  实际图相关命令是 `graph.snapshot/apply/open/save/openMacro/saveMacro`，`mcp.*` 只剩
  `state/setGrants/copyConfig/openAudit`，没有 `applyPreview`。
- **MCP 草稿**：决策要求读前端快照（含未保存编辑）并由界面确认 `apply`；草稿工具已迁到图模型，`whalegenie_apply` 要过界面确认
  （`McpApplyConfirmHost` 与面板里的确认卡）；读前端快照这半条也已补上（草稿叠上图页里未保存的图，
  图页开着该宏时拒绝写入）。
- **图页位置**：图页在独立工作台窗口，主壳不渲染编辑页（`webui/src/app/shell.ts`）。
- **画布库**：决策写 canvas-flow；现为 React Flow，节点是 React 组件，见 [ADR 0006](0006-react-flow-canvas.md)。
