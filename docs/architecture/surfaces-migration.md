# 原生浮层迁移到 Lit：轮盘、悬浮菜单与窗口悬浮按钮

所属：[架构](../architecture.md)、[界面与桥接](interface.md)。
状态：已完成（2026-11）。三块运行期浮层、桥的多面路由与契约都已落地；剩余只有真机验收和
tier-1 拾取覆盖层的成本决策（见 §5、§7）。结构见 [ADR 0002](../adr/0002-csharp-webui-split.md)。

## 1. 范围

网页壳已接管界面、编辑器、设置与运行面板；三块**运行期浮层**也已迁完：

| 浮层 | 当前实现 | 规模 | 用户入口 |
| --- | --- | --- | --- |
| ~~悬浮菜单~~ **已迁移** | Lit 浮层（`Web/WebOverlayWindow` + `features/overlay/menu`）；原生窗口已删 | — | 菜单键、系统热键、置顶菜单 |
| ~~轮盘菜单~~ **已迁移** | Lit 浮层（`WheelOverlayHost` + `features/overlay/wheel`）；原生窗口已删 | — | 轮盘手势、重复键、按程序/工作流切换 |
| ~~窗口悬浮按钮组~~ **已迁移** | Lit 浮层（每组一个 `PanelOverlayHost`）；原生窗口已删 | — | 窗口悬浮按钮热键、分组显示、跟随前台窗口 |

桌面拾取器（`Views/Pickers`）的界面分批迁入网页覆盖层，抓屏、取色与跨窗口叠加仍由原生提供；
窗口拾取已完成，其余迁移顺序见 §7。

## 2. 目标结构

### 2.1 一个可复用的透明浮层宿主

新增 `Web/WebOverlayWindow`：无边框、置顶、不抢任务栏、尺寸由页面报告；内容是一块
`NativeWebView`，按 `path` 加载同一份网页产物的路由（`#/overlay/menu`、`#/overlay/wheel`、
`#/overlay/panel`）。

公开 API 只有一个入口：`NativeWebView.Background`（设为透明画刷）。适配器把它交给 WebView2 控制器
的默认背景（`ICoreWebView2Controller2.SetDefaultBackgroundColor`），Windows 上的 HWND 透明由包内
`MakeHwndTransparent` 完成——**后者是 internal，不直接调用**。窗口侧仍需 Avalonia 的透明窗口
（`TransparencyLevelHint` + 透明 `Window.Background`）。

S0 探针（`--overlay-probe`，Debug）已验证这条路径可以编译，真机结论见 §3 的 S0 表。

原生侧只保留三件事：**窗口定位**（光标/前台窗口/多显示器与 DPI）、**命中与焦点策略**
（菜单需要键盘焦点做搜索；轮盘需要不抢焦点、只读原始鼠标增量）、**显示/隐藏时机**
（程序切前台、全屏、UAC 提权、屏幕锁定）。其余像素、命中、动画、滚动与文本都在页面。

**S0 结论（决定 S2/S3 的做法）**：

1. **键盘必须由页面回传。** `NativeWebView` 是独立的 HWND，点进页面后键盘全被它拿走，Avalonia 窗口的
   `KeyDown`（含隧道）收不到——第一次实测 F1/F3 因此"没有效果"。探针改为页面 `keydown` 里
   `window.chrome.webview.postMessage('probe:key:' + key)`，宿主 `WebMessageReceived` 接住再执行，
   F1（全屏，日志 `bounds=0,0,2560,1440`）、F3（重载，热帧 8 ms）、Esc（关闭）全部验证通过。
   **菜单**因此用页面自己的输入框与快捷键；**轮盘**不需要键盘，宿主把 WebView 设为不可聚焦即可。
2. **冷启首帧约 0.6 秒**，远超 50 ms。
所以浮层不能"热键按下才创建"：宿主窗口必须在程序启动时就建好并隐藏（预建预热），
热键只做 `Show()`，实测 9–25 ms；页面内容变化走命令，不再重新装载（热帧 8 ms 是上限参考）。
**页面本身不随窗口一起预热**：WebView2 的控制器在窗口没上屏时拒绝 `put_Source`（`E_ABORT`），
所以导航放在宿主第一次真正显示窗口的那一刻（`WebOverlayWindow.ShowOnScreen`），只在首开付一次
冷启首帧；已加载的页面在之后的每次打开里只重新显示。
这两条写入 §3 的 S2/S3 步骤与 §4 风险表。

### 2.2 桥的多通道

`BridgeServer` 按“面”保存通道，主壳与浮层是各自附着的一面：

- `Attach(channel)` 是主壳；另有 `Attach(BridgeSurface, channel)`，面是 `Main`/`Menu`/`Wheel`/`Panel`；
- `PushAsync(..., surface)` 与 `DropPending(..., surface)` 按面过滤；未 ready 的面只缓冲自己的事件；
- `bridge.ready` 与请求应答回到发话的那一面；`PageReset` 只在主壳换页时触发（浮层重载不等于
  壳的对话框被丢弃）；
- `IBridgeHandler` 不变；处理器照旧调用 `PushAsync`，默认面是 `Main`。

**已完成（2026-11）**：`BridgeServer` 已按面路由，`BridgeSurfaceTests`（9 条）覆盖只发所属面、
按面缓冲、ready/应答回源、`PageReset` 仅主壳、按面合并与 `PushAllAsync` 的全表面广播。语言与主题
这类所有页面共享的事实走广播，状态快照仍按面推。测试放进现有 `WhaleGenie.Tests` 而不是
新建工程：桥的既有测试与夹具都在那里，再开一个工程只会复制夹具。

### 2.3 契约：快照 + 命令，不传控件

每个浮层一组 `surface.*` 方法与 `WhaleGenie.Contracts` 记录，规则与其他命令一致：
快照是可渲染的只读形状；命令只带参数；结果回变化的切片。

**菜单**（`surface.menu.*`）：

- 命令：`state`、`activate`、`close`、`pin`、`move`、`drag`、`focus`、`edit`、`debug`、
  `image`、`macros`、`settings`、`rule.add`、`block`、`page.add`、`page.remove`、
  `cell.assign`、`cell.icon`；
- 快照：`SurfaceMenuSnapshot(Common, Context, Pinned, CanUseForeground)`，页是
  `SurfaceMenuPage(PageId, IsDefault, RuleSummary, Cells)`，cell 带 `Row`/`Column`/`EntryId`/
  `MacroName`/`IconKind`/`IconValue`/`Description`；
- 拖拽落位走 `surface.menu.move`，复用 `ProjectTriggers.MenuPages` 的既有规则；图标写回走
  `surface.menu.cell.icon`，图片经 `surface.menu.image` 在菜单挂起时打开文件对话框；
- 推送：`surface.menu.closed`、`surface.menu.pinned`、`surface.menu.refreshed`。

**轮盘**（`surface.wheel.*`）：

- 命令只有 `ready`（页面回报可以显示）与 `state`（取快照）；打开、关闭、瞄准与布局由宿主推送
  `surface.wheel.opened`/`closed`/`aim`/`changed`，页面不反向驱动窗口；
- 快照：`SurfaceWheelSnapshot(Diameter, CanvasSize, Rings, SceneName, CenterText, Slots, Aim,
  Gloss, HoverBorder, ShowGuide, HideLabelWithIcon, FollowTheme, FontSize, CenterName, CenterX,
  CenterY, Opening)`，slot 带 `Ring`/`Index`/`Label`/`IconKind`/`IconValue`/`Tone`；
- 手势状态机仍在 C#（`WheelGesture`/`WheelAim`），页面只发坐标与选择；命中判定用 C# 的纯函数
  `WheelGeometry`（`src/WhaleGenie.Domain/Models/WheelGeometry.cs`），页面用同一份扇区。

**界面面板**（`surface.panel.*`）：

- 命令：`state`、`drag`、`run`、`view`；
- 快照：`SurfacePanelSnapshot(GroupKey, Title, Horizontal, Collapsed, Items)`，item 带 `Label`/
  `State`/`IconKind`/`IconValue`；
- 位置与尺寸由 C# 的 `PanelGeometry` 计算，页面只按给定尺寸排版；变化经 `surface.panel.changed`
  推送。

## 3. 阶段

### S0 能力验证（1–2 天，先做）

真机验证透明浮层的可行性，用临时样例窗口 + 静态页，不接桥：

1. 透明 WebView2 在 Win10/Win11 上背景是否真透明（不是白底/黑底）；
2. 置顶浮层能否盖住全屏游戏（独占全屏可能失败，需记录"仅无边框窗口"）；
3. 100%/125%/150%/200% DPI 与双屏负坐标下窗口定位；
4. 打开延迟：原生窗口 vs 网页首帧，目标 <50ms 可感知延迟；
5. 键盘焦点：菜单搜索可输入；轮盘不夺焦点时仍能收到鼠标增量（原始输入或钩子转发）。

**放弃条件**：若 1、2、4 任一不达标，菜单/轮盘保留原生，只迁界面面板（它不要求像素级即时）。
这个结论写回本文，再进入 S1。

#### S0.1 探针怎么用

```powershell
dotnet run --project src/WhaleGenie -- --overlay-probe
```

只建一个透明置顶窗口与一块 `NativeWebView`，不建项目、不碰设备、不接桥。键位：`F1` 全屏、
`F2` 置顶开关、`F3` 重新装载（测热帧）、`Esc` 关闭；控制台打印"首帧完成"的毫秒数。

逐项记录（打勾或写数值），任一项失败就按 §3 的放弃条件处理：

