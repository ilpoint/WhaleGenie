# 图编辑前端

所属：[WhaleGenie 开发说明](../dev.md)。目标、已定决定与切片顺序见 [graph-editor-goals.md](graph-editor-goals.md)；
架构决策见 [ADR 0004](../adr/0004-frontend-graph-editor.md)、[ADR 0006](../adr/0006-react-flow-canvas.md)、
[ADR 0007](../adr/0007-curated-input-pins.md)、[ADR 0008](../adr/0008-new-node-defaults.md)、
[ADR 0009](../adr/0009-parameter-applicability.md)、[ADR 0010](../adr/0010-value-range-from-catalogue.md)；
验收记录见 [testing-graph.md](testing-graph.md)。

## 现状

图页在**独立工作台窗口**：`webui/src/app/workbench.ts` 的 `wg-workbench`，编辑页签是 `wg-graph-page`，
运行页签是 `wg-run`。图页既能读写独立的 `.graph.json`，也能通过 `graph.openMacro` / `graph.saveMacro`
打开工程工作流名或 `.wgmacro` 包里的 `MacroItem.Graph`，保存时写回同一个工作流体并落盘。

- 画布是 React Flow；节点卡片只显示信息，双击打开动作浮窗编辑；输入引脚默认只给点位、矩形、窗口规则与区域，
  其余由节点在浮窗「参数来源」里开，或把线拖到卡片上选；新节点按目录默认值预填。
- 容器的子步骤嵌套画在容器卡片里；每个子列表的「＋」决定动作库的新动作加到哪里。
- 问题列表与保存门禁；撤销与重做（Ctrl+Z、Ctrl+Shift+Z、Ctrl+Y，一次拖动一步）。
- 运行面板的行经 `run.steps` 描到节点上；主题切换时重新取色。
- 画布每次改动后把当前文档推给宿主，宿主据此在退出路径上发问。
- 工程里的工作流：每条触发入口在起点动作前画一个节点，双击在详情里编辑，顶栏可以添加入口。
- 动作库：点卡片加到空位，拖卡片落到放手的位置（拖进容器的子列表就加进那个列表）；工具条的「录制动作」打开
  录制面板；第三个页签「Subflow」列出工程里的其他工作流与公共 Subflow。

工作流级设置在右侧检视器里：常规（名称、说明、分组）、专属设置、工作流接口；变量中心列出节点读取的变量。

## 模块

| 模块 | 职责 |
| --- | --- |
| `graph-model.ts` | 图 JSON 的类型与读写，与 C# `MacroGraph` 同形 |
| `action-semantics.generated.ts` | 由 `webui/tools/generate-action-semantics.mjs` 从 `ActionSemantics.json` 生成的语义表（形状、必填、默认值、空值含义、步骤超时）；哈希对账 |
| `graph-pins.ts` | 引脚规则：默认引脚、类型是否相合、节点当前的引脚、线能接进哪些参数；与宿主 `GraphPins` 同源 |
| `graph-feeds.ts` | 参数来源的候选：先于本节点执行、类型匹配、已命名的上游返回值 |
| `graph-defaults.ts` | 新建节点的默认值：目录给的数字、开关、选项与建议的步骤超时 |
| `graph-applicability.ts` | 参数何时适用：必填参数只在目录声明的条件满足时才算缺；与宿主 `GraphApplicability` 同源 |
| `graph-node-form.ts` | 浮窗写回：参数、元信息、子列表，以及数据边与引脚的去留 |
| `graph-flow-model.ts` | 文件模型与 React Flow 节点、端口、边的映射；往返不改写文档 |
| `graph-flow-node.tsx` / `graph-flow-row.tsx` / `graph-flow-press.ts` | 节点卡片（值行、返回值行、子列表标题与区域），以及「按下不算拖动」 |
| `graph-flow-canvas.tsx` / `graph-flow-surface.tsx` / `graph-flow-css.ts` | 画布适配层、React 组件与样式；运行描边与 Fluent 令牌样式 |
| `graph-flow-ids.ts` / `graph-card-size.ts` / `graph-flow-nest.ts` | 画布标识（子图路径 + 节点 id）、卡片尺寸、子列表区域的位置与子步骤的拖动范围 |
| `graph-commands.ts` / `graph-undo.ts` | 文档级命令与撤销 |
| `graph-validation.ts` | 即时校验；规则来自 `action-semantics.generated.ts` |
| `graph-problems.ts` / `graph-problems-panel.ts` | 问题码到文案的映射与问题列表；点问题把节点带到眼前 |
| `node-params.ts` | 参数字段模型（浮窗与校验用）；行表按目录声明的列 |
| `popup/action-sources.ts` | 浮窗的「参数来源」区块：输入引脚开关与来源选择 |
| `graph-value.ts` | 取值窗口与桌面拾取的会话 |
| `run-highlight.ts` | 运行行到图节点的当前与断点映射 |
| `graph-workbench.ts` / `graph-workbench-element.ts` | 页面控制器（历史、按画布标识定位节点）与 `wg-graph-workbench` 组件 |
| `graph-drop.ts` / `graph-library.ts` / `graph-run-follow.ts` | 拖放载荷与落点、录制与 Subflow 列表的命令、运行行跟随 |
| `graph-page.ts` | 编辑页签：打开与保存、动作面板、问题列表 |
| `graph-inspector.ts` / `inspector-variables.ts` / `inspector-settings.ts` / `inspector-declarations.ts` / `inspector-field.ts` / `inspector-css.ts` | 右侧检视器：变量中心、工作流设置三页签、接口声明、设置输入框 |
| `graph-bridge.ts` / `graph-session.ts` | 薄桥客户端契约；文档落在哪里、怎么写回、未保存状态 |
| `graph-actions.ts` | 宿主给出的动作名称；按名称或 key 搜索 |
| `graph-triggers.ts` | 触发入口的桥客户端（`graph.triggers` / `graph.trigger`）与入口节点在画布上的位置 |
| `trigger-window.ts` / `trigger-details.ts` / `trigger-add.ts` | 入口详情的窗口、迁移前的字段界面、顶栏的添加入口 |

