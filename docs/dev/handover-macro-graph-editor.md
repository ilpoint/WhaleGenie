# 宏图编辑器迁移交接文档

状态：进行中。本文档最后核对 2026-12-09；分支 `feature/macro-graph-editor`，工作区有未提交改动。
行数与提交号会过期：以 `git log --oneline -20` 与 [roadmap.md](../roadmap.md) 的「进行中」为准。

本文只记录**快照与继续工作的入口**。长期事实在各正式文档，不要在这里复制它们：

- 目标与剩余工作：[roadmap.md](../roadmap.md)「宏图编辑器」节（唯一登记处）。
- 架构决策：[ADR 0004](../adr/0004-frontend-graph-editor.md)。
- 前端图编辑模块与约束：[dev/graph-editor.md](graph-editor.md)。
- 旧编辑栈删除记录：[dev/editing-retirement.md](editing-retirement.md)。
- 验收清单：[dev/testing-graph.md](testing-graph.md)。
- 本机规格目录 `.codeartsdoer/specs/macro_graph_editor/`（spec/design/tasks，被 gitignore，**只在你这台机器上**）。

## 1. 实测状态（2026-12-09 构建与测试，2026-12-10 真机）

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| C# 构建 | `dotnet build WhaleGenie.slnx -c Release -p:WhaleGenieSkipWebUi=true --nologo` | 0 警告 0 错误 |
| C# 全量测试 | `dotnet test WhaleGenie.slnx -c Release -p:WhaleGenieSkipWebUi=true --nologo -m:1` | 4307 通过 / 1 跳过 / 0 失败 |
| 前端检查 | `cmd.exe /c "cd /d <仓库>\webui && npm run check"` | lint 通过；Vitest 164 通过；`tsc` 与 Vite build 通过（`dist/index.html` 1003.93 KB / gzip 252.73 KB） |
| 真机 | Debug 构建 + CDP（见第 3 节） | 见下 |

未跑：`npm run e2e`（现在全部跑 mock 桥）。Linux 侧不能直接跑前端检查：`webui/node_modules` 是 Windows
安装，缺 `@rollup/rollup-linux-x64-gnu`；**不要**在 Linux 侧 `npm i`，那会换掉平台可选依赖。C# 与前端都
可以从 WSL 调 Windows 侧工具链。

### 真机（2026-12-10，CDP 驱动真实鼠标事件）

- 宏列表「新建宏」用真实点击打开工作台；`wg-workbench > wg-graph-page > wg-graph-workbench >
  canvas-flow-editor` 全部挂载，画布 1180×777，`toolbar=false`、`contextMenu=false`，动作面板 175 个，
  控制台无报错。
- **首节点渲染**：点击面板后 40ms 采样时画布像素已有节点（与基线相差 2124 个采样点）。交接文档记的
  「800ms 内只有网格」没有复现。
- **端口来自动作目录**：新建 `control.delay` 即有 `param:ms` 输入端口；新建 `data.base64Encode` 即有
  `param:dataText` 输入与 `result:encoded` 输出端口。
- **往返无损**：打开一个「节点无标题、参数含行数组」的图文件，用真实鼠标拖动一个节点后读回页面文档——
  无标题仍是空标题，`returns` 行数组原样保留，`ms` 仍是 500，边与视口不变。
- **增量同步**：连续添加两个节点并拖动后，画布元素与编辑器实例的标记都没变（没有整图重载）。
- **真实连线**：从 `n1` 执行出口拖到 `n2` 执行入口得到执行边；从 `result:encoded` 拖到 `param:ms` 得到
  数据边，文档里的 kind 与端口名都正确。
- **错误文案**：打开不存在的文件时页面显示宿主文案（「程序无法完成这次请求。」），没有原始传输噪声。
- 未在真机验证：撤销/重做（没有入口）、运行高亮（未接线）、MCP 确认（未接入）、容器子图、500 节点性能。

读代码核对、尚未在真机验证的两点：

- 仍是步骤树的宏会被 `graph.openMacro` / `graph.saveMacro` 拒绝（`Bridge.MacroIsStepTree`）。
- 图页仍不能编辑参数，也还没有校验显示、撤销入口、运行高亮与 MCP 确认入口；完整清单以
  [roadmap](../roadmap.md) 为准。

## 2. 本轮改动（未提交）

- `graph-adapter.ts`：端口由动作语义生成；往返无损（不再把参数名写成值、不再改写空标题、端口名含
  `:` 不被拆错）；视口与分组按画布上报写回。
- `graph-sync.ts`（新增）：`planSync` / `applyOps`；每次程序化改动后显式请求重绘。
- `graph-editor.ts`：以增量 `sync` 取代整图 `load`；`graph-workbench.ts` 的画布接口随之改名。
- `graph-page.ts`：`bridgeMessage` 只显示带桥错误码的宿主文案，其余回退页面键（修掉未提交改动里
  自相矛盾的一条用例）。
- C#：`MacroItem.HasGraph` 公开；`GraphSessionBridge` 拒绝步骤树宏的打开与保存；新增
  `Bridge.MacroIsStepTree` 双语文案与两条用例。

## 3. CDP 实机调试（改 UI 必用）

不要只靠 Vitest/Playwright mock；WebView2 实际页面与 mock 有差异。

