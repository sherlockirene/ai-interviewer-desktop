### Step 4.7 — 产品级状态与错误模型（新增）（已完成）

#### Overview
错误与状态统一映射为 UI 可理解模型。

#### Goal
避免 UI 直接显示 raw error。

#### Implementation Plan
- 统一状态枚举与错误映射函数
- UI 只按状态渲染

#### Test Acceptance
- 单元测试：错误→状态映射
- Storybook：每个状态一个 story

#### 约束与假设
- 不泄漏 exception 到 UI

---