页面已不再引用 `node-params-panel.ts` 与 `graph-value.ts`（各自的测试还在跑），删除待用户处理。

## 约束

- `@xyflow/react` 的 import 只出现在 `graph-flow-*.ts(x)`（画布适配层、React 组件与节点卡片；ADR 0006）。
- 用户可见文案走 `Strings`；节点里的文字取自词表，不写死。
- 颜色只取 Fluent CSS 自定义属性，不在页面另建色板。
- 画布往返必须无损：画布画不出的值（行、对象、子图）以文档为准，不得用端口名或动作类型名顶替；
  端口由动作语义目录决定，文件里已存在的边保留自己的端口。
- 画布上的每次改动都换算成文档再交给工作台（撤销按整篇文档记）；拖动一步只记一步。
- 编辑校验只是体验；保存与运行前的最终判定仍由 C# `GraphValidator` 做，两边规则同名同义。
- 引脚与连线资格只有一套规则：页面 `graph-pins.ts`、宿主 `GraphPins` 与 MCP `addEdge` 读同一份目录，
  共享夹具 `tests/fixtures/graph/pins.json` 对账；不在页面另写清单。
- 参数何时适用以动作目录为准：页面、宿主校验、引擎的运行前检查读目录，旧浮窗读展示文件；
  展示文件与目录对必填参数的适用条件必须一致，由 `GraphApplicabilityTests` 对账（ADR 0009）。
- 缺参数以引擎口径为准：必填、适用、没写，并且目录既无默认值也无空值含义的参数才算缺（行表照旧要写）；
  页面与宿主同规则，共享夹具 `tests/fixtures/graph/missing.json` 对账（ADR 0012）。
- 数值范围与选项以动作目录为准：页面、宿主 `GraphValueChecks` 与弹窗读同一份目录范围，
  共享夹具 `tests/fixtures/graph/ranges.json` 对账（ADR 0010）。

## 验证

- `webui` 内 `npm run check`（lint + Vitest + tsc + build）。
- 单测在 `webui/tests/graph-*.test.ts`、`node-params*.test.ts`、`run-highlight.test.ts`。
- e2e：`webui/e2e/graph-editing.spec.ts` 按页面的真实行为断言，由 mock 桥驱动；真实宿主的行为靠 CDP 场景。
- 图文件、校验与执行的 C# 用例在 `tests/WhaleGenie.Domain.Tests` 与 `tests/WhaleGenie.Tests` 的
  `Graph*Tests` / `MacroGraph*Tests` 里。