| 检查 | 怎么看 | 结果（2026-11，本机 Win11 / 1366×768） |
| --- | --- | --- |
| 页面背景透明 | 卡片外能看见后面程序 | **通过**：卡片外的浏览器页面直接可见，无白底/黑底 |
| 置顶盖住普通程序 | 让浏览器在前，浮层仍在上面 | **通过** |
| 冷启首帧 | 首次 `Navigate` 到 `NavigationCompleted` | **607 / 685 ms** |
| 热帧 | 同一 WebView 再次装载 | **8 ms** |
| 已建窗口显示 | `Hide()` + `Show()` | **19–25 ms** |
| 置顶盖住全屏游戏 | 无边框全屏 / 独占全屏各一次 | **通过（用户真机实测）**：透明浮层在游戏全屏上可见 |
| DPI 125%/150%/200% | 拖动与全屏后位置、字号 | 待真机 |
| 双屏（含负坐标） | 副屏与 `F1` 全屏落点 | 待真机 |
| 键盘焦点 | 点页面后键入能被页面收到 | **通过**：但宿主窗口收不到键（见下） |

### S1 桥多通道 + 契约（已完成）

- `BridgeServer` 按面路由（§2.2），主壳单面先行，行为不变；
- 桥用例放进现有 `WhaleGenie.Tests`（`BridgeSurfaceTests`，9 条）：内存管道直调处理器，覆盖
  多面路由、缓冲、错误码；
- 落 `surface.menu/wheel/panel` 契约记录与方法名，生成 TypeScript；
- 验收：`ContractGenerationTests` 无漂移；`BridgeSurfaceTests` 覆盖"只发给所属面"。

### S2 悬浮菜单（先做，使用频率最高）

**已完成（2026-11）**：

- 契约 `SurfaceMenuSnapshot/Page/Cell`、`surface.menu.state` 与 `surface.menu.activate` 已生成到页面；
- App 的 `MenuSurface` 把 `ProjectTriggers.BuildMenuLayout` 投影成线上形状（图标只留名称），并可按
  `entryId` 运行工作流；`MenuSurfaceTests` 覆盖格子、禁用工作流与默认上下文页；
- 页面 `features/overlay/menu-overlay.ts`（`wg-overlay-menu`）：4×3 格子、分页、搜索、点击运行；
  `main.ts` 见到 `#overlay/menu` 时只挂这一个组件，不画壳；
- 浮层宿主 `WebOverlayWindow`（透明、置顶、不抢焦点）已建：加载同一份产物，按 `BridgeSurface.Menu`
  附着；`MenuOverlayHost` 管“建一次、光标旁显示、隐藏”，`--menu-overlay`（Debug）在壳旁打开，
  实测真实桥与真实项目数据可画出菜单面板，位置跟随鼠标。
- `surface.menu.close`：页面按 Esc 收起浮层；`surface.menu.activate` 先收起再运行工作流。
  `MenuSurfaceBridgeTests` 覆盖这两条。
- 置顶钉住：页面右上角有钉住开关，状态经 `surface.menu.pin` 写到宿主。
- 收起时机：`MenuOverlayPolicy` 规定“可见 + 未钉住 + 前台是别的窗口”才收起，`MenuOverlayHost`
  订阅设备层的前台变化并执行。策略有单测（5 组）；前台事件的真实手感仍需真机确认。
- 拖动：页面标题按下时发 `surface.menu.drag`，宿主用 `WM_NCLBUTTONDOWN/HTCAPTION` 起系统移动
  （网页自己的指针事件出不了窗口边界，这条必须由系统移动循环做）。
- 右键菜单：编辑工作流 / 调试运行 / 更换图标 / 替换工作流 / 为当前程序加规则 / 屏蔽此程序；
  格子可拖到任意页的任意格（`surface.menu.move`）。`surface.menu.edit/debug` 经 `IMenuSurfaceActions`
  打开编辑器或运行面板；`surface.menu.cell.icon` 让页面内图标选择器写回条目。`MenuSurfaceTests` 覆盖委托与写回。
- 结构操作已可用：`surface.menu.page.add/remove`、`surface.menu.rule.add`、`surface.menu.block`、
  `surface.menu.move`；页面在分页点旁提供「＋／×」，实测点「＋」后项目里多出一页（两个分页点）。
  `MenuSurfaceTests` 覆盖加页/删页与格子移动。
- **热键路径已切换（`--menu-overlay`，Debug）**：`NativeSurfaceHost.OpenMenu` 在拿到浮层时直接
  `Show()` 并置开态，`Hidden` 事件负责复位（含 `MacroTriggerGate`），搜索框焦点经
  `surface.menu.focus` 回报给热键判定。实测：启动走真实 `OpenMenu` 路径打开浮层，点面板后 Esc 收起。
  **键盘要先点进页面**（S0 的同一限制）。
- **原生菜单已删除**：默认构建就是浮层（`ShellHostFactory` 总是创建 `MenuOverlayHost`）；原生
  菜单窗、类型与窗口类用例全部移除，`NativeSurfaceHost.Menu.cs` 从 621 行收成 138 行，只保留
  开关状态。实测删除后 `--menu-overlay` 照常打开菜单。

