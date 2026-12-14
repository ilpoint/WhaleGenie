# 界面与主题

所属：[WhaleGenie 架构](../architecture.md)。

## 7. 界面与 FluentAvalonia

### 7.1 状态边界

| 状态 | 主要持有者 |
| --- | --- |
| 项目文档态 | `ProjectWorkspace`（Domain）：工作流、触发器、路径、修订号、`Changed` 与整体替换 `Replaced`；`ProjectSaver`（App）是工程包唯一队列，`IPackageStore`/`FilePackageStore` 是它和导入导出共用的原子读写边界；`ProjectSaver` 用 `ReplaceAsync` 把打开/重载与在途写串行化 |
| 图编辑态 | 网页图页（`graph-page.ts`/`graph-workbench.ts`）：画布、草稿、撤销与图 JSON；`GraphDocumentService`（App）持有当前图、修订号与未保存状态，`GraphEditorDocuments` 把它交给退出询问与工程替换 |
| 运行期态 | `TriggerRuntime`、运行宿主和窗口字段：触发快照、浮动界面、恢复和运行显示 |
| 系统开关 | `SystemState`（App）：页面、热键与窗口读写同一个对象，触发宿主跟随它启停 |
| 纯界面态 | 窗口与控件：拖动、落点、滚动、焦点和弹出层 |

图页是图的编辑事实来源：画布交互、草稿、撤销与图 JSON 序列化在 `webui/`；`GraphDocumentService`
（App）持有当前图、修订号与未保存状态，`GraphEditorDocuments` 把它交给退出询问与工程替换。
`graph.apply` 用 `baseRevision` 拒绝过期应用；文件打开/保存由页面自己的文件选择与 `graph.open`/
`graph.save` 完成。工作流包里的图走 `graph.openMacro`/`graph.saveMacro`：按工程工作流名读当前
`MacroItem.Graph`，或按 `.wgmacro` 路径读包里的一份工作流体；保存写回同一个工作流并落盘到包，独立
`.graph.json` 仍作为离线兜底。

工程替换（打开/重载/关闭全部）先经 `ProjectSession.PrepareProjectChangeAsync`：图有未保存改动时
问一次保存/放弃/取消，工程本身脏时再问工程保存；取消则原工程不动。MCP 在 `IEditorDocuments`
报告有未保存/打开的图文档时拒绝应用草稿并要求重试。

窗口与视图按功能分目录：`Views/Pickers`（取色/区域/点位/UIA 覆盖层与拾取宿主）、
`Views/Common`（跨窗口的画法辅助与元素测试框）、`Views/Run`（元素测试的闪烁框）、`Views/Settings`
（主题探针）与 `Views/Shell`（窗口外壳与包文件保存）；`ViewModels` 只剩 `Mcp` 与 `Shell`。
图编辑、值编辑与运行界面都在网页壳（§7.6）或 `WhaleGenie.ValueEditing`；原生侧只保留要抓桌面或
透明置顶的拾取器与网页宿主。命名空间仍是 `WhaleGenie.Views` 与 `WhaleGenie.ViewModels`，所以搬文件
不改类型名，XAML 也只改资源字典那几条 `avares` 路径。

XAML 使用编译绑定，CommunityToolkit.Mvvm 提供源生成命令。窗口后置代码继续处理拖放、窗口生命周期
和控件交互，不以“窗口零逻辑”为目标；项目与设备等有状态服务仍由组合根提供。

### 7.2 图编辑与共享值编辑

