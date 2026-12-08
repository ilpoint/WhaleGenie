# 宏图编辑器迁移交接文档

状态：进行中，可运行。最后更新 2026-12-08。
分支：`feature/macro-graph-editor`，HEAD `7120b0dc`。
core 仓库：`G:\DATA\MyAPP\WhaleGenie.Core`，分支 `feature/macro-graph-executor`，HEAD `e75319e`。

## 1. 这件事要做什么

把宏编辑从“有序步骤树”改成“允许任意连线的数据流节点图”。目标分工：

- 前端 `webui/`：图编辑权威，负责画布、连线、参数、撤销、校验与 `MacroItem.Graph` 序列化。
- `WhaleGenie.Domain`：图模型、图文件、运行时防御校验；宏文件使用 `graph` 字段。
- `core/`：`GraphExecutor` 调度执行；`MacroGraphConverter`/`MacroGraphRunner` 把图接到现有动作执行。
- `WhaleGenie.Mcp`：只读与草稿辅助编辑；不执行宏、不操作设备。

完整需求、设计与任务见 `.codeartsdoer/specs/macro_graph_editor/`；架构决策见
[ADR 0004](../adr/0004-frontend-graph-editor.md)。

## 2. 当前实际可运行状态

已用 **CDP 直接连接实际 Debug WebView** 验证，不是模拟点击：

- 工作台编辑页是 `wg-graph-page`，画布是 `canvas-flow-editor`。
- 动作面板实际有 **175** 个非隐藏动作，按钮高 26px。
- 从动作面板添加 `control.delay` 后，页面节点数和画布实际节点数一致。
- 用 CDP 发送真实鼠标事件拖动节点：`n1` 从 `(80,80)` 移到 `(220,160)`。
- `canvas-flow` 内置日文工具栏已关闭（`toolbar=false`），不再露出“ノードを検索”等文案。

前一阶段曾出现“动作列表为空、无画布”：根因和修复见第 6 节，**不要回退相关代码**。

## 3. 验证命令与最近结果

```powershell
dotnet build WhaleGenie.slnx -c Release -p:WhaleGenieSkipWebUi=true --nologo
dotnet test  WhaleGenie.slnx -c Release -p:WhaleGenieSkipWebUi=true --nologo -m:1

cd webui
npm run check
npm run e2e
```

最近结果（2026-12-08）：

- `dotnet build`：0 警告 0 错误。
- `dotnet test -m:1`：**4303 通过，1 跳过，0 失败**。
  - Core 2925、GraphicsCapture 49、Platform 319、Actions 36、Domain 225、Mcp 28、WhaleGenie 721。
- `npm run check`：lint + **140 项 Vitest** + `tsc` + Vite build 通过。
- `npm run e2e`：**74 通过**。
- 构建产物：`webui/dist/index.html` 约 1.0 MB，gzip 约 251 KB。

注意：`-p:WhaleGenieSkipWebUi=true` 只跳过网页构建；不做真机界面验证。发布前必须不带该参数构建一次，并重启应用。

## 4. 关键文件

### 前端图编辑

| 文件 | 职责 |
| --- | --- |
| `webui/src/features/graph/graph-model.ts` | 图 JSON 类型、解析与序列化 |
| `graph-adapter.ts` | 图 JSON ↔ canvas-flow 节点/端口/边 |
| `graph-editor.ts` | 唯一 import `@hidemikimura/canvas-flow` 的适配层；主题、载入、运行描边 |
| `graph-page.ts` | 工作台编辑页；动作面板、打开/保存宏、节点计数 |
| `graph-workbench.ts` | 文档历史、校验、参数面板、运行高亮；`wg-graph-workbench` |
| `graph-commands.ts` / `graph-undo.ts` | 文档命令与撤销 |
| `graph-validation.ts` | 编辑校验；规则与 C# `GraphValidator` 同名 |
| `action-semantics.generated.ts` | 从 `ActionSemantics.json` 生成，含隐藏动作标记 |
| `graph-bridge.ts` | `graph.open/save/snapshot/apply` 与运行命令 |
| `node-params*.ts` | 参数模型与 `wg-node-params` |

### C# / core

| 文件 | 职责 |
| --- | --- |
| `src/WhaleGenie.Domain/Models/Graph/MacroGraph.cs` | 图 JSON 模型 |
| `.../GraphValidator.cs` | 运行时防御校验 |
| `src/WhaleGenie.App/Editor/GraphDocumentService.cs` | 当前图、修订号、文件读写、脏标记 |
| `src/WhaleGenie.App/Editor/GraphEditorDocuments.cs` | 图文档实现 `IEditorDocuments` |
| `src/WhaleGenie.App/Bridge/GraphSessionBridge.cs` | `graph.snapshot/apply/open/save` |
| `src/WhaleGenie.App/Runtime/MacroGraphRunner.cs` | 图调度接现有 `MacroRunner`；数据边参数 Patch |
| `core/.../Execution/GraphExecutor.cs` | 串行图调度、分支/重复、环拒绝 |
| `core/.../Execution/ExecutableGraph.cs` | 执行图契约 |

`WhaleGenie.ValueEditing` 是临时共享工程，承接值编辑/LookPick，供 `App` 与编辑层共用；
`WhaleGenie.Editing` 已从解决方案删除。

## 5. CDP 实机调试方法（后续改 UI 必用）

不要只靠 Vitest/Playwright mock；WebView2 的实际页面与 mock 有差异。启动应用时加远程调试端口：

