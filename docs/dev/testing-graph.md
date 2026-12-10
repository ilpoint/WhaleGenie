# 图编辑验收清单

所属：[WhaleGenie 开发说明](../dev.md)。需求见 `.codeartsdoer/specs/macro_graph_editor/spec.md` 第 6 节。

## 自动化覆盖

| 需求条目 | 用例 |
| --- | --- |
| 图文件读写与形状 | `graph-model.test.ts`、`GraphFileTests` |
| 画布往返不改写文档、端口来自动作目录 | `graph-flow-model.test.ts` |
| MCP apply 需界面确认、无人回答按拒绝 | `McpServerTests.Confirm.cs`、`mcp-panel.test.ts` |
| 数据边把上游返回值交给下游参数（顶层） | `GraphRunTests` |
| if 容器执行 | `MacroGraphExecutorTests` |
| 非法图阻止保存/运行 | `GraphValidatorTests`、`graph-validation.test.ts` |
| 数据边：上游命名、形状匹配、源节点先执行、容器内生效 | `GraphValidatorTests`、`GraphRunTests`、`MacroGraphPatchTests`、`graph-validation.test.ts` |
| 参数面板与返回值命名行 | `node-params.test.ts`、`node-params-panel.test.ts` |
| 问题列表的措辞与点问题定位节点 | `graph-problems.test.ts`、`graph-problems-panel.test.ts`、`graph-workbench.test.ts` |
| 撤销栈与「一次拖动一步」 | `graph-undo.test.ts`、`graph-workbench.test.ts` |
| 运行行到节点的映射与描边 | `run-highlight.test.ts`、`graph-workbench.test.ts` |
| 动作名称来自宿主、隐藏动作不出现 | `GraphSessionBridgeTests`、`graph-actions.test.ts` |
| 没有位置时问保存对话框、取消不写、已占用的位置拒绝 | `graph-session.test.ts`、`GraphSessionBridgeTests` |
| 未保存修改：宿主知道、退出路径发问、页面拒绝换文档 | `graph-session.test.ts`、`GraphDocumentServiceTests`、`GraphSessionBridgeTests` |
| 仍是步骤树的工作流打开或保存时转成图 | `GraphSessionBridgeTests` |
| MCP 只读与工具清单 | `McpToolCensusTests`、`McpSelfCheckTests`、`McpGrantsTests` |
| 旧包拒绝 | `PackageKindTests`、`MacroGraphPackageTests` |
| 500 节点性能 | `webui/spike/` 的 500 节点测量（约 0.33s 加载、可见渲染 1.8ms/帧） |
| 图页的真实行为：加节点、节点内填参数、拖端口连线、撤销重做、进子图、行表加行填值删行 | `webui/e2e/graph-editing.spec.ts`（6 条，mock 桥驱动页面） |
| 行表参数的列来自目录 | `node-params-rows.test.ts` |
| 首个节点成为入口、删掉入口后交给后继 | `graph-commands.test.ts` |
| 触发入口的桥：读取、添加、删除、启用、各类型字段、拒绝 | `GraphTriggerBridgeTests` |
| 触发入口在画布上的形状与位置 | `graph-triggers.test.ts`、`graph-flow-model.test.ts` |
| 触发入口详情的字段界面 | `trigger-details.test.ts` |
| 新建工作流可加入口、首次保存时工作流与入口进工程、换文档时丢弃新工作流的入口 | `GraphTriggerBridgeTests`、`GraphEditorDocumentsTests` |

容器子图的界面编辑、容器内的数据边与端口类型不匹配目前没有自动化覆盖，见
[roadmap](../roadmap.md)。

## 手动验收（真实桌面）

在独立工作台窗口的图页执行：

1. 新建三个节点，用执行边串联，用一条数据边传值，保存并重新打开，节点位置与缩放不变。
2. 含 `if` 容器节点的工作流执行 `then` 与 `else` 子图，运行面板在对应节点高亮。
3. 删除入口、制造环、端口类型不匹配时，保存与运行被阻止并显示具体问题。
4. AI 通过 MCP 读取当前未保存图，修改草稿后 `apply` 弹出界面确认；取消后文档不变，确认后可撤销。
5. 旧包加载被明确拒绝并显示版本错误。
6. 500 节点图拖动、连线、缩放保持可交互。

第 1、2、3、5、6 条已在真实桌面走过并通过，第 4 条的两半也走过（「确认后可撤销」未验证）；结果见下。
（见 [roadmap](../roadmap.md)）

### 第 4 条的真机结果（2026-12-10）

用真实客户端（`WhaleGenie.exe --mcp`，转发到窗口）写一个草稿再 `apply`，经 CDP 驱动页面：

| 步骤 | 结果 |
| --- | --- |
| 打开工程、写入草稿 | `macroCount` 0，校验通过 |
| `apply` | 页面出现确认卡：「AI 客户端要把草稿写进工程 … 新增 真机确认」，按钮「应用」「拒绝」 |
| 点「拒绝」 | 回答 `ApplyNotConfirmed`；`macroCount` 仍为 0，工程不脏 |
| 再 `apply`、点「应用」 | 写入成功（版本号 0 → 7，`macroCount` 1，工程变脏） |