**S2 已完成**：预建宿主、`surface.menu.*` 桥、Lit 页面（搜索/分页/置顶/右键/拖拽/替换）、
原生窗口与测试全部删除。剩余验收（真机清单）：菜单键打开 <100ms、多屏定位、游戏前台热键、
DPI 125/150/200% 下的落点。

### S4 界面面板（已完成）

- 契约 `SurfacePanelSnapshot/Item` 与 `surface.panel.state`；App 的 `PanelSurface` 用
  `InterfaceMemberResolver` 只投影可显示的成员（停用/缺工作流不上面板）。
- 页面 `features/overlay/panel` 画标题与成员（横向/纵向、停用态），`#overlay/panel` 路由。
- 宿主已改为**每组一个** `PanelOverlayHost`（实现 `IPanelOverlay`）：尺寸由 `PanelGeometry` 按成员数/
  折叠/排列算，位置按目标客户区原点 + `InterfaceLayout` 偏移并夹在客户区内，`PlaceAbove` 把窗口排到
  目标窗口上方，拖动走系统移动循环并回报位置；帧经 `surface.panel.changed` 推送。
- **生产已切换**：`NativeSurfaceHost.Panels` 改用 `IPanelOverlay` 与 `PanelGeometry`（尺寸、客户区
  偏移、夹取、`PlaceAbove` z 序、拖动回报 `StoreLayout`）；面板的原生窗口实现、`NativeSurfaceHost.Panels.cs`
  的原生绘制与窗口类用例一并删除，文件现在只留宿主接线（190 行）。真机验收未做。
- 成员点击：`surface.panel.run` 按名字查找并只在工作流启用时运行；页面只对可显示成员发命令。
- 折叠与排列：`surface.panel.view` 把状态记在 App 的 `PanelSurface`（按组键），页面标题栏两个按钮
  切换；`Snapshot` 优先读记忆值。
- **生产已切换**（见上）：原生窗口与窗口类测试已删除。

### S3 轮盘

**已完成（第一步）**：`WheelGeometry` 早已是纯函数并有 `WheelGestureTests` 覆盖；新增
`surface.wheel.state`（`SurfaceWheelSnapshot/Slot`）与 App 的 `WheelSurface` 投影，页面
`features/overlay/wheel` 用生成的 SVG 画扇区（Lit 模板里的嵌套 SVG 会落进 HTML 命名空间，
必须整段 `unsafeSVG`）。`WheelSurfaceTests` 覆盖“有工作流的格子出现在正确环/位置”与空轮盘。
浮层宿主 `WheelOverlayHost` 已建（`BridgeSurface.Wheel`，预分配透明框），`--wheel-overlay`（Debug）
实测能用真实项目数据画出扇区。布局帧 `surface.wheel.changed` 走完整快照；瞄准帧改走轻量
`surface.wheel.aim`（按 Latest 合并），页面只更新动态层，`IWheelOverlay.SetAim` 负责推送。
**手势已切换**：`NativeSurfaceHost.Wheel` 改为驱动 `WheelOverlayHost`（定位到指针、瞄准帧、滚动换
场景、超时、关闭），命中测试改用 `WheelGeometry` + 已解析布局；原生轮盘窗与画布实现、窗口类
测试已删除，`WheelGesture` 的用例保留在 `WheelGestureTests`。
**预热已接**：壳启动时两个浮层都在屏幕外 `Show` 一次，把窗口与 WebView 控制器建好；页面在第一次
真正显示时加载（见 §回归修复 2026-11-27），之后的每次呼出只剩 `Show()`（S0 实测 9 ms）。真机手势验收仍未做。

**剩余验收**（真机）：重复键、按住不动、快速划过、切换程序场景、与旧版命中一致（几何用例已对账）；
**置顶带内顺序**：先让一个置顶程序（或固定置顶的壳窗口）在前，再呼出轮盘，轮盘必须压在它上面——
Windows 会把隐藏后重新显示的置顶窗口放回原位，所以每次 Reveal 都显式调 `SetWindowPos(HWND_TOPMOST)`
（见 §回归修复）。

### 回归修复（2026-11-27）：三块浮层不显示、界面面板不同层

用户真机反馈：轮盘菜单、悬浮菜单与窗口悬浮按钮都不显示，悬浮按钮也没有和目标窗口处在同一层。
四处根因，前两条都是导航时序：

- **导航必须在窗口上屏之后**：WebView2 的控制器在窗口没有显示时拒绝 `put_Source`（`E_ABORT`）。
  菜单与界面面板都在 `Show()` 之前就调导航，于是页面从来没有加载过，浮层只是一块空白窗口；
  轮盘更彻底——它在 `Reveal`（等页面回报“这一帧画好了”）里才导航，而页面要导航才存在，两边互等
  到 20×80 ms 的预算用完就超时收起。现在三块浮层都经 `WebOverlayWindow.ShowOnScreen()`：先定位、再
  `Show()`、最后导航；一次被拒的导航按 150 ms 重试、至多三次（`ScheduleRetry`），不在没有显示的
  窗口上无限重试。轮盘的 `Open()` 发现页面从未加载就先显示再推首帧（首开没有上一帧可闪），
  之后的每次打开仍是“隐藏→新帧就绪→显示”。
