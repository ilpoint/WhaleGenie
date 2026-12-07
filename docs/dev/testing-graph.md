# 图编辑验收清单

所属：[WhaleGenie 开发说明](../dev.md)。需求见 `.codeartsdoer/specs/macro_graph_editor/spec.md` 第 6 节。

## 自动化覆盖

| 需求条目 | 用例 |
| --- | --- |
| 3 节点执行边 + 1 条数据边、保存重开 | `GraphFileTests`、`graph-model.test.ts`、`graph-adapter.test.ts` |
| if 容器执行 | `GraphExecutorTests` |
| 非法图阻止保存/运行 | `GraphValidatorTests`、`graph-validation.test.ts` |
| MCP 只读与工具清单 | `Mcp.Tests`、`McpToolCensusTests`、`McpSelfCheckTests` |
| 旧包拒绝 | `PackageKindTests`、`MacroPackageFormatTests` |
| 500 节点性能 | `webui/spike/` 的 500 节点测量（约 0.33s 加载、可见渲染 1.8ms/帧） |

## 手动验收（真实桌面）

图编辑页接入主工作台后执行：

1. 新建三个节点，用执行边串联，用一条数据边传值，保存并重新打开，节点位置与缩放不变。
2. 含 `if` 容器节点的宏执行 `then` 与 `else` 子图，运行面板在对应节点高亮。
3. 删除入口、制造环、端口类型不匹配时，保存与运行被阻止并显示具体问题。
4. AI 通过 MCP 读取当前未保存图，修改草稿后 `apply` 弹出界面确认；取消后文档不变，确认后可撤销。
5. 旧包加载被明确拒绝并显示版本错误。
6. 500 节点图拖动、连线、缩放保持可交互。
