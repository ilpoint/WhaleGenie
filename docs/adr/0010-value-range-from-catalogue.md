# ADR 0010：数值范围与选项以动作目录为准

- 状态：已采纳（2026-12-12）
- 日期：2026-12-12
- 相关：[ADR 0009](0009-parameter-applicability.md)、[AGENTS.md](../../AGENTS.md) 规则 3

## 背景

真机验证发现第二处口径差：弹窗里“等待时长”的输入框允许到 165,600,000 毫秒（目录按单位给的 46 小时），
页面校验却按自己的一套单位范围拦在 600,000 毫秒（10 分钟），目录里并没有写这个上限；弹窗不拦超范围的
数值，保存后页面才报 `BadNumber`；宿主最终校验既不查范围也不查选项。

## 决策

1. **范围以目录为准。** 页面不再自设按单位的范围：毫秒的上限是目录给的 `StepMeta.LongestPauseMs`。
   宿主 `GraphValueChecks` 新增 `BadNumber` 与 `BadOption`，与页面同名同义；允许未知选项的参数不报。
2. **弹窗保存前拦住超范围的数。** 旧浮窗的表单在数字超出目录范围时不能保存，并说明是哪个字段。
3. **两边对账。** 共享夹具 `webui/tests/fixtures/graph/ranges.json` 钉住各单位的范围和一组数值、选项用例，
   页面与宿主各读一份。

## 后果

正面：弹窗、页面、宿主与引擎对同一个数值的判断一致；超范围的值在弹窗里就被拦住，不会存进去再报错。

负面：页面对等待时长的上限从 10 分钟放宽到 46 小时；宿主最终校验变严，范围外或选项外的值会在保存前被拒
（此前要到运行才由引擎拒绝）。

## 落地（2026-12-12）

- `GraphValueChecks.cs`、`GraphValidator.cs`、`StepParameterViewModel.Language.cs`、
  `AddActionViewModel.Preview.cs`、`Strings.cs`（`Add.OutOfRange`）。
- `graph-validation.ts`、生成器（`allowsUnknownOption`）、`ranges.json` 与两边用例。
- 真机结果见 [testing-graph.md](../dev/testing-graph.md)。
