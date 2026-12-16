### Step 4.5 — UI State 与 Domain State 分层（新增）（已完成）

#### Overview
隔离 UI store 与 Domain 状态。

#### Goal
确保 Zustand 仅存 UI 相关状态。

#### Implementation Plan
- 明确 UI ViewState 与禁止进入 store 的 Domain 状态
- Application 层持有流程语义

#### Test Acceptance
- store 单测：初始状态与纯函数变更
- 负面测试/类型约束防止注入 Domain 状态

#### 约束与假设
- store 不出现 AI/STT/Memory 语义

---