「读取当前未保存图」已补上并真机验证（2026-12-10）：图页里把一个工作流的参数改成 2500 不保存，MCP 客户端
`get_macro` 读到的是 2500；随后两次 `apply`（一次改这个工作流、一次只新增别的工作流）都被拒绝（`OpenInEditor`），
确认卡没有出现，工程没有被写。「确认后可撤销」仍未验证。

### 第 1、3 条的真机结果（2026-12-10）

第 1 条通过：新建三个节点（延迟 → base64 编码 → base64 解码），两条执行边串联，一条数据边把
`result:encoded` 接到 `param:dataText`，在参数面板给返回值命名后问题列表为空；存成图文件再打开，
三个节点的位置、三条边与视口（平移与缩放）逐项相同。

第 3 条通过（运行被拦这一半没有在真机驱动）：把节点删到没有 → `EntryMissing`（「图还没有入口节点」），
保存与保存工作流都被禁用；连一条回边成环 → `Cycle`（并报入口有入边）；把文字结果接到数字参数 →
`DataTypeMismatch`（「Text -> Number」）。问题逐条显示在问题列表里，控制台无错误。

过程中发现并修掉两处画布缺陷：执行入口手柄被参数行的手柄盖住，拖到它上面会被当成连到参数；点击节点
不选中，只有拖动才选中。

行表编辑器在真机上验过（2026-12-10）：调用节点的实参行加一行、填「数量 / 3」、再删掉，文档随之更新，
控制台无错误。存盘重开没有在这一轮确认：那个节点缺必填的「工作流」参数，保存按钮是禁用的。

写这组 e2e 时又发现并修掉一处：节点里的按钮（「编辑子图」「取值」「拾取」、断点）点了没反应——
按下被节点的拖动处理接走，随后的 click 到不了按钮。修后真机验证：点节点上的「编辑子图」能进入子图。

### 第 5、6 条的真机结果（2026-12-10）

第 5 条通过：把一份格式 34 的包交给页面打开（与文件对话框结束时的同一次桥调用），宿主拒绝，
窗口提示「无法打开 … 该文件使用格式 34 写入，本版本鲸灵读取格式 37；请用写入它的版本导出后再打开。」
工程保持原样，控制台无错误。

第 6 条通过：500 个节点、499 条执行边的图打开约 0.3 秒；真实鼠标拖动一个节点约 0.6 秒（节点移动了
155 个单位）；从一个节点的执行出口拖到下一行另一个节点的执行入口约 0.9 秒，边数 499 → 500；
连续滚轮缩放 2.3 秒共 387 帧，平均 6 毫秒、最长 12 毫秒一帧。控制台无错误。

### 触发入口节点与新建工作流的真机结果（2026-12-10）

用户报告「添加不了入口」，CDP 复现：新建工作流后页面拿到的工作流名是空的、入口快照 `editable: false`，
「添加入口」不可用。根因是新建工作流没有进入工程，触发入口无处可加；主窗口的「编辑」又把工作流名丢掉了。
修后经 CDP 在真实桌面走通：

| 步骤 | 结果 |
| --- | --- |
| 主窗口点「新建工作流」 | 工作台打开，页面显示 `Macro 1`，入口类型 11 种可选，「添加入口」可用 |
| 加一个延迟节点，点「添加入口」 | 画布出现 1 个入口节点并连到起点动作，详情窗自动打开 |
| 按 Esc，再双击入口节点 | 详情窗关闭后重新打开 |
| 在详情里关掉启用开关 | 宿主返回的入口快照 `enabled` 变为 false，再打开变回 true |
| 点「保存工作流」 | 当前工程没有路径，宿主回答 `NeedsPath`，页面弹出原生保存对话框（CDP 点不了） |

控制台无错误。**待手动验收**：新建工作流 → 添加入口 → 保存工作流 → 在原生对话框里选一个路径 →
重开工程后入口仍在（自动化里由 `GraphTriggerBridgeTests` 覆盖「保存后工作流与入口进入工程」）。

一个已知的怪处：第一次点「保存工作流」时新工作流已经进了内存里的工程，所以取消对话框后主窗口的工作流列表里
能看到它，但工程没有路径时不会落盘，关掉程序它就没了。

### 第 2 条的真机结果（2026-12-10，通过）

用真实 MCP 客户端写入一个含两个 `if` 容器的工作流（第一个的条件为真、走 `then`，第二个的条件为假、走 `else`，
各有一个延迟节点），界面确认后写进工程；在工作台里打开它、载入运行页并运行。

- 运行行里 `if1`、`t1`、`if2`、`e1` 四步都跑完。
- 画布在 `then` 子图里时，`t1` 被标成当前节点；在 `else` 子图里时，`e1` 被标成当前节点。控制台无错误。
- 第一次验收没通过的原因在验收脚本：条件写成了文字（`1 > 2`），文字条件按文字判真，`else` 分支根本没跑。
  改成比较式（`{"op":">","left":1,"right":2}`）后通过。宿主侧另补一条用例
  `RunCurrentStepInBranchesTests`，锁住「两个分支里的步骤都会被点名为当前」。