Debug 构建自己把 CDP 端口固定在 **9223**（`src/WhaleGenie/Web/WebViewEnvironment.cs`，`#if DEBUG`），
`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` 不起作用；发布构建不暴露这个口。

```powershell
dotnet build src/WhaleGenie/WhaleGenie.csproj -c Debug     # 不带 WhaleGenieSkipWebUi，网页副本才会更新
dotnet run --project src/WhaleGenie/WhaleGenie.csproj -c Debug --no-build
```

访问 `http://127.0.0.1:9223/json/list` 取页面 id，用 CDP WebSocket。**这个端口只在 Windows 侧可达**：
从 WSL 访问不到，要用 Windows 侧 node 驱动（`cmd.exe /c "cd /d <仓库> && node <脚本>"`）。

- 页面：主壳是 `.../webui/index.html`，工作台是 `.../webui/index.html?window=workbench#editor`；
  另有一个 `#overlay/picker-bubble` 页面和两个 `about:blank`，别连错。
- 「新建宏」是 `<fluent-button>`，不是 `<button>`；面板动作是 `.palette .action`。
- `Runtime.evaluate`：穿透 shadow DOM（`wg-workbench → wg-graph-page → wg-graph-workbench →
  canvas-flow-editor`，每层 `.shadowRoot`）；读 `canvas-flow-editor.editor.toJSON()`、`wg-graph-page` 上的
  `document` 与 `problem`、`.node-count[data-count]`、`.palette .action` 数量。
- 端口屏幕坐标：`editor.graph.portPosition(nodeId, portKey)` 给世界坐标，
  `editor.viewport.toScreen(x, y)` 转屏幕，再加画布元素的 `getBoundingClientRect()` 偏移。
- `Input.dispatchMouseEvent`：真实按下/移动/松开验证拖拽、连线。以 `toJSON()` 与页面 `document` 确实变化
  为准，不以「没报错」为准。
- 画布像素：`canvas.getImageData` 与基线逐像素比较，验证节点真的画出来了（数据里有节点 ≠ 像素里有节点）。
- 先看 `Runtime.exceptionThrown` / console 再谈视觉。
- 用完关掉应用：`taskkill /IM WhaleGenie.exe`（必要时 `/F`）；杀掉 `dotnet run` 不会带走它启动的进程。

**已知的坑**：从空白处拖动 = 平移视口（`editor.viewport.tx/ty` 变化），不移动节点。若「拖不动节点」，
先查 `viewport` 是否被你自己的调试操作 pan 走了（`e.viewport.reset()` 后记得 `e.requestRender()`，
reset 不自动重绘）。判定节点屏幕坐标用 `e.viewport.toScreen(x, y)`；`graph.nodePorts()` 返回空数组，
端口位置用 `graph.portPosition()`。

## 4. 已修陷阱（勿回退）

1. `.palette .action { flex: 0 0 26px; }` 必须保留：纵 flex 中 175 个按钮可被压到 <1px。
2. `onChanged` 只接受带合法 `nodes` 的 `graph-change` detail，否则 document=null 连环崩。
3. 程序化改动用 `graph-sync.ts` 的增量操作，不要整图 `load`：整图重载会丢选择与视口，且首节点可能不重绘。
4. 画布往返必须无损：不要回到 `item.value ?? item.label`（会把参数名写成值），也不要把空标题回退成
   动作类型后写回文件。
5. 端口由动作语义目录生成；文件里已存在的边要保留自己的端口，否则边会消失。
6. `bridgeMessage` 只认带 `code` 的桥拒绝；`new Error(...)` 这类传输噪声回退页面键。
7. `GraphEditor` 须在画布 `ready` 后再同步。
8. `graph-editor.js` 必须静态 import：单文件 `file://` 页面不支持运行时 `import()`。
9. 图页不能以 document 作 `keyed` key（拖动即销毁画布）；用只在打开文件/宏时递增的 `graphKey`。
10. `toolbar="false"` 属性会被当 true；用组件属性 `element.toolbar = false`。
11. `WhaleGenie.csproj` 网页副本 `CopyToOutputDirectory="Always"`：否则运行输出是旧编辑器页面。
12. 画布空白先查 `bin/.../webui/index.html` 是否包含 `wg-graph-page` 与 WebView 控制台，再怀疑 canvas-flow。
13. CDP 端口是 Debug 固定的 9223，不是 9222；`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` 不起作用，且端口只在
    Windows 侧可达。
14. 关应用用 `taskkill /IM WhaleGenie.exe`；杀 `dotnet run` 的 shell 不会带走它启动的进程。

## 5. 纪律（本任务特有，其余见 AGENTS.md）

- `core/` 是独立仓库（`G:\DATA\MyAPP\WhaleGenie.Core`，分支 `feature/macro-graph-executor`）：引擎侧改动
  在那边提交，回主仓用 `git subtree pull --prefix=core core main --squash`；不要直接改主仓的 `core/`。
- 收尾顺序（已拍板）：图文档生命周期 → 整页 UI 迁移 → 物理删除 `WhaleGenie.Editing`（已完成）。
  删除动作的前置条件是整页迁移完成，勿乱序回退。
- 值编辑暂由 `WhaleGenie.ValueEditing` 承接；收缩它之前确认编辑层引用已清空。