- **`CreateRectRgn`/`DeleteObject` 声明在 user32**：`ClipToBody()` 每次都抛
  `EntryPointNotFoundException`，而 `NativeSurfaceHost.ShowPanel` 的 `catch` 把它吞了，于是
  `PlaceAbove()` 与首帧推送都没执行——面板停在 Avalonia 默认的“普通层最上面”，既不在目标窗口
  旁边，也不与它同层。两个入口改到 `gdi32.dll`（`WindowHole` 一直是这么写的），`catch` 里补了
  `AppDiagnostics.Record("panel.show", …)`：同一类静默失败以后能在 `runtime.log` 里看到。
- **面板的层与生命周期**：`PlaceAbove()` 按目标所在的层（置顶/普通）选插入点，目标没有前驱时用
  `HWND_TOPMOST`/`HWND_NOTOPMOST`——原来的 `SetWindowPos(…, 0, …)` 等于把面板送到所有窗口下面。
  目标改由规则解析而不是只认前台窗口（`HasTarget` + `IWindowDevice.Filter`）：别的程序到前台时
  按钮组仍留在绑定窗口里，由盖住目标的窗口一起盖住，也就是手册写的“同层”。刷新按事件合并
  （`PostPanelsRefresh`）；系统开关或菜单挂起时只隐藏、保留窗口与页面，规则从项目里消失时才
  `Close()`——原来每切一次系统开关都会新建一扇窗口，旧的隐藏窗口留在那里。菜单收起时会补一次
  刷新（`RefreshPanelsSoon`），按钮组不必等下一次窗口事件才回来。

- **浮层的 WebView2 环境必须与壳共用**：这是“从 VS Code 调试启动后浮层全空白”的根因，也是本轮
  最容易被漏掉的一条。壳在 `EnvironmentRequested` 里把浏览器的用户目录固定到
  `%LOCALAPPDATA%\WhaleGenie\webview`（并设置语言与 DEBUG 的 CDP 参数），浮层窗口原来什么都不设，
  于是按**宿主程序**推断缺省目录：用 `WhaleGenie.exe` 启动时能建，用 `dotnet WhaleGenie.dll`
  （VS Code 的 `launch.json` 就是这么起的）或调试器启动时目录不可建，控件退回旧的 WebView1 引擎，
  而 Windows 11 上该引擎的 `put_Source` 恒定返回 `E_ABORT`——重试多少次都不会好。现在这份设置收成
  `Web/WebViewEnvironment.Configure`，壳与每个浮层都调它：四项 WebView 共用一个环境，宿主是谁都
  不再影响结果。验证：同一个 `bin/x64/Debug` 产物，`WhaleGenie.exe` 与 `dotnet WhaleGenie.dll` 两种
  启动方式下界面面板都在导航后约 60 ms 回报 `overlay.completed success`。

真机（Windows 11 / 2560×1440 / 187.5% / 单屏）已核对：`--wheel-overlay` 画出完整盘面并记录
`wheel.reveal ready`；`--menu-overlay` 画出 4×3 格；界面面板出现在目标 `Notepad4` 的客户区内，
且 `GetWindow(panel, GW_HWNDNEXT)` 就是目标句柄（面板直接压在目标上方）。多屏与 125/150/200%
下的落点仍按 §5 的清单复核。

### 回归修复（2026-11-27 续）：焦点切换后按钮组消失、拖动越界与规则拼写

用户真机反馈：悬浮按钮在焦点窗口切换后消失，拖动一下目标窗口才回来；整组能拖到目标窗口外。
同一条窗口规则经新的共享窗口规则组件保存后还会换一个组，面板位置回到默认值。

- **前景事件在钩子线程上被第一个订阅者打断**：`WindowsWindowEvents.ForegroundChanged` 在它自己的
  窗口事件线程上同步调用订阅者。`MenuOverlayHost` 排在第一位，却直接读 Avalonia 窗口的
  `IsVisible` 并调 `Hide()`——这两件事属于界面线程，在钩子线程上抛出的异常被
  `WindowsWindowEvents.OnWindowEvent` 的 `catch` 吞掉，后面的
  `NativeSurfaceHost.OnForegroundChanged` 再也轮不到。表现为：切焦点后平台没有刷新面板的 z 序，
  面板留在目标窗口下面；菜单也不会自己收起；拖动目标窗口产生 `BoundsChanged` 才补上一次刷新，
  所以看起来像“拖一下才出现”。现在菜单的前景检查先 `Dispatcher.UIThread.Post` 到界面线程；
  面板的前景刷新也不再与 bounds 刷新共用一次合并，任何一次前景变化都不会被一条“只对目标窗口移动
  才刷新”的 bounds 事件抵掉。
