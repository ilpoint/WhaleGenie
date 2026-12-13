# WhaleGenie 开发约定

WhaleGenie（鲸灵）是 Windows 上的通用工作流与自动化工具，游戏与办公场景具有同等优先级。
项目名、命名空间、项目文件、解决方案、可执行文件、窗口标题、安装包及英文用户文案统一使用
`WhaleGenie`；中文名称统一使用“鲸灵”。

文档分工：构建、修改与验收见 [docs/dev.md](docs/dev.md)；当前结构与设计取舍见
[docs/architecture.md](docs/architecture.md)；未完成工作见 [docs/roadmap.md](docs/roadmap.md)；
用户行为见 [docs/manual.md](docs/manual.md)；界面视觉契约与评审门槛见
[DESIGN.md](DESIGN.md)。同一项事实只在负责它的文档中展开，历史由 git 保存。

## 架构红线

- `WhaleGenie.Core` 不依赖 Avalonia、FluentAvalonia、MCP、界面模型或 `WhaleGenie.Platform.Windows`。
- `WhaleGenie.Core` 只依赖 BCL 与 `CsvHelper`，目标是 `net10.0`：画面数据形状（`CaptureWay`、
  `ScreenLayout`）与键词汇表（`KeyNames`）属于它，适配器与画面工程反过来引用它；
  `InternalsVisibleTo` 只留给引擎自己的用例。
- `core/` 是库的独立仓库（[ilpoint/WhaleGenie.Core](https://github.com/ilpoint/WhaleGenie.Core)）以
  `git subtree` 引入的一份，**不在这里改**：引擎、画面获取、Windows 适配器和它们的三套用例在那边
  提交，再用 `git subtree pull --prefix=core core main --squash` 取回来。
- `WhaleGenie.Domain` 不依赖 Avalonia、窗口、ViewModel 或 MCP；`WhaleGenie.Mcp` 不依赖 Avalonia、
  Views 或 Runtime，只提供读取与草稿辅助编辑工具，不提供机器控制或运行工作流工具；应用层工具由 MCP 宿主扫描发现。
- `WhaleGenie.App` 不依赖 Avalonia 或任何窗口类型：触发器、运行编排、系统开关（`SystemState`）、
  MCP 宿主与工具、两种启动形态共用的组合根都在这里，界面工程只在它上面补窗口与主 ViewModel。
- 系统开关只有一个写者：`SystemState` 在 `WhaleGenie.App`，页面、热键与窗口写同一个对象；触发宿主
  跟随它启停触发器，声音由宿主播，页面不保存副本也不自行发声。
- 网页壳是界面层的一部分：桥处理器（`src/WhaleGenie/Bridge/`）不引用 WebView 控件类型，传输细节由
  `src/WhaleGenie/Web/` 的适配器独占；页面用户可见文案只经桥取词表，两条由 `WebUiBoundaryTests`
  核对。网页源与构建在仓库根的 `webui/`，产物是一个内联的 `index.html`。页面是图编辑的事实来源：
  画布交互、编辑校验、草稿、撤销与工作流图序列化在 `webui/`；C# 负责图执行、文件 I/O、运行时防御校验
  与 MCP 宿主；桥只传文件、运行与 MCP 确认所需的快照和命令。
- 网页源必须是严格 UTF-8；页面不写用户可见的中英文字面量，桥错误消息也走 `Strings` 双语表。
- 除 `App.axaml.cs`、`Program.cs` 与 `SharedDevices.cs` 承担的组合、入口分派和生命周期职责外，
  界面与应用两层不直接引用第三方设备库或 `WhaleGenie.Platform.Windows`；设备能力通过 Core 契约取得。
- `WhaleGenie.GraphicsCapture` 只取得屏幕像素：读哪里、用哪种抓法由 Core 的设备契约说明，它实现
  这些契约而不定义它们；不识别工作流、动作或界面概念，Core 也不引用它。
- 编辑态与运行态分离；MCP 只读前端快照并写入草稿，应用草稿须经用户在界面确认，权限与审计留在应用层。
- `WhaleGenie.ActionForm`（由原 `WhaleGenie.Editing` 工程迁移）仍是节点动作表单与旧编辑模型的过渡层：
  图编辑在 `webui/`，但节点表单仍依赖 C# 的 `HeadlessEditorSession`；迁移完成前不得删该工程。
  退出条件与迁移顺序见 [dev/editing-retirement.md](docs/dev/editing-retirement.md)。
- 具体依赖方向、组合根和例外由架构文档说明，`LayeringTests` 负责检查。

## 视觉契约

- 界面改动先读 [DESIGN.md](DESIGN.md)，再检索现有令牌与样式。原生残留只按第 5 节，网页壳按第 6 节：
  网页壳以 Fluent UI 默认令牌为底，原生只用于必须先于网页存在或直接操作桌面的面，项目覆盖见该节。
- 颜色、字号、间距、圆角、状态与窗口框架：原生窗口只从契约声明的角色和 `Themes/` 令牌取值，
  网页壳只从 Fluent 的 CSS 自定义属性取值；不在窗口或页面中新建颜色体系、第二套主题或未登记的
  样式类。
- 仓库存放的 `.mcp.json` 提供 `avalonia-docs` 文档服务。它用于查 Avalonia/FluentAvalonia 的
  API、控件与属性，不覆盖 `DESIGN.md` 或项目令牌。
- 视觉规则、令牌、控件样式、视图与对应测试同轮修改；只改 XAML 或只改文档都算未完成。改完按
  `DESIGN.md` 第 7 节做无头与真机检查。

## 必须遵守的开发规则

1. **先检索再新增。** 写新函数、动作、字段或规则前，先搜索现有契约与实现，优先复用，避免同义概念。
2. **完成前必须验证。** 修改代码后，构建、全部测试和格式检查均须通过，警告按错误处理；只修改文档时，
   运行 `git diff --check`、Markdown 相对链接检查及受影响的文档对账测试。命令见开发文档。
3. **动作语义目录是唯一事实来源。** 字段读法、形状、单位、空值、范围、必填、副作用、等待、返回值和
   记录字段由 `ActionSemantics.json` 声明；引擎与设计期检查不得按动作名或调用点另行推断。
4. **每个动作必须有引擎用例。** 新增动作至少有一条用例执行到它；目录、引擎、检查、文案、页面、
   返回值、失败键、测试和手册在同一轮对齐，新增目录事实须有可失败的对账用例。
5. **用户可见文字统一进入文案表。** 英文与中文分别写入 `Strings`，动作中文写入 `ActionStrings`，
   不在代码、XAML 或网页中写死；桥错误消息同样走文案表；新增键补齐各语言并通过
   `LocalizationTests` 与网页键对账。
6. **字段名属于文件格式。** 一个概念使用一个名字，同一字段不得表示不同含义；记录字段统一使用
   `FieldNames`。同名字段的保留例外登记在开发文档，由 `FieldNameTests` 核对。
7. **当前阶段不保留旧工作流格式兼容。** 不增加字段别名、双读或迁移分支；被取代的参数、返回值、开关、
   文案、测试和文档同版删除。不兼容的文件形状变化须升级包格式并拒绝旧包，退役动作报
   `Run.Unsupported`。
8. **有状态依赖由组合根组装。** `AppServices` 负责对象图，`SharedDevices` 负责共享设备，
   `App.axaml.cs` 负责生命周期；窗口和 ViewModel 通过构造函数取得依赖。新增 MCP 工具只写方法与
   审计声明：宿主扫描两个程序集发现它，对账用例核对 `tools.list` 与声明。
9. **失败键与日志键分离。** `Run.*` 供工作流分支处理并同步 `RunKeys` 与手册，用户失败键使用 `User.*`，
   日志使用 `Log.*`。步骤结果只属于本次尝试，未写入即为空，不得沿用重试、循环或 Subflow 的旧值。
10. **自动化可行的行为必须进入测试。** 无头测试验证引擎请求、界面逻辑和可读取的样式状态；真实输入、
    抓屏取色、UIA、录制和窗口布局按开发文档的手动清单验收。
11. **窗口与主题复用统一实现。** 普通窗口使用既定打开方式与 `AppWindow`；拾取器打开期间通过
    `AppWindows.StepAside` 收起鲸灵窗口。主题资源集中在 `Themes/`，不得在窗口中另建颜色体系。
12. **生命周期与外部调用不得留下残留。** 隐藏窗口与真正退出分开，退出统一处理未保存内容、MCP、
    触发器和共享设备；确保异常路径释放虚拟键鼠与手柄。浏览器、设备和 MCP 停止不得阻塞界面线程。
13. **依赖必须适合发布。** 新增依赖须支持 Windows x64，用途明确、可持续维护且许可证兼容，并同步
    开发文档与 `THIRD-PARTY-NOTICES.md`。
14. **注释解释原因，提交保持单一目的。** 不复述代码、不记录可由 git 查得的历史；提交信息使用中文，
    说明修改内容与原因，机械整理和行为变更分开提交。
15. **代码规模看行数，文档规模看字节。** 新克隆执行 `git config --local core.hooksPath .githooks`
    启用提示。代码文件（`.cs`、`.axaml`、`.ps1`）按行数分档：

    | 行数 | 措施 |
    | --- | --- |
    | 超过 700 行 | 强制拆分，登记为技术债，尽快处理 |
    | 500–700 行 | 建议拆分，先评估内聚性，可推迟到下一个迭代 |
    | 300–500 行 | 检查内聚性，确认是否单一职责 |
    | 少于 300 行 | 健康 |

    文档仍按 20,000 字节的检查线。文案查表（`Strings`、`ActionStrings` 这类键与文案一一对应的表）
    豁免 700 行强制拆分，记 `exempt: 理由` 后保留；表被切碎会让装载入口分散。超过对应检查线时先判断
    文件是否混合多个可独立变化的关注点：混合则按业务关注点拆分，降低单次任务的读取集；单一职责、
    高度内聚且很少同时修改的，记录理由后保留，但超过 700 行的代码仍须登记为技术债并尽快拆分。结论
    记入 `.githooks/large-file-inventory.tsv`，保留写 `keep: 理由`，确认混合但暂不拆写 `split: 理由`。
    不得为凑数字机械切割；拆分仍按业务关注点，也不按 helpers、utils 等技术层拆。

值与记录、流程与并发、窗口规则、步骤标识、恢复与持久化等跨子系统契约见架构文档；动作修改流程、
界面测试注意事项和完整验收命令见开发文档，不在本文件复制细节。

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for `ilpoint/WhaleGenie`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md` plus `docs/adr/`. See `docs/agents/domain.md`.
