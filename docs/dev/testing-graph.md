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
| 仍是步骤树的宏打开或保存时转成图 | `GraphSessionBridgeTests` |
| MCP 只读与工具清单 | `McpToolCensusTests`、`McpSelfCheckTests`、`McpGrantsTests` |
| 旧包拒绝 | `PackageKindTests`、`MacroGraphPackageTests` |
| 500 节点性能 | `webui/spike/` 的 500 节点测量（约 0.33s 加载、可见渲染 1.8ms/帧） |

容器子图的界面编辑、容器内的数据边与端口类型不匹配目前没有自动化覆盖，见
[roadmap](../roadmap.md)。

## 手动验收（真实桌面）

在独立工作台窗口的图页执行：

1. 新建三个节点，用执行边串联，用一条数据边传值，保存并重新打开，节点位置与缩放不变。
2. 含 `if` 容器节点的宏执行 `then` 与 `else` 子图，运行面板在对应节点高亮。
3. 删除入口、制造环、端口类型不匹配时，保存与运行被阻止并显示具体问题。
4. AI 通过 MCP 读取当前未保存图，修改草稿后 `apply` 弹出界面确认；取消后文档不变，确认后可撤销。
5. 旧包加载被明确拒绝并显示版本错误。
6. 500 节点图拖动、连线、缩放保持可交互。

第 1、3、4（确认这一半）、5、6 条已在真实桌面走过，结果见下；第 2 条走了一半：`then` 子图执行并高亮，
`else` 子图的高亮没有观察到（见下）。（见 [roadmap](../roadmap.md)）

### 第 4 条的真机结果（2026-12-10）

用真实客户端（`WhaleGenie.exe --mcp`，转发到窗口）写一个草稿再 `apply`，经 CDP 驱动页面：

| 步骤 | 结果 |
| --- | --- |
| 打开工程、写入草稿 | `macroCount` 0，校验通过 |
| `apply` | 页面出现确认卡：「AI 客户端要把草稿写进工程 … 新增 真机确认」，按钮「应用」「拒绝」 |
| 点「拒绝」 | 回答 `ApplyNotConfirmed`；`macroCount` 仍为 0，工程不脏 |
| 再 `apply`、点「应用」 | 写入成功（版本号 0 → 7，`macroCount` 1，工程变脏） |

未覆盖：「读取当前未保存图」——草稿读的是工程快照，页面里未保存的图还没有进快照；「确认后可撤销」未验证。

### 第 1、3 条的真机结果（2026-12-10）

第 1 条通过：新建三个节点（延迟 → base64 编码 → base64 解码），两条执行边串联，一条数据边把
`result:encoded` 接到 `param:dataText`，在参数面板给返回值命名后问题列表为空；存成图文件再打开，
三个节点的位置、三条边与视口（平移与缩放）逐项相同。

第 3 条通过（运行被拦这一半没有在真机驱动）：把节点删到没有 → `EntryMissing`（「图还没有入口节点」），
保存与保存宏都被禁用；连一条回边成环 → `Cycle`（并报入口有入边）；把文字结果接到数字参数 →
`DataTypeMismatch`（「Text -> Number」）。问题逐条显示在问题列表里，控制台无错误。

过程中发现并修掉两处画布缺陷：执行入口手柄被参数行的手柄盖住，拖到它上面会被当成连到参数；点击节点
不选中，只有拖动才选中。

### 第 5、6 条的真机结果（2026-12-10）

第 5 条通过：把一份格式 34 的包交给页面打开（与文件对话框结束时的同一次桥调用），宿主拒绝，
窗口提示「无法打开 … 该文件使用格式 34 写入，本版本鲸灵读取格式 37；请用写入它的版本导出后再打开。」
工程保持原样，控制台无错误。

第 6 条通过：500 个节点、499 条执行边的图打开约 0.3 秒；真实鼠标拖动一个节点约 0.6 秒（节点移动了
155 个单位）；从一个节点的执行出口拖到下一行另一个节点的执行入口约 0.9 秒，边数 499 → 500；
连续滚轮缩放 2.3 秒共 387 帧，平均 6 毫秒、最长 12 毫秒一帧。控制台无错误。

### 第 2 条的真机结果（2026-12-10，走了一半）

用真实 MCP 客户端写入一个含两个 `if` 容器的宏（第一个走 `then`，第二个走 `else`，各有一个延迟节点），
界面确认后写进工程；在工作台里打开它、载入运行页并运行。

- 运行行里有 `if1`、`t1`、`if2`、`e1` 四步。`then` 子图执行时，图页在 `then` 子图里把 `t1` 标成当前
  节点（已验证）。
- `else` 子图：有一次运行里 `e1` 跑完了（运行行有结果），但图页从未把 `e1` 标成当前节点；另一次探查里
  `t1` 完成后数秒内，运行行没有再出现 `if2` 或 `e1` 的当前状态。原因没有查清，疑似宿主运行侧对第二个
  容器之后的步骤的「当前」标记有问题，留作后续排查。
- 画布这一侧是好的：点选节点、进子图、运行页载入都正常。
