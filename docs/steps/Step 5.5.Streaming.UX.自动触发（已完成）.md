### Step 5.5 — Streaming UX / 自动触发（已完成）

#### Overview
强化 streaming UX 并引入可控自动触发策略。

#### Goal
默认手动触发 AI，自动触发需显式配置。

#### Implementation Plan
- Application 层策略配置（manual_only / auto_on_final）
- UI 仅展示 ViewState

#### Test Acceptance
- 单元测试：manual 不自动触发
- 单元测试：auto_on_final 触发 AI
- Storybook：streaming 状态展示（如涉及 UI）

#### 约束与假设
- 自动策略不改变 UI 架构与 ViewState 契约

---