- **面板移动只报一次、落点夹回客户区**：`PanelOverlayHost` 增加拖动状态，系统移动循环结束后才按
  `PanelGeometry.ClampOffset` 夹回目标客户区并保存一次偏移；拖动过程中 `RefreshPanels` 直接跳过，
  不再和移动循环抢位置。旧实现把每个中间位置都当一次移动，且偏移可以留在客户区外，下一次刷新才
  弹回——这正是“能拖出目标窗口”的来源。
- **规则比较方式的拼写归一**：窗口测试与悬浮按钮组的分组键、设置页的规则 DTO/读入、编辑器的两处
  `how` 字段都改为 `WindowHow.Values[WindowHow.IndexOf(...)]` 的规范值。旧的触发字段写
  `TitleContains`、新的共享窗口规则组件写 `titleContains`；分组键按原字符串取，于是同一规则被当成
  两个组，旧组的位置与热键留在旧键上。归一后旧键与新键是同一组，布局、热键和菜单/轮盘规则都能
  继续用；设置页碰到旧拼写也能打开并保存回规范值。
- **面板目标不再每次焦点切换都重新挑**：组一旦认到一扇窗口就留在这扇窗口里，直到它关闭或最小化；
  规则改了或折叠/排列切换时立即刷新，不再等下一次窗口事件。

真机复核：切到目标窗口、切走再切回，按钮组始终在目标客户区内且直接压在目标上；`Alt+Tab` 切走后
菜单自行收起；把按钮组拖到客户区外松开，落点回到客户区内；用旧触发字段保存的规则在新组件里打开、
保存后组键不变，面板位置不跳。

第二轮机反馈补了三处：

- **横排折叠后不能展开**：页面 `.panel.horizontal` 用 `width: max-content`，折叠时仍宽于
  `PanelGeometry` 的 86，标题栏两个按钮被窗口右边缘挡在外面，点击没有 bridge 消息。折叠统一加
  `.panel.collapsed { width: 86px; }`，按钮留在窗口内可点。
- **方角与右下角裁切**：`PanelGeometry` 把卡片 1px 边框与成员区 2px 内边距（合计 6）算进窗口；此前
  窗口比页面卡片小 4px，圆角卡片的右边和下边被矩形窗口裁掉，看起来像方角。`ClipToBody` 改用
  `CreateRoundRectRgn`，按面板 6、菜单 7 的卡片半径裁窗口，折叠、展开、横排都有圆角。
- **重复布局丢显示/隐藏键**：布局合并只保留最后一条的键，而最后一条可能没有；`LayoutFor` 与
  `StoreLayout` 改为保留最近一条非空启停键，`GlobalHotkeyPlan` 每组只读有效布局的键，不再从所有
  重复行各取一个。旧文件里同一组一条带键、一条不带的，快捷键继续有效。
- **快捷键看起来无效**：两个同标题、同进程、同窗口类的文档都符合同一规则时，按钮组固定持有第一次命中的
  那一个；人在另一个文档上按显示/隐藏键，实际切的是后面那扇窗的按钮组，前台看不到变化。目标解析改为
  前台窗口自身符合规则时由它接管，只有前台不符合规则时才保持已持有的窗口。

### 回归修复（2026-11-24）

**置顶带内顺序**：浮层窗口在启动时建好并隐藏，呼出只做 `Show()`。Windows 对隐藏后再显示的置顶
窗口保留它在置顶带里的原位置，于是期间升到置顶的窗口（游戏、固定置顶的壳、界面面板）继续压在
轮盘上面，而不抢焦点的窗口点一下也不会被抬起来——表现为“轮盘总在最底层”。`WebOverlayWindow`
新增 `EnsureTopmost()`（`SetWindowPos(HWND_TOPMOST)`，不改位置/尺寸、不激活），轮盘在 Reveal 的
Show 前后各调一次，菜单在 Show 后调一次（允许临时降为普通层时不调）。真机 A/B：让置顶记事本在
Reveal 之前升起，未修时 Z 序为 记事本→轮盘，修复后为 轮盘→记事本。

用户真机反馈后核对原生实现，修了三处形状与两处浏览器痕迹：

- **菜单**：窗口回到原生 `350×667`（4×80 格、40 标题、34 搜索区、44 分隔、28 底栏）；标题栏
  鲸鱼/程序名/设置/搜索/钉住/关闭，空格子画 `SquarePlus`、工作流格画 44px Lucide 或图片；搜索框
  默认不可见、不可聚焦，点放大镜才通过 `surface.menu.focus` 激活窗口得到键盘，Esc 关闭并把前台
  还给原程序。页面不再默认 `Activate/FocusPage`。