```powershell
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9222 --remote-allow-origins=*'
dotnet run --project src/WhaleGenie/WhaleGenie.csproj -c Debug --no-build
```

然后访问 `http://127.0.0.1:9222/json/list`，用 CDP 页面/浏览器 WebSocket 检查：

- `Runtime.evaluate`：检查 `wg-graph-page` 的 shadow DOM、动作数量、`canvas-flow-editor.editor.toJSON()`。
- `Input.dispatchMouseEvent`：真实按下/移动/松开，验证拖拽、连线、选中。
- `Page.captureScreenshot`：截取真实画布。
- `Runtime.exceptionThrown` / console：先看页面错误，再谈视觉。

常用判定表达式：动作按钮数 `.action`、节点数 `.node-count[data-count]`、
`canvas-flow-editor.editor.toJSON().nodes`。拖拽验证应以节点坐标确实变化为准。

## 6. 已修复的典型陷阱（勿回退）

1. **动作按钮被 flex 压扁**：`.palette` 是纵向 flex，175 个按钮默认可收缩到 <1px；
   必须保留 `.action { flex: 0 0 26px; }`。
2. **`graph-change` 冒泡无 detail**：页面监听曾把事件 detail 当作文档，导致
   `this.document=null`，渲染/添加动作报 `Cannot read properties of null (reading 'nodes')`；
   `onChanged` 必须只接受带合法 `nodes` 的 detail。
3. **程序化载入触发自重建**：`canvas-flow-editor.load()` 会触发 `graph-change`；若不抑制，
   页面会重建工作台并形成循环。`GraphEditor.loadIntoCanvas` 用 `suppressChange` 包住加载。
4. **载入早于画布 ready**：`GraphEditor` 必须在 `ready` 后再 `load`，并把载入延迟到 ready。
5. **动态 import 在单文件 `file://` 页面失败**：`graph-editor.js` 必须静态 import，
   不能依赖运行时 `import()`。
6. **拖动时重建工作台**：页面不能以 `document` 作为 `keyed` key；否则每次
   `graph-change`（包括拖动）都会销毁画布。必须用只在“打开文件/宏”时递增的 `graphKey`。
7. **工具栏属性**：`toolbar="false"` 仍被当作 true；用组件属性 `element.toolbar=false`。
8. **运行输出旧网页**：`WhaleGenie.csproj` 中网页副本必须是
   `CopyToOutputDirectory="Always"`，否则 `bin/.../webui/index.html` 可能是旧编辑器页面。
9. **动作面板空/画布空**：先确认运行输出 `bin/.../webui/index.html` 包含
   `wg-graph-page`，再检查 WebView 控制台/CDP，不要先怀疑 canvas-flow。

## 7. 已知缺口（按优先级）

1. **MCP 收缩的最终行为**：控制/运行/宏保存类工具已移除，但 `whalegenie_apply` 是否已
   做到“只写草稿 + 界面确认”需重新对账并补端到端用例。用户要求 AI 不执行宏、不操作设备。
2. **数据边运行时传值**：已实现参数引用 Patch（`MacroGraphPatchTests`），但还缺
   “上游动作真实执行 → 下游读取返回值”的端到端执行用例。
3. **宏包图字段的完整流水线**：`MacroItem.Graph`、FormatVersion 36 与图页打开/保存宏已接入；
   仍需用实际宏包（含容器节点）验证加载、保存、重开、运行四步。
4. **图页面功能**：当前动作面板显示的是动作 key（如 `control.delay`），不是本地化名称；
   节点标题、端口名、连接点命中区、连线创建/删除、键盘与无障碍仍需做一轮 UI 验收。
5. **E2E 覆盖**：为删除旧编辑器曾删/改过旧 e2e 用例；当前 74 项通过，但覆盖不等于旧版全集。
   后续应按新图页恢复可保留的主壳/宏列表用例，不要以删测试换绿灯。
6. **ProjectSaver/MCP 守卫**：`McpLiveProject` 的“编辑器有打开文档”守卫已恢复；如再移
   `IEditorDocuments` 实现，必须同步恢复该守卫的行为测试。

## 8. 下一步建议

1. 真机重建并重启：`dotnet build src/WhaleGenie/WhaleGenie.csproj -c Debug` 后启动，
   用 CDP 走“新建宏 → 添加 2 个节点 → 拖动 → 连线 → 保存回宏包 → 重开 → 运行”。
2. 补 MCP 工具清单与 `apply` 确认的行为测试；确认没有 `whalegenie_run_macro`、设备控制和
   `save_project`。
3. 补数据边真实执行用例：上游动作返回结果 → 下游参数被运行时读到。
4. 补图页动作名称本地化与键盘/无障碍：动作面板按钮应走 `Strings`，节点/端口不可只显示 key。
5. 再删除/收缩 `WhaleGenie.ValueEditing` 前，先确认编辑层对值编辑的引用已清空。

## 9. 用户偏好与纪律

- 不在主分支开发；当前改动都在 `feature/macro-graph-editor`，提交信息中文。
- UI 验证必须看真实 WebView（CDP），空状态也要有可操作入口；用户会真机验收。
- 偏好极简后端，倾向移除 `WhaleGenie.Domain`/`WhaleGenie.Editing`/`WhaleGenie.Contracts`/桥接层；
  搬动权威层前先说明为什么不能直接搬。
- 动作语义目录 `ActionSemantics.json` 是唯一规则源；用户可见文案走 `Strings`。
- 提交前至少跑 `dotnet test -m:1`、`npm run check`、`npm run e2e`；警告按错误处理。