### Step 5.3 — 实时交互 UI（Realtime UX）（已完成）

#### Overview
UI 展示实时转写层级。

#### Goal
partial 弱层级、final 为主信息。

#### Implementation Plan
- UI 仅消费 ViewState 的 partialText/finalText
- Storybook 覆盖 idle/listening/final/error

#### Test Acceptance
- Storybook：状态与文本渲染覆盖
- 组件渲染断言（可选）

#### 约束与假设
- 不引入 UI 状态机或业务逻辑

---