- **图标**：新增 `icon.path` 桥（`IconBridge`，`LucideIconExtensions.GetGeometryData`），页面
  `wg-icon` 按名字取路径并缓存；`F1 ` 分段前缀在页面拼回一条 SVG 路径。菜单、面板、轮盘的图标
  同源，不再有"首字"占位。
- **面板**：页面改成与 `PanelGeometry` 同一组数（86 宽、标题 20、成员 80×24、间距 2、最多 6 行），
  标题与两个 16×16 图标按钮不再被裁；折叠窗口用 `SetWindowRgn` 裁到 20 高条带。
- **轮盘**：快照改为"C# 给圈 + 位置 + tone + 中心文案 + 指针偏移"，页面画完整扇区网格（内 8、
  外 8/宽 16、第三圈按容量），空格也可见；瞄准格高亮、中心显示关闭/悬停名/场景、引导线按指针
  实线/虚线。窗口是 `2×直径` 的透明方形、点击穿透，命中测试改用实际 `WheelOptions.Diameter` 与
  有效圈数（以前固定 420）。
- **透明**：不再用 WebView2 内部互操作（`GeneratedComInterface` 反射调用会 `E_INVALIDARG`）；
  改为适配器创建后再写一次 `NativeWebView.Background = Transparent`，白方块消失（轮盘实测）。
- **右键**：`main.ts` 全局阻止 `contextmenu` 默认，悬浮菜单格子的自定义右键菜单不受影响；实测不再
  出现 Edge 的"返回/刷新/另存为/打印/检查"。

**菜单交互（Quicker 式）**：呼出与点击不激活窗口；未置顶时全局鼠标钩子把菜单外的点击当作"离开"并收起
（同进程窗口上点击也算，不依赖前台切换），置顶时只由 Esc、右上角关闭或再次按呼出键收起；搜索仍只在
点放大镜后临时取得键盘。空格子左键或右键添加工作流，右键第二项"添加并设置图标"在选完工作流后直接打开页面内
图标选择器（Lucide 或图片）；左侧底栏按钮为当前前台程序建立进程名相等的场景规则，右侧为禁止在此程序
呼出；上半区/下半区的加号各自加分页，滚轮悬在哪个半区就翻哪组页。

**原生选择器迁移（2026-11-24）**：菜单图标与工作流选择窗删除，工作流选择改为空格右键的二级列表
（`surface.menu.macros` + `surface.menu.cell.assign`），图标选择器由页面内 `wg-icon-picker` 承担
（`icon.names` + 懒取 `icon.path` + 图片对话框），菜单格与设置轮盘共用；图标写回走
`surface.menu.cell.icon`，图片对话框经 `surface.menu.image` 在挂起自动关闭的状态下打开。
置顶状态由宿主持有并在打开/切换时推 surface.menu.pinned，设置里可选择是否跨打开记忆；外边点击
由宿主自己的 Hook.MouseDown（派发到 UI 线程）加按钮轮询兜底，置顶时不响应。右键层移出
.panel 的 overflow:hidden 并按窗口四边夹取，二级工作流列表位置同源。

**轮盘补缺（2026-11-24）**：`WheelOverlayHost` 现在使用覆盖当前屏幕的全屏透明框，按原生规则只夹取
可见圆圆心（轮盘画布外的透明区可出屏，引导线不再被方形裁断），
勾选“指针移到中心”时先把指针移到实际圆心再显示（不再只限夹取情形）；窗口保持隐藏加载新帧，
页面经 `surface.wheel.ready` 回报后再显示，未回报则重发 opening，约 1.6 秒仍无回报就放弃该次打开，
关闭时推 `surface.wheel.closed` 清空页面，避免旧位置闪一帧；
瞄准帧只推 `surface.wheel.aim`，指示线独立于扇区始终跟指针；命中测试改用窗口回报的实际圆心。字号、Gloss、HoverBorder、ShowGuide、
HideLabelWithIcon、FollowTheme 进入快照由页面实际绘制；每次打开推 `surface.wheel.opened`，
页面按 PopAnimation 做一次缩放淡入，时长由 `settings.wheel.update/popAnimationMs` 的滑块传入。
设置页增加“轮盘”导航，外观开关、预览和动作管理沿用同一几何；格子右键不再出现针对当前程序的规则/屏蔽项，这两项只留在底栏。

**轮盘窗口收紧（2026-11-29）**：全屏透明框改为“可见圆 + 一圈直径引导线 + 8 DIP 边距”的预分配方框
（默认 1276 DIP，窗口按圆心定位），且边长不超过工作区短边；窗口比屏幕高时系统会把它裁成
非方形，而页面仍按请求边长的一半定圆心，结果只有下方引导线被页面底边截掉，大轮盘更容易触发。
收小请求后请求尺寸与实际客户区一致。页面把引导线终点与窗口内缩矩形的内切圆求交，再用
`stroke-linecap: round` 收尾，窗口边界不再把线切成方头。指针超出内切圆时停在安全圆边界，不再画到窗口
外被裁。瞄准帧本来就是
`WheelAim` 合并后按渲染优先级取一次，不新增逐个 PointerMoved 回调。

已自动验证：`WheelSurfaceTests` 9 条（圆环与格子、外观开关、空外圈、宽外圈、第三圈、tone、
Opening、中心文案、aim 偏移）、`WheelPlacementTests` 3 条（边缘夹取、指针不动、关闭夹取；与
`WheelSurfaceTests` 同在 `WheelSurfaceTests.cs`）、
`MenuSurfaceTests` 格子描述、`npm run check`。已手工看：菜单尺寸与图标、搜索默认隐藏/点开可
输入/Esc 收起、右键无浏览器菜单、轮盘完整网格与透明窗口。真机剩余：面板折叠/滚动、轮盘手势与
引导线、多屏与 DPI。

### S5 收尾（清理债务一并结清）

- P8 **已完成**：`Themes/Controls.axaml` 由 1133 行拆成 258 + 209 + 249 三份（合计 716，
  Styles.Resources 留原位，后两份经 `StyleInclude` 按原顺序接上）；
- P9：mock 现为 26 个文件 4,837 行，其中编辑器 mock 16 个文件 3,364 行（纯数据已外置到 data/）；目标改为“先外置纯数据，
  再评估 <3,500”；
- P5：`AppSettings` 实例注入（见 §6）已完成，浮层处理器直接接收实例；
- P3/P4：保存/打开已移出界面线程（UI 线程准备计划 → 后台写/读包 → UI 线程收尾）；浮层本身没有
  长 IO，busy 事件暂不需要。

## 4. 风险与对策

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| 透明 WebView2 在部分驱动/远程桌面上失效 | 浮层白底 | S0 门禁；失败则菜单/轮盘不迁 |
| 独占全屏游戏盖不住置顶窗口 | 游戏场景不可用 | S0 实测；必要时对全屏程序回退原生 |
| 浮层首帧慢（实测 607ms） | 热键按下才建就不可用 | 预建隐藏宿主 + 预热页面；热键只 Show（19–25ms） |
| 焦点竞争（菜单搜索 vs 游戏按键） | 按键丢失 | 菜单显式请求焦点；关闭即还原前台；快捷键由页面回传（S0 已验证） |
| 多通道推送交错 | 快照串面 | 按面队列 + 每面 revision；`BridgeSurfaceTests` 覆盖 |
| 拖拽与右键在 WebView 内不跟手 | 操作困难 | 用页面指针事件 + 拖动时低延迟推送；必要时 JS 内本地预览 |

## 5. 验收

- 契约：`ContractGenerationTests`、`BridgeSurfaceTests`、新 `surface.*` 对账用例；
- 行为：每个浮层的真机清单（打开延迟、搜索、拖拽、右键、置顶、多屏、DPI、游戏前台）；
- 结构：界面工程不再存在三块原生浮层窗口；`LayeringTests` 通过；
- 清理：主题五份为 `Tokens.axaml` 293、`FluentKeys.axaml` 627、`Controls.axaml` 258、
  `Controls.Badges.axaml` 209、`Controls.Navigation.axaml` 249（Controls 三份合计 716）；
  `LocalSettings` 静态调用点已归零；mock 现为 26 个文件 4,837 行，其中编辑器 mock 16 个文件
  3,364 行（纯数据在 data/），目标按 roadmap 重定；
- 全量：`dotnet test`、`npm run check`、`npm run e2e`、`git diff --check` 全绿。

## 6. 与清理债务的关系

| 债务 | 现状 | 归属阶段 |
| --- | --- | --- |
| P5 设置注入 | 已完成：`AppSettings` 实例注入，静态门面只剩测试使用 | 完成 |
| P8 主题 | 已完成：`Controls.axaml` 由 1133 行拆成 258 + 209 + 249 三份（合计 716） | 完成 |
| P9 mock | 26 个文件 4,837 行，其中编辑器 mock 16 个文件 3,364 行；纯数据在 data/，目标重定为“再评估 <3,500” | 后续 |
| P3/P4 IO | 已完成保存与打开：MCP 保存、窗口保存/另存为、页面打开/重载都在后台读写包 | 完成 |

## 7. 拾取器（分批迁移中）

桌面拾取器的界面按批次迁入网页覆盖层，抓屏、取色、UIA、窗口命中与鼠标钩子仍留在原生侧。第 2 批
窗口拾取已改回原生 `WindowPickWindow` 透明框 + 共享 `picker-bubble` 网页气泡；偏差点选与颜色行由
`LookPickBridge` + 工作台内 `wg-look-pick` 实现，运行结果查看由同一画布内核的 `wg-look-view` 承担
（真机待验收）；第 4 批按“简单桌面动作保留原生、
窗口拾取原生框 + 网页气泡”的方案处理 Point/Element、Region/Color、ScreenFrame/ElementFlash/BrowserPicker。批次、
约束与验收边界见 [native-surfaces.md](native-surfaces.md#拾取器迁移进行中)。