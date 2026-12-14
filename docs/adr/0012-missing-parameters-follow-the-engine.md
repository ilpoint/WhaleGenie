# ADR 0012：缺参数按引擎的口径判断

- 状态：已采纳（2026-12-12）
- 日期：2026-12-12
- 相关：[ADR 0009](0009-parameter-applicability.md)、[ADR 0011](0011-new-nodes-follow-the-flow.md)

## 背景

页面与宿主的校验把「必填参数没写在节点里」一律报成「缺少必填参数」。录制器只写它捕获到的参数（一次点击
写按钮、x、y、间隔），其余必填参数留给目录默认值，于是录制出来的节点每个都被报几条：点击 4 条、移动 2 条、
按键 3 条、滚轮 5 条。引擎并不这样看：必填、没写、目录没有默认值、空值也没有含义，才算缺
（`ActionParameterSemantics.MissingValue`），这些节点都能照常运行。

## 决策

1. **缺参数以引擎的口径为准。** 必填、适用、节点没写，并且目录既没有默认值、也没有空值含义的参数才算缺。
2. **行表仍然要写。** 目录没有给行表默认值，一张没人填的表（例如要找的图片）是「这一步没东西可找」，
   照旧报缺；开关与子步骤列表不问。
3. **页面与宿主同一规则，用同一份目录。** 共享夹具 `webui/tests/fixtures/graph/missing.json` 对账两边，
   宿主用例同时用真实录制器的输出验证「录制结果原样通过」。

## 后果

正面：录制出来的节点不再误报；真正没填的（条件、按键、图片、选择器、行表）照旧被拦下。

负面：节点里不写有默认值的参数时，校验不再提醒；浮窗打开时显示目录默认值，运行按默认值执行。
目录新增一个带默认值的必填参数后，存量图不会因此被标红。

## 落地（2026-12-12）

- `GraphValidator.MustBeSupplied`、`graph-validation.ts` 的 `mustBeSupplied`；
  生成器补 `emptyMeans`（`webui/tools/generate-action-semantics.mjs`）。
- MCP 自检的缺参数反例改为按键动作（`key` 没有默认值）。
- 用例：`graph-missing.test.ts`、`GraphMissingTests`；`GraphValidatorTests` 与 `graph-validation.test.ts`
  的缺参数用例换成没有默认值的参数。
