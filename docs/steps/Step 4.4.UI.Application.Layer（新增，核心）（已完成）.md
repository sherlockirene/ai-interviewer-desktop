### Step 4.4 — UI Application Layer（新增，核心）（已完成）

#### Overview
在 renderer 中引入流程编排层（ViewModel/Controller）。

#### Goal
将流程逻辑与 UI 完全解耦，建立可测试中间层。

#### Implementation Plan
- 建立 InterviewApplicationService / AiSessionController / SttSessionController / ViewModelAssembler
- UI 只通过 viewState 与 onUserAction 交互

#### Test Acceptance
- 单元测试：流程状态迁移与错误归一化
- 半集成测试：多步骤异步与并发行为

#### 约束与假设
- Application 层不直接访问 IPC/Provider
- UI 中无 async/try-catch

---
