# 拾取器第 4 批：可行性与迁移计划

所属：[native-surfaces.md](native-surfaces.md)。第 1–3 批已完成；本文只回答第 4 批能不能迁、怎么迁，
不把计划当成实现。结论来自已经落地的网页问话、窗口拾取和偏差点选，以及各原生拾取器的代码。

## 已经验证的底座

| 能力 | 已有证据 | 对第 4 批的意义 |
| --- | --- | --- |
| 全屏 WebView 覆盖层 | `WindowPickOverlayHost` 用 `WebOverlayWindow` 全屏、置顶、按窗口区域裁切，共享钩子读 F1/Esc | 拾取器的覆盖层也能由网页承载 |
| 冻结画面过桥 | `LookPickBridge` 用 `PngWriter` 输出完整分辨率 PNG，页面画到画布、放大镜直接读画布像素 | 区域/颜色/点位/元素都可以在同一张冻结画面上画和读数 |
| 页面键盘与指针 | `PromptOverlayHost`、`LookPickOverlayHost` 会激活窗口，页面拿到指针与键盘 | 取点、拖框、Esc/Enter 不再依赖原生窗口的输入 |
| 设备能力留在 C# | `IWindowDevice`、`IUiDevice`、`IScreenDevice`、`ScreenReady` 已负责截图、窗口命中与 UIA | 网页只画，不复制桌面读数逻辑 |
| 无原生兜底 | 第 1–3 批已删除原生问话、窗口拾取、偏差点选；缺 WebView2 时由 `WebViewMissingWindow` 提示安装 | 第 4 批也按同一规则，不新增原生 fallback |

## 逐项判断

| 拾取器 | 可行性 | 原因与做法 |
| --- | --- | --- |
| `PointPickerWindow` | 高 | 冻结截图 → 页面十字线/坐标；点下后回传屏幕坐标。UIA 只用于可选描边，C# 命中后推矩形 |
| `ElementPickerWindow` | 高 | 页面全屏覆盖层 + C# 的 UIA 命中；页面画描边与选中框，点击回传 selector。可按 16–30ms 节流指针查询 |
| `RegionPickerWindow` | 高 | 冻结截图 → 页面画选框/手柄/尺寸，拖拽由页面指针完成；截图落盘仍由 C# 做 |
| `ColorPickerWindow` | 高 | 与偏差点选同一条链路：完整截图、页面放大镜、画布取色、屏幕坐标回传；像素读数不再由 Avalonia 画 |
| `ScreenFrameWindow`、`ElementFlash` | 中高 | 非交互，只需要在全屏透明层上画矩形/闪烁；可复用 `WebOverlayWindow`，但独立价值低于四个拾取器 |
| `BrowserPicker` | 不适用 | 它没有原生窗口；拾取脚本在目标浏览器页面里运行，由设备层的浏览器驱动执行。改成 WebUI 只会多一层宿主，应该保留为设备操作 |

## 具体计划

### 4A 共享截图拾取宿主

先做 `overlay/pick` 的共享宿主，用一个 `PickBridge` 与页面组件承载三种模式：

1. **point**：十字线、读数、可选 UIA 描边；回传屏幕坐标。
2. **region**：冻结画面、框选/手柄/宽高、拖拽；回传矩形，截图保存仍由 C# 做。
3. **color**：冻结画面、放大镜、单击取像素；回传坐标与颜色。

C# 统一负责 `ScreenReady` 冻结截图、`PngWriter` 输出、屏幕坐标与 DPI 基准；页面只拿
`image + origin + scale + mode`，所有绘制与指针输入在网页。复用 `LookPickBridge` 的“请求 → 页面 →
confirm/cancel”形状，不新造第二套协议。

### 4B UIA 点位/元素

`PointPickerWindow` 和 `ElementPickerWindow` 共用 `overlay/uia-pick`：页面全屏透明覆盖层只画描边，
C# 在指针位置做 UIA 命中并推送快照；不冻结桌面时，覆盖层保持透明。点击/Enter 回传 selector 或坐标。
命中查询要节流、取消要清空，避免页面每移动一像素就打一次 UIA。

### 4C 非交互元素框

`ScreenFrameWindow` 与 `ElementFlash` 可以最后迁：页面只画矩形，C# 推目标框；它们不影响编辑结果，
放在 4A/4B 之后，作为统一视觉的收尾。若届时收益不足，可保留原生但要在 native-surfaces 中明确登记。

### 4D 不迁的 BrowserPicker

`BrowserPicker` 的交互发生在目标浏览器页面，不在鲸灵自己的窗口里；它应继续由
`IBrowserDevice.Pick/Highlight` 执行，并在 native-surfaces 的清单里标为“设备操作，不是原生窗口”。
这不是遗漏，而是迁移边界。

## 风险与验收

- **图片体量**：4K 全屏 PNG 可能到数 MB；先在偏差点选的真机上量时间，必要时只对区域截图、不把整张
  桌面塞进 JSON。
- **混合 DPI 与多屏**：当前窗口拾取/偏差点选按指针所在屏放置；第 4 批沿用并补多屏负坐标验收。
- **UIA 延迟**：指针移动时节流命中；页面只重绘描边，不重发整张图。
- **首帧**：拾取宿主随壳启动预热；页面首次路由加载要计入真机验收，不用原生窗口掩盖。
- **验收**：每个模式各加 Playwright mock 用例与 C# bridge 用例；真机清单覆盖 100/150% DPI、负坐标、
  目标窗口在框外、取消不改草稿、截图落盘和焦点返回。

**结论**：Point、Element、Region、Color 与两个非交互框都可以迁；BrowserPicker 不是原生窗口，保留。
按 4A → 4B → 4C 实施，每一步独立验收后再删除对应原生类。