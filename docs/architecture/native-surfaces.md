# 永久保留的原生面

所属：[界面与桥接](interface.md)。

设置、编辑器、工作流列表、运行面板、公共 Subflow 库、关于与第三方组件都已经搬到网页壳；编辑器和运行调试
在独立的网页**工作流工作台**窗口，主壳只保留工作流列表、公共 Subflow 库、按键替换与设置。下面这些面没有搬进网页，是因为
它们的工作必须先于网页存在，或者必须直接操作桌面；它们不是第二套界面，只做一次性的桌面动作或
系统对话。

## 契约

- 模型与状态仍在 C#：窗口只读取组合根交来的 ViewModel/服务，不保存第二份设置、工作流或运行状态。
- 用户可见文字一律走 `Strings`；颜色、字号、间距与窗口框架只取 `Themes/` 令牌。
- 普通窗口继承 `AppWindow`；需要把内容伸进标题栏的原生窗口调用 `WindowChrome.Attach`，无标题栏的
  覆盖层使用 `Window`，打开期间经 `AppWindows.StepAside` 收起鲸灵窗口。
- 网页需要打开它们时只经桥事件或命令，不由页面自己创建窗口；窗口完成一次动作后把结果作为命令
  返回值交回。
- 这些面不再长出编辑模型、设置页或第二套项目快照。新的页面能力优先放进网页。

## 清单

| 面 | 位置 | 为什么保留 |
| --- | --- | --- |
| 网页外壳 | `Web/WebShellWindow` | 主壳与工作台共用的 WebView2 宿主、窗口外框、尺寸/拖动/缩放与焦点探测；网页本身负责页面，`WorkbenchWindowHost` 管工作台关闭询问 |
| 网页浮层宿主 | `Web/WebOverlayWindow` | 透明置顶的网页路由（悬浮菜单/轮盘/窗口悬浮按钮/程序问话/picker-bubble）；点击穿透、窗口区域与焦点策略由路由决定，窗口本身只能原生做 |
| 程序问话 | `Web/PromptOverlayHost` + `overlay/prompt` | 无编辑页面时的文本/选择问话；固定 520×400 小窗、`prompt.request/respond` 桥，卡片由网页画，超高时卡内滚动 |
| 系统级钩子与呼出 | `Runtime/TriggerHost`、`Runtime/NativeSurfaceHost` | 全局钩子与指针轨迹必须在本进程最前面；浮层本身已由网页承载 |
| 取色覆盖层 | `Views/Pickers/ColorPickerWindow` | 冻结桌面、放大镜与像素读数只能在原生窗口里完成 |
| 区域/拖拽/截图/窗口尺寸 | `Views/Pickers/RegionPickerWindow` | 全屏框选、箭头拖拽、截图落盘和实时移动目标窗口需要桌面覆盖层 |
| 点位覆盖层 | `Views/Pickers/PointPickerWindow` | 十字线、UIA 描边与窗口坐标基准只能在桌面上取 |
| UIA 元素覆盖层 | `Views/Pickers/ElementPickerWindow` | 跨进程 UI Automation 命中测试与描边 |
| 窗口拾取 | `Views/Pickers/WindowPickWindow` + `Web/PickerBubbleHost` + `overlay/picker-bubble` | 原生透明框只留 3px 红边，中间挖空；共享网页气泡只画标题、程序名与 F1 提示；不再创建全屏 WebView |
| 冻结取景与颜色行 | 工作台页面内 `wg-look-pick`（`Web/WorkbenchLookPickPresenter`） | 在步骤刚看到的取景图上点偏移或颜色点；截图由 C# 截好，放大镜、框与行编辑在网页，`wg-look-entries` 与 `wg-value-editor` 共用动作草稿；不另开窗口 |
| 元素测试框 | `Views/Common/ScreenFrameWindow`、`Views/Run/ElementFlash` | UIA 元素测试需要跨进程框出控件；动作仍不执行 |
| 浏览器选择 | `Views/Pickers/BrowserPicker` → `IBrowserDevice.Pick/Highlight` | 不是原生窗口；拾取脚本在目标浏览器页面里执行，保留为设备操作 |
| 网页缺失提示 | `Web/WebViewMissingWindow` | WebView2 运行时缺失时给出安装指引，不能依赖网页渲染 |

