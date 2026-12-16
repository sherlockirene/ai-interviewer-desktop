# 通用增量 Tokenizer 基础设施设计

## 目标

将流式文本的增量 token 计算从 telemetry 业务对象中抽离为可复用基础设施，确保所有回答、提取、复盘和评分增量统一使用线性复杂度策略。

## 审计结论

- `js-tiktoken` 只由 `estimateTextTokens.ts` 直接使用。
- prompt 预估和 embedding 输入属于一次性完整文本，继续精算。
- 所有 AI 流事件统一进入 `aiStreamTelemetryProcessor`，没有额外增量路径。
- 当前缺口是增量算法位于 `TokenTelemetryCalculator` 内，无法独立复用和约束未来调用者。

## 设计

新增 `IncrementalTextTokenCounter`：

- `appendChunk(text)`：只编码新增文本块。
- `observeState(text)`：前缀增长只编码后缀；重复状态零计算；非单调替换按既有 token 密度做 O(1) 估算。
- `finalize()`：仅在最终阶段对完整文本精算一次。
- `replaceFinal(text)`：用于一次性最终结果，并立即精算。
- `snapshot()` 与 `reset()`：暴露稳定状态并支持模式切换。

`TokenTelemetryCalculator` 组合两个 counter：一个负责回答内容，一个负责 reasoning；provider 返回 output usage 时继续以 provider 数据为最终真值。

## 边界

- 不引入 Worker。
- 不改变 `AiTokenTelemetry`、preload API 或 renderer API。
- 不修改 prompt 和 embedding 的一次性精算。
- 不增加新的 tokenizer 实现或依赖。

## 验证

- 基础 counter 单测覆盖追加、完整状态、重复状态、非单调替换、最终精算和重置。
- telemetry 现有测试继续验证 provider usage、结构化流和 reasoning 组合。
- AI API 流式回归确保所有现有调用链行为不变。
