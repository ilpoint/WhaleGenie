# ADR 0009：参数何时适用以动作目录为准

- 状态：已采纳（2026-12-12）
- 日期：2026-12-12
- 相关：[ADR 0004](0004-frontend-graph-editor.md)、[AGENTS.md](../../AGENTS.md) 规则 3、
  [WhaleGenie.Core](https://github.com/ilpoint/WhaleGenie.Core) 的 `ActionSemantics.json`

## 背景

旧浮窗按展示文件 `ActionDisplay.json` 决定一个参数是否适用，不适用就不画也不存；页面与宿主的图校验只读
动作目录里的「必填」。有 47 个参数在目录里是必填、却只在展示文件里声明了适用条件，于是浮窗保存后节点被
报缺参数，而浮窗里没有那个字段可填。引擎的运行前检查（`StepChecks`）读的是目录里的条件字段。

## 决策

1. **适用条件写进动作目录。** 这 47 条规则搬进 `ActionSemantics.json`（`Conditional` + `AppliesWhen` +
   `AppliesWhenValues`），目录新增第二个控制字段（`AppliesWhenAlso` / `AppliesWhenAlsoValues`）与
   「被依赖字段有任何内容」的通配（`*`）。core 的改动见它的 PR #8。
2. **保存前的校验按目录判断。** 页面 `graph-applicability.ts` 与宿主 `GraphApplicability` 用同一套规则：
   必填参数只在它适用时才算缺。共享夹具 `webui/tests/fixtures/graph/conditions.json` 对账两边。
3. **展示文件与目录必须一致。** `GraphApplicabilityTests` 逐条对账必填参数的适用条件；以后只改一处就红。
4. **可选参数留在展示文件。** 53 个只在展示文件里声明条件的参数不是必填，校验不要求它们；等浮窗改读目录
   时再搬。

## 后果

正面：浮窗、页面校验、宿主校验与引擎读同一份规则，浮窗保存后不会再出现「报缺又没处填」的死路。

负面：目录多了两个成员；core 与主仓要同步取回；规则现在有两份副本（目录与展示文件），靠对账用例看守。

## 落地（2026-12-12）

- core：`ActionSemantics.cs` / `.json`、`StepChecks.cs`、`StepChecksTests.cs`（PR #8）。
- 主仓：`GraphApplicability.cs`、`GraphValidator.cs`、`graph-applicability.ts`、`graph-validation.ts`、
  生成器与 `conditions.json`。
- 真机结果见 [testing-graph.md](../dev/testing-graph.md)。
