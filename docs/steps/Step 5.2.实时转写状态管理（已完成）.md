### Step 5.2 — 实时转写状态管理（已完成）

#### Overview
应用层消费 streaming，并区分 partial/final 语义。

#### Goal
partial 不影响 AI；final 才进入可提交问题。

#### Implementation Plan
- Application 接入 streaming 事件
- ViewModelAssembler 输出 partialText/finalText 契约
- memory 只接收 final（如存在）

#### Test Acceptance
- 单元测试：partial 不触发 AI
- 半集成测试：partial/final 时序正确

#### 约束与假设
- UI/store 不处理 streaming 语义

---
