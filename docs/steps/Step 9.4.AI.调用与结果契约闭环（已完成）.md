### Step 9.4 — AI 调用与结果契约闭环

#### Overview
固化 AI 输入/输出结构与失败处理。

#### Goal
输出稳定结构，直接驱动 UI。

#### Implementation Plan
- AI 输入结构：
  - question: string（必选）
  - context: string（短期+长期拼接结果）
  - systemPrompt: string（固定模板）
- AI 输出结构（必选）：
  - summary: string
  - keyPoints: string[]
  - explanation: string
- 失败/超时/重试：
  - 失败：状态 → error，保留 question
  - 超时：状态 → error，保留 question
  - 重试：由 AI_REQUEST_ANSWER 重新进入 awaiting_ai

#### Test Acceptance
- 单测覆盖输出结构字段
- 失败/超时路径触发状态正确

#### 约束与假设
- AI 调用通过 Application Service

---
