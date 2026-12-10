# 图编辑前端

所属：[WhaleGenie 开发说明](../dev.md)。规格见 `.codeartsdoer/specs/macro_graph_editor/`，架构决策见
[ADR 0004](../adr/0004-frontend-graph-editor.md)。

## 现状

图页在**独立工作台窗口**：`webui/src/app/workbench.ts` 的 `wg-workbench`，编辑页签是 `wg-graph-page`。
主壳 `wg-shell` 把 `editor` / `run` 路由回宏列表（`webui/src/app/shell.ts`），所以编辑页只能从工作台
窗口进入。图页既能读写独立的 `.graph.json`，也能通过 `graph.openMacro`/`graph.saveMacro` 打开工程宏名
或 `.wgmacro` 包里的 `MacroItem.Graph`，保存时写回同一个宏体并落盘；独立文件保留为离线兜底。选中节点会在
画布右侧挂出参数面板：值参数可编辑并立即写回文档，连线参数只读并标明「连线传入」；「返回值」行表可以增删
与命名（数据边靠它才知道值存到哪里）；子列表与其它行表不在面板里，它们需要各自的编辑器。图有问题时画布上方列出问题，点一条指明节点的问题会把该节点带到眼前并
打开它的参数；有问题时两个保存按钮不可用。撤销与重做有按钮和快捷键（Ctrl+Z、Ctrl+Shift+Z、Ctrl+Y）：
一次拖动只占一步，文档级的历史是唯一的一份，画布库自带的历史不参与。动作面板与节点标题显示宿主按当前
语言给出的动作名称（`graph.actions`），搜索按名称或 key；作者没起名的节点在文件里不存标题。保存宏时
宿主若答 `NeedsPath`（工程没存过盘），页面弹出保存对话框再试一次，取消就什么都不写。运行面板的行经
`run.steps` 事件描到对应节点上（当前节点与断点），主题切换时重新取色；描边颜色只取 Fluent 令牌。画布每次改动后
（停手 400ms）经 `graph.current` 把当前文档推给宿主，宿主据此知道有未保存的修改并在退出路径上发问；有未保存
修改时页面拒绝打开别的文档。

| 模块 | 职责 |
| --- | --- |
| `webui/src/features/graph/graph-model.ts` | 图 JSON 的类型与读写，与 C# `GraphFile` 同形 |
| `graph-flow-model.ts` | 文件模型与 React Flow 节点/端口/边的映射；端口来自动作语义目录，往返不改写文档 |
| `graph-flow-node.tsx` / `graph-flow-row.tsx` | 节点与行内编辑：值就地改，取值、拾取、子图与断点经事件交给页面 |
| `graph-flow-canvas.tsx` / `graph-flow-css.ts` | 唯一 import `@xyflow/react` 的适配层；运行描边、Fluent 令牌样式 |
| `graph-sync.ts` | 把画布现状变成目标文档所需的最小操作序列（纯函数）与应用入口 |
| `graph-commands.ts` / `graph-undo.ts` | 文档级命令与撤销 |
| `graph-validation.ts` | 即时校验；规则来自 `action-semantics.generated.ts` |
| `graph-problems.ts` / `graph-problems-panel.ts` | 问题码到文案的映射与问题列表组件；点问题把节点带到眼前 |
| `node-params.ts` / `node-params-panel.ts` | 参数面板模型与 Lit 组件；连线参数只读 |
| `run-highlight.ts` | 运行行到图节点的当前/断点/结果映射 |
| `graph-workbench.ts` | 组合以上模块的页面控制器与 `wg-graph-workbench` 组件 |
| `graph-page.ts` | 编辑页签：文件/宏选择、打开与保存、动作面板 |
| `graph-bridge.ts` | 薄桥客户端契约；C# 端由 `GraphSessionBridge` 提供 `graph.*` |
| `graph-session.ts` | 文档落在哪里、怎么写回；没有位置时问保存对话框，取消不写；把画布现状推给宿主并记着有没有未保存修改 |
| `graph-actions.ts` | 宿主给出的动作名称与分组；按名称或 key 搜索 |

## 约束

- `@xyflow/react` 的 import 只出现在 `graph-flow-canvas.tsx`（见 [ADR 0006](../adr/0006-react-flow-canvas.md)）。
- 用户可见文案走 `Strings`；节点里的文字取自词表，不写死。
- 颜色只取 Fluent CSS 自定义属性，不在页面另建色板。
- 画布往返必须无损：画布画不出的值（行、对象、子图）以文档为准，不得用端口名或动作类型名顶替；
  端口由动作语义目录决定，文件里已存在的边保留自己的端口。
- 画布上的每次改动都换算成文档再交给工作台（撤销按整篇文档记）；拖动一步只记一步。
- 编辑校验只是体验；保存/运行前的最终判定仍由 C# `GraphValidator` 做。两边的规则同名同义：数据边要求
  上游给返回值命名、两边形状匹配、上游先于下游执行（环只按执行边判断）。

## 未完成

未完成工作只登记在 [roadmap](../roadmap.md)「宏图编辑器」节；本页只记模块与约束。

## 验证

- `webui` 内 `npm run check`（lint + Vitest + tsc + build）。
- 往返与端口：`webui/tests/graph-adapter.test.ts`；增量同步与重绘请求：`webui/tests/graph-sync.test.ts`。
- `webui/spike/` 是本机 spike：`npm run dev -- --port 5174` 后打开 `/spike/index.html`。
- e2e 目前全部跑在 mock 桥上（`webui/e2e/graph.spec.ts`），不覆盖真实宿主。
- 图文件、校验与执行的 C# 用例在 `tests/WhaleGenie.Domain.Tests` 与 `tests/WhaleGenie.Tests` 的
  `Graph*Tests` / `MacroGraph*Tests` 里。
