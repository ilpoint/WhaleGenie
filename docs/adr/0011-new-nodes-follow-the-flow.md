# ADR 0011：新加的节点与录制的结果接在流程末尾

- 状态：已采纳（2026-12-12）
- 日期：2026-12-12
- 相关：[ADR 0004](0004-frontend-graph-editor.md)

## 背景

旧编辑器里步骤是有序列表，新加的步骤和录制的结果自然排在后面。图里每条执行边都要手工连：录制 N 个动作
要连 N−1 条线，除第一个节点外每个都被报「没有执行入口」。宿主在录制结束时已经按顺序把节点串好
（`StepsToGraph`），页面合并时只取了节点，连线被丢掉。

## 决策

1. **新加的节点接在它所在列表的流程末尾。** 从动作库点卡片、拖卡片、加 Subflow 调用都如此；节点和它的
   连线是一步撤销。流程末尾指从入口沿执行边走到的最后一个节点；列表为空时新节点成为入口。
2. **录制的结果保留自己的执行顺序，并接在所在列表的末尾。** 页面合并宿主给的整张图：节点换新标识，
   执行边按新标识接上。
3. **粘贴与再制不接。** 它们是「复制一个节点」，接上会把流程改掉；需要时手工连。

## 后果

正面：线性流程不用手工连线；录制完就能运行。

负面：想加一个不接在末尾的节点，要先加再删线（或撤销一步再加）；分支仍要手工连。

## 落地（2026-12-12）

- `graph-commands.ts`（`tailOf`、`chain`、`freeEdgeId`）、`graph-workbench.ts`、`graph-library.ts`、
  `graph-page.ts`、`graph-workbench-element.ts`、mock 桥的录制图。
- 用例：`graph-commands.test.ts`、`graph-workbench.test.ts`、`graph-library.test.ts`、e2e。
- 真机结果见 [testing-graph.md](../dev/testing-graph.md)。
