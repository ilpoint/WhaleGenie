# ADR 0008：新建节点按目录默认值预填

- 状态：已采纳（2026-12-12）
- 日期：2026-12-12
- 相关：[ADR 0004](0004-frontend-graph-editor.md)、[AGENTS.md](../../AGENTS.md) 规则 3

## 背景

迁移前的编辑器新建步骤时把目录默认值写进步骤（`HeadlessEditorSession.NewStep`），等待类动作还带上
动作建议的步骤超时。图页的新建节点参数是空的：浮窗里带默认值的必填项也要手填，等待类动作不填超时
就保存不了（真机验证时反复遇到）。

## 决策

1. **页面新建节点时按目录预填。** `graph-defaults.ts` 从生成的语义表读默认值：数字写数字、开关写布尔、
   选项写默认值（只在它确实属于选项时）；等待类动作把建议的步骤超时写进 `meta.timeoutMs`。
   调用方显式给的参数盖在默认值之上。
2. **文本默认值不在这里预填。** 宿主给部分文本默认值备了按界面语言写的版本（脚本动作的代码骨架），
   浮窗只在节点没写值时用它；页面写目录里的原始文字会把它换成另一种语言。文本默认值仍由浮窗显示与写回。
3. **只在新建时预填。** 粘贴、再制、录制与 MCP 写入的节点保持原样。

## 后果

正面：新节点一落地就是能保存的样子，浮窗不用逐个填默认值。

负面：节点文件里多了默认值，目录默认值改动后旧节点不会跟着变；生成器多带两项（`default`、
`stepTimeoutMs`），`action-semantics.generated.ts` 变大。

## 落地（2026-12-12）

- `webui/tools/generate-action-semantics.mjs` 与 `action-semantics.generated.ts`。
- `webui/src/features/graph/graph-defaults.ts`、`graph-workbench.ts` 的 `addNodeAt`。
- 用例：`graph-defaults.test.ts`、`graph-workbench.test.ts`、e2e「新节点带着动作的默认值」。
- 真机结果见 [testing-graph.md](../dev/testing-graph.md)。