图编辑的界面在网页壳（§7.6）：`graph-page.ts` 读取/保存独立 `.graph.json` 与工作流包里的
`MacroItem.Graph`，`graph-workbench.ts` 组合画布与参数面板；C# 只保留 `GraphSessionBridge` 的
`graph.snapshot/apply/open/save/current/actions/openMacro/saveMacro` 与文件 I/O。
`MacroStep.Detail`/`InputMark`/`MetaSummary`、`StepLists` 与 `ActionSemantics` 仍是运行与防御校验的
读法来源；页面不另写第二套字段规则，字段规则来自 `ActionSemantics.json`。共享值编辑仍在 C#：
`WhaleGenie.ValueEditing` 的 `ValuePickerViewModel`/`HeadlessValueSession` 服务运行断点，页面只画
`EditorValueSnapshot` 并回传值命令。桥方法、运行与取值编辑的实现细节见文末的
[实现记录](#图编辑与共享值编辑的实现记录)。

### 7.3 主题资源

视觉契约与令牌角色的用法见 [DESIGN.md](../../DESIGN.md)；本节只记实现层的资源分层与例外。

`App.axaml` 使用 `FluentAvaloniaTheme`，控件模板和密度由 FluentAvalonia 提供。项目自身维护三层资源：

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 语义令牌 | `Themes/Tokens.axaml` | 深色、浅色和自定义主题的颜色、画笔、字号、间距与圆角 |
| Fluent 资源键 | `Themes/FluentKeys.axaml` | 将 FluentAvalonia 模板读取的资源键映射到项目令牌 |
| 自定义控件类 | `Themes/Controls.axaml` | 项目控件族及其状态、变体和必要模板补充 |

原生只剩 `FluentAvaloniaTheme` 一套主题；`Avalonia.Themes.Fluent` 不作为应用主主题。`ThemePalette` 与
`ThemeController` 负责应用和保存主题选择。新增样式时须遵守 `Controls.axaml` 文件头的登记规则，
并通过相关样式测试。

`App.axaml` 只合并主题与上面三层资源，不写控件样式：控件类一律落在 `Themes/Controls.axaml`，
这样选择器的顺序与登记表只有一处。`StyleVocabularyTests` 与 `ControlsRegistryTests` 连 `App.axaml` 一起读，样式若再漂回应用层，
“挂了类却没有样式”的报告仍看得见，不需要另开白名单。

`FluentAvaloniaTheme` 没有接手 `ContextMenu` 的控件主题。库的 `ControlThemes/BasicControls` 里有
`Menu`、`MenuItem`、`MenuFlyoutPresenter` 和 `Separator`，唯独没有 `ContextMenu`，而它的模板原本由
`FluentTheme` 提供。`Themes/Controls.axaml` 的 `Styles.Resources` 里因此有一份按项目令牌写的
`ContextMenu` 模板：删掉它，每个右键菜单仍会打开、`IsOpen` 仍为真，但屏幕上不画任何东西。
不要为此重新引入 `<FluentTheme/>`，那会盖掉层 1 已经映射好的颜色。`MenuThemeTests` 核对这份主题
存在、打开后的菜单有尺寸和 `ItemsPresenter`。

### 7.4 窗口与覆盖层

普通应用窗口继承 `AppWindow`，后者继承 `FAAppWindow`。`WindowChrome.Attach(this)` 把标题栏
约定收成一处：它把标题栏交给内容，画上鲸鱼图标和窗口标题，并留出系统按钮需要的宽度。需要把内容
伸进标题栏的原生窗口在构造函数里调用它；普通应用窗口使用库默认标题栏。标题文字跟随
`Window.Title`，所以运行中会改名的窗口不必自己同步。

框选、取色、点与元素拾取、窗口拾取和元素测试框等无标题栏覆盖层继续使用 Avalonia `Window`；悬浮菜单、
轮盘、窗口悬浮按钮与程序问话由 `WebOverlayWindow` 承载网页路由。程序问话的 `PromptOverlayHost` 使用
`#overlay/prompt`，提问走 `prompt.request/respond`，不再创建原生问话窗口。
拾取器打开时先通过 `AppWindows.StepAside` 隐藏鲸灵窗口，再取屏幕；取图一律经过 `ScreenReady`：
它连拍到相邻两张一致为止，因为桌面复制器在收不到新帧时会继续交出隐藏前的画面，只等合成器
（`DwmFlush`）不足以保证这一点。取色器铺满整个桌面并显示这张冻结的画面，放大镜是它上面的浮层，
所以看到的就是取到的，滚轮也不会翻动后面的内容。

无头平台的窗口句柄均为 0，`AppWindow` 清理 FluentAvalonia 在此情形下重复使用的内部句柄表。
该处理只服务无头会话，真实窗口仍由 FluentAvalonia 管理。

### 7.5 设置页

设置是主壳内容区里的网页窗口：`webui/src/features/settings/settings-window.ts` 管外框，页面
`settings-page.ts` 从 `settings.state` 读一份快照；常规卡片里的
“自动保存项目”默认开，开启后 `ProjectSaver` 在工作流提交进项目、启停工作流或改触发器之后把工程包写回，
关闭后仍由显式保存与退出询问负责。没有上次项目的首次启动落到
`%APPDATA%\WhaleGenie\projects\default.wgmacro`（默认项目），在第一次真正保存前不创建空文件。常规、语言、主题、热键、声音、屏幕读取、画面、
输入、驱动、存储、悬浮菜单、窗口规则、轮盘菜单与轮盘扇区动作都在页面里编辑。设置项统一成标题、短说明
与右侧控件；布尔项用 `fluent-switch`，快捷键用共享的 `wg-hotkey-keys`，长说明用 `wg-info-hint`
气泡；搜索与分类高亮由 `settings-navigation-controller.ts` 管。改动逐项经桥写回同一个
`SettingsViewModel/LocalSettings`；主题走
`theme.get/theme.set`，语言变化由 `strings.changed` 推回页面。C# 仍是唯一设置模型，页面不保存第二份
设置文件；设置项一律即时生效并立即落盘。悬浮菜单的“默认禁用，只在指定软件下唤出”经
`settings.menu.onlyInPrograms` 写回本机设置，并随 `GlobalHotkeyPlan` 交给运行时；`NativeSurfaceHost`
打开前用 `ProjectTriggers.HasContextMenuRule` 判定，默认页和通用页不算程序规则，未命中时调用键保留
普通按键行为。置顶记忆同样走 `settings.menu.rememberPin`。

悬浮菜单规则与轮盘场景共用一个 `wg-window-rule` 对话框。两者都从 `window.list` 取当前打开的窗口，`window.pick`
经 `WindowPickHostHolder` 打开原生 `WindowPickWindow` 框和共享 `picker-bubble` 取得一个窗口。规则本身由页面编辑后经
`settings.menu.rule.*` / `settings.wheel.scene.*` 写回项目。轮盘的扇区动作在网页里选工作流、备注和图标，
位置坐标与扇区几何由 C# 的 `WheelGeometry` 算好后随快照返回，保证编辑器和实时轮盘不会各画一套。
图标选择在页面内完成：`icon.names` 列出本构建认识的图标名、`icon.path` 按名取 Lucide 路径，
图片文件经 `dialog.pickImage` 选取；悬浮菜单格与设置轮盘的图标写回都走 `surface.menu.cell.icon`。

关于页同样是网页：Help 菜单进入 `about` 路由，`app.about` 交出版本可以格式化的项目地址和随包
嵌入的第三方组件清单；项目链接经 `app.openExternal` 交给系统浏览器。原生关于窗口与主题调色板已删除。

导入/导出也走网页：`project.importPlan/importApply` 与 `project.exportPlan/exportApply` 由
`PackageTransferService` 负责计划与应用，网页 `wg-transfer` 向导收集勾选与全局变量决定；它只把文件读写交给
`IPackageStore`，把单独 Subflow 的落点交给 `IPublicLibraryStore`，不再直接调 codec。原生侧不再有选择工作流或
冲突确认的窗口。工程和公共 Subflow 库是同一种 `.wgmacro` 包；工程包可以带
`library/entries.json` 内嵌库，工程选择器选到只有库区段的包时先显示同一个**包内容预览**，再让用户
选择打开工程或合并公共 Subflow，而不是先报“不是工程”。打开、导入与导出共用这份内容摘要；页面只展示
程序给出的摘要，不自行判断包种类。`TransferPlanner` 是这条流程的纯核心：它从包内容和工程快照算
出行、冲突、选择与报告；`PackageTransferService` 只负责读包、执行计划和写回，不再把判断藏在 I/O
旁边。


### 7.6 网页壳与桥接

> 三块运行期浮层（悬浮菜单、轮盘、窗口悬浮按钮）已全部迁到 Lit 透明浮层，原生窗口已删除；宿主、桥通道、
> 契约与验收清单见 [surfaces-migration.md](surfaces-migration.md)。
> 已落地：桥按 `Main/Menu/Wheel/Panel/Workbench` 路由；`surface.menu.*`、`surface.wheel.*`、
> `surface.panel.*` 的命令、快照与页面类型已生成；工作台是第二个网页壳窗口，不是浮层。

网页壳是程序的主界面：主壳放标题栏、导航、工作流列表、公共 Subflow 库、按键替换与设置；图页与运行调试在独立的
**工作流工作台**窗口，两个窗口都绘制网页，由各自的 WebView 控件承载。系统开关、触发器、悬浮菜单、轮盘、
浮层、后台问话、恢复/未保存流程以及文件与导入/导出编排都不再挂在一个原生主窗上；主壳接管
ProjectSession、NativeSurfaceHost 与 TriggerHost，工作台只共享 `BridgeServer`、工程、未保存的图文档集
与运行会话。设置页、运行面板、图页、关于与帮助都已走网页入口；`MainViewModel` 只为原生拾取器
转发项目视图，项目替换与未保存询问由
`ProjectSession`/`ShellProjectChangeGuard` 负责。窗口本体 `WebShellWindow` 只保留外框
职责——尺寸、窗口状态、拖动与缩放——其余全部是页面的事；页面画的四边/角手柄经
`window.resize` 把方向交回来，窗口换成对应 `HT*` 的边框消息，网页视图盖住客户区时也能拉伸。

关闭窗口或退出时有未保存的修改，宿主通过问话层（`IUserPrompt`）问「保存 / 不保存 / 取消」，网页侧由
`prompt.respond` / `dialog.respond` 交回答案；页面未 ready 或重载时由 `PromptBridge`/`overlay/prompt` 的
网页问话浮层接住，不再回退原生框。图页的未保存状态由 `graph.current` 告诉宿主（见文末的[实现记录](#图编辑与共享值编辑的实现记录)），
没有 `editor.leaveAsked` 这样的通道。

导航默认落在工作流列表，`#home` 只作为旧地址的别名，不保留第二个页面。活动栏主区固定工作流、公共 Subflow 库与
按键替换，底部常驻系统开关与
开关键：`system.state` 给初始快照，`system.changed` 在开关、设置快捷键或配置变化后推送；组合键由
页面按 `+` 拆行显示，但键名与“未设置”的说法由程序给出。公共 Subflow 库按“无触发的可调用工作流”工作：库页
管理本机条目、可新建空白条目并从工作流包导入；工程包的内嵌库随工程打开。工作流编辑只有图页一种形态：它一次编辑
一个工作流体（工程工作流或包里的工作流），没有文档页签，也没有 Subflow 页签；Subflow 的声明与调用步骤随工作流体一起保存。

分层是一条硬边界：

| 层 | 位置 | 职责 |
| --- | --- | --- |
| 宿主适配 | `src/WhaleGenie/Web/` | `WebShellWindow`（主壳与工作台共用的外框与网页装载）、`WorkbenchWindowHost`（工作台窗口、关闭询问与焦点回主壳）、`ShellWindowRegistry`（活动窗口/拾取器）、`WebOverlayWindow`（透明浮层与问话宿主）、`PromptOverlayHost`（固定 520×400 问话窗口）、`OverlayProbeWindow`（Debug 首帧探针）各自持有 `NativeWebView`；`WebBridge` 只做网页消息与桥之间的管道 |
| 桥协议与处理器 | `src/WhaleGenie.App/Bridge/` | `BridgeServer` 路由请求/应答/事件；全部处理器（应用、字符串、主题、窗口、项目、系统、公共 Subflow 库、图、设置、运行、问话）与端口在此；UI 只实现端口 |
| 触发会话与原生面 | `src/WhaleGenie/Runtime/` | `TriggerHost` 持系统热键、计划与声音（只在主壳）；`NativeSurfaceHost` 持菜单、轮盘、浮层与前台订阅；`RunQuestionHost` 编排后台问话；`ProjectSession` 持恢复与未保存流程；`SystemState`（App）是页面/热键/窗口共写的开关 |
| 网页前端 | `webui/` | Lit 组件、桥客户端、词表与主题 store、mock 宿主 |

桥处理器不引用 WebView 控件类型（`WebUiBoundaryTests` 按源码检查），只与 `IBridgeChannel`
这根文本管道说话——无头测试用内存管道直调处理器，不需要浏览器。协议是三类信封：请求
`{id, method, params}`、应答 `{id, ok, result|error}`、事件 `{event, payload}`；方法名
`域.动作`，错误码是稳定词表（`NoSuchMethod`、`BadArgument`、`Internal`）。载荷的形状写在
`WhaleGenie.Contracts`，由 `tools/WhaleGenie.ContractsGen` 生成页面的
`generated/types.ts` 与 `generated/methods.ts`；页面不手写线缆类型，`client.call` 的方法名是
`BridgeMethod` 联合，拼错在编译期就被拦住。状态类事件在发送前按事件名合并（新值覆盖尚未发出的
旧值），流式事件用 `BridgePushMode.All` 保序全部送出；队列由一把锁和一个泵串行处理。页面注册好
收信口后发 `bridge.ready`，宿主在此之前缓存推送，语言或主题的早到变化不会丢。

编辑权威按 [ADR 0004](../adr/0004-frontend-graph-editor.md) 迁移：图编辑文档与编辑校验在页面，
C# 保留执行、文件与 MCP 快照的权威。当前过渡期内 `ProjectWorkspace` 仍是程序侧文档模型；
系统开关、触发状态、语言与主题仍在程序侧，页面只做呈现与命令；程序侧的变化以事件推给页面（`strings.changed`、
`theme.changed`、`window.changed`、`project.changed`）。系统开关不在页面或窗口里：
`SystemState` 在 `WhaleGenie.App`，页面、热键与窗口写同一个对象，触发宿主跟随它启停触发器；
声音由宿主播，页面不自行发声。词表由 `Strings.Snapshot()` 按当前语言解析成
整包下发，页面没有回退逻辑；主题经 `ThemeController` 应用并落盘，页面用 Fluent 令牌铺色，不读
设置文件。页面文案硬编码由同一条测试拦住（见 `WebUiBoundaryTests`）。

## 图编辑与共享值编辑的实现记录

图编辑的交互、布局、命中测试、草稿与撤销在 `webui/`：`features/graph/graph-page.ts` 提供独立
`.graph.json` 与工作流包工作流体的读取与保存，`graph-workbench.ts` 组合画布与参数面板，`graph-editor.ts`
是唯一接触 `@xyflow/react` 的适配层（节点是 React 组件，见 [ADR 0006](../adr/0006-react-flow-canvas.md)），
校验规则来自 `action-semantics.generated.ts`。C#
只保留 `GraphSessionBridge` 的 `graph.snapshot/apply/open/save/current/actions` 与
`graph.openMacro/saveMacro`：它携带当前图与 `revision`，保存前由 `GraphValidator` 做运行时防御
校验；工作流包写入经 `IPackageStore`，不把归档格式带到桥里。页面停手后经 `graph.current` 把当前图推给
宿主，宿主据此置脏并在退出路径发问；`graph.actions` 下发动作的本地化名称与分类。工作台不再有 `editor.*` 命令，也没有工作流页签；
主窗口打开图页只是把工作台带到前面。

图工作流的默认运行由 `RunViewModel` 交给 `MacroGraphRunner`：`MacroGraphExecutor` 先校验并用
`GraphExecutor` 排出执行顺序，随后同一 `MacroRunner` 按该顺序执行节点与子列表；非法图与环在
任何设备动作开始前被拒绝。树工作流仍走原步骤树路径。

取值编辑仍在 C#：`HeadlessValueSession` 与恢复的 `ValuePickerViewModel` 在 `WhaleGenie.ValueEditing`
里持有 Token 结构、光标、撤销与检查；运行断点的 `run.breakpointValue` 只传 `EditorValueSnapshot`
和插入/摘除/换运算符/包裹/移动/常量输入命令。网页的 `wg-value-editor` 只画结构带、符号/变量/函数
三盘，页面从不解析或重写公式文本。

桌面拾取由 `IGraphPickerHost` 承接：图页的 `graph.pick` 交出动作、参数、当前值与节点上别的字段，
`GraphPick` 按动作目录的拾取方式算出请求并把回答换回文件写法（窗口规则保留字段原先选的比较方式），
`GraphPickerHost` 打开原生窗口拾取（`WindowPickWindow` + `PickerBubbleHost`，或原生的颜色/UIA/BrowserPicker），
页面把值写进自己的图。目前只接整值字段（窗口规则、颜色、元素、浏览器选择器）；行表类拾取
（区域、图片、颜色点）要等行编辑器。原生拾取器打开前仍由 `AppWindows.StepAside` 让开鲸灵窗口。

偏差点选由 `LookPickBridge` 把请求推到
`BridgeSurface.Workbench`，由工作台页面内的 `wg-look-pick` 模态承接；冻结画面、框与颜色行仍由页面
绘制，行的新增/编辑/删除在 `wg-look-entries`。它是工作台内的卡片，不另开窗口，卡片外的桌面保持活动。
打开拾取器只查找基准色锚点，不执行保存用的完整 `points` 行——空行或半填行不能阻止补全。
`PrepareLook` 已随旧编辑会话删除；`LookPickBridge` 仍保留请求/应答通道，图参数面板接入前由值编辑
草稿与运行断点共用同一套快照。颜色行在拾取期间对应值编辑草稿的可回滚快照，取消会恢复。行单元格的
右键编辑调用同一个 `wg-value-editor`，不另造行文本窗口。`WorkbenchLookPickPresenter` 只负责把工作台
窗口带到前面，不再创建第二块 WebView。

取值编辑的拾取与运行查看共用 `LookView`/`LookMark`：图像、原图尺寸、发送图尺寸、屏幕原点、中心、标记的
位置/尺寸/角色/分数/文字和 `Kind`/`Minimum`/`Note`/`Source`/`Method`/图片序号。合同只带原始值，网页按
`Look.*` 词表格式化。`wg-look-pick` 是编辑壳，`wg-look-view` 是只读壳；画布、缩放、标记与命中模型由
`features/look/` 共用。`RunLook` 随 `run.look` 推 320px 缩略图与全部元数据；打开查看器时
`run.lookImage` 按 `stepId` 取一次全分辨率 PNG 和参考图，`run.lookSave` 走原生文件对话框保存带标记或
原图。`run.lookSelect` 固定一帧，`run.lookLatest` 清除固定；失败步骤强制回到它自己的帧。步骤行的
`hasLook` 由 `RunNode` 推出，`OutcomeKind` 保留引擎的稳定结局标记供页面着色，显示文字仍由
`Outcome` 提供。运行调试页的工作流列表、命令条、步骤、变量/取景检查器和日志共用同一份 `RunState` 快照；
页面只保留一份由推送合并出的当前帧列表，历史归属和淘汰仍以 C# 的 `LookHistory` 为准。断点条件用
`run.breakpointValue`：同一套 `ValuePickerViewModel`/`wg-value-editor` 打开和回写，
`run.breakpointRule` 只写命中次数时保留原表达式。

网页侧的页面状态在 `features/graph/`：`graph-page.ts` 负责文件选择与下载，`graph-workbench.ts`
组合画布、参数面板与运行描边，`graph-model.ts`/`graph-adapter.ts`/`graph-commands.ts` 承担形状、
映射与文档命令，`graph-validation.ts` 即时校验，`node-params.ts`/`node-params-panel.ts` 是图参数
面板。订阅与 window 监听由 `shared/lit/` 的 controller 绑定到元素生命周期。mock 宿主不再复刻编辑器
会话；图页的文件读写走浏览器自己的文件选择与下载。

桥推送的时序也是契约：ready 前同一事件只留最新一份；页面显式取 `project.state`、`theme.get` 或
`strings.bundle` 时清掉同域 pending；所有发送串行。页面问话在无页时立即答否，页内应答超时也
答否，删除、关闭或退出不会等一个不会到来的对话框。错误 `message` 由 `Strings` 生成，页面只
显示，不自己拼英文。页面在 pointerdown/focusin/keydown 时经 `window.focus` 报告文本框焦点；
`WebShellWindow` 结合 `IsActive` 实现 `ITriggerFocusProbe`，系统热键与工作流启停键问的是活动窗口。

`webui/` 用 npm 构建（Vite + TypeScript + Lit + Fluent UI Web Components），产物是一个内联全部
脚本与样式的 `index.html`，随程序输出与发布包一起走；开发用 `npm run dev` 起带 mock 宿主的
热重载服务，程序以 `--webui-dev` 指向它。需要与桌面交互、透明置顶的拾取器留在
Avalonia 一侧（见 7.4）；运行浮层已由网页承载，网页只负责按钮、规则表单和结果呈现。
