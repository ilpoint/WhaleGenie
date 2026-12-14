# ADR 0005：宏正文只写图，不再写 steps

- 状态：已采纳（2026-12-10）
- 日期：2026-12-10
- 相关：[ADR 0004](0004-frontend-graph-editor.md)、[AGENTS.md](../../AGENTS.md) 规则 7、[roadmap](../roadmap.md)

## 背景

ADR 0004 决策 6 把宏 JSON 的 `steps` 换成 `graph`，但实现里 `MacroItem.ToJson` 按「有没有图正文」二选一：
有图写 `graph`，没有图写 `steps`。于是文件里仍会出现两种正文形状——录制、导入与 MCP 草稿至今产出步骤树宏。
图页打开这类宏再保存会丢掉它的步骤（当前用拒绝挡住），而 AGENTS.md 规则 7 不允许双读或迁移分支：被取代的
形状应当同版删除，不兼容的形状变化要升级包格式并拒绝旧包。

## 决策

1. **宏正文只写 `graph`。** `MacroItem` 序列化不再写 `steps`；仍是步骤树的内存宏在写盘前转成图。这不是读旧
   文件的迁移分支：读侧只认 `graph`，转换发生在写盘前的内存模型上。
2. **读侧只接受新版本。** 包格式版本升到 37；版本不是 37 的包整体拒绝，不半读、不提供迁移分支。
3. **产出宏的三条路径都要产出图**：录制、MCP 草稿、导入。转换在写盘前完成，读侧因此不需要任何分支。
4. **图→步骤的投影保留。** `MacroGraphSteps.ToSteps` 仍是运行引擎与 MCP 读取用的投影，它不是文件格式。

## 落地（2026-12-10）

- `StepsToGraph.FromSteps` 负责转换：每步一个节点（步骤标识作节点标识），顺序串成执行边，子列表进 `lists`。
- `MacroItem.ToJson` / `ToSubMacroJson` 只写 `graph`；读侧 `MacroItem.FromJson` 仍认内存里的 `steps`（录制、
  导入交来的树），写盘前转成图。
- 文件读侧只认 `graph`：版本不是 37 的包整体拒绝。
- 图页打开或保存只有步骤树的宏时把它转成图，不再拒绝。
- 写盘与读盘不再按图校验转出来的图：缺字段由编辑器显示，运行前由 `MacroGraphExecutor` 拒绝。
- MCP 草稿工具已迁到图：`put_macro` 收 `graph`，补丁按节点标识改图，草稿快照按 `ToJson` 复制；只带 `steps`
  的宏体被拒绝。

## 后果

正面：文件只有一种正文形状；图页不再需要拒绝步骤树宏；`MacroItem` 少一个分支。

负面：需要一条「步骤树 → 图」的构造路径——节点按执行顺序串成执行边，子列表进 `lists`，步骤标识作节点
标识；本版写出的 36 版包在升级后打不开，项目仍在开发期、没有真实用户，这是规则 7 的预期代价；MCP 的草稿
工具在迁到图模型之前只能靠写盘前转换，它写回图后读到的仍是派生步骤。

## 需同步的规则与文档

- `docs/roadmap.md`：剩余工作里的「文件形状」一项。
- `docs/manual/02-settings-and-package.md`：包布局与版本号。
- `docs/dev/graph-editor.md`、`docs/dev/testing-graph.md`：步骤树宏的拒绝用例随实现调整。
- `MacroGraphPackageTests`、`PackageKindTests` 与包形状对账：版本与正文形状。
- 录制、导入与 MCP 草稿三条产出路径及其用例。