调试构建里的 `ThemeProbeWindow` 与 `OverlayProbeWindow` 只是视觉与首帧核对工具，不进入发行界面，
也不属于用户可见的原生面。

## 拾取器迁移（进行中）

拾取器的界面按批次换成网页覆盖层，采集能力仍留在原生侧：屏幕截图、像素读数、UIA 命中、窗口枚举与
鼠标钩子由 C# 提供，网页只画截图、放大镜、选框、命中框和行表，并把指针与按键回传。

| 批次 | 范围 | 状态 |
| --- | --- | --- |
| 2 | 窗口拾取：原生透明框 + 共享网页气泡 | 已实现；框、气泡与真机让位已过，F1/Esc 待手动验收 |
| 3 | 偏差点选与颜色行（原 `LookPickWindow` + `PickEntryWindow`）：取景缩放、偏差点选、行编辑 | 已实现工作台内模态，真机已过（已有行、点选、取消）；运行结果查看器 `wg-look-view` 复用同一画布，真机待验收 |
| 4 | Point/Element、Region/Color、ScreenFrame/ElementFlash/BrowserPicker | 不整体实施：简单桌面动作保留原生；WindowPick 已用原生框加共享网页气泡；偏差点选留在工作台内（见 [roadmap.md](../roadmap.md) 的产品非目标） |

运行调试的 `wg-look-view` 是纯网页只读查看器，没有原生面：它用 `run.lookImage` 取全分辨率 PNG，用
`run.lookSave` 走原生文件对话框保存，画布与标记模型和偏差点选共用。

第 4 批的缘故是它们各自依赖不同的桌面读数：UIA 跨进程命中、冻结截图与像素放大、浏览器页面元素。
研究结论已收敛为“简单桌面动作保留原生，复杂编辑留在网页”，取舍见 [roadmap.md](../roadmap.md)
的“产品非目标与暂不计划”；不再维护单独的拾取器第 4 批研究文档。WindowPick 已改为原生框 +
共享网页气泡，全屏网页覆盖层只保留在历史记录里。`--overlay-probe` 继续用于悬浮菜单/轮盘/
窗口悬浮按钮/问话浮层的真机测量。

## 已退役

编辑器、动作编辑、取值、全局/局部变量、设置主窗、高级设置窗、主题调色板、原生关于窗、悬浮菜单图标
与工作流选择窗、原生轮盘动作编辑窗、运行调试窗、导入/导出选择与全局变量冲突窗、窗口列表选择窗、
`TextPromptDialog` 与 `ConfirmDialog` 都已删除。问话由网页 `overlay/prompt` 承担；窗口拾取由
原生 `Views/Pickers/WindowPickWindow` 框和 `PickerBubbleHost` 的 `overlay/picker-bubble` 气泡承担，
原生 `WindowPickWindow`/`WindowPickHost` 重新成为当前实现；偏差点选与颜色行编辑由
工作台内的 `wg-look-pick` 承担，原生 `LookPickWindow`/`PickEntryWindow` 已删除。导入/导出与冲突问答
改由网页 `wg-transfer` 向导承担，窗口列表由 `window.list` 与 `wg-window-list` 提供，图标选择由页面内的
`wg-icon-picker` 承担。动作字段的桌面拾取器随后以覆盖层形式恢复，入口仍由网页桥命令打开；偏差点选、
颜色点行编辑与 UIA 元素测试框也保留在同一侧。
对应的窗口用例随窗口退役；图编辑由 `webui` 的图页用例覆盖，设置、轮盘规则与运行行为由
`SettingsViewModel`、`RunViewModel` 的 C# 用例和网页用例覆盖。
