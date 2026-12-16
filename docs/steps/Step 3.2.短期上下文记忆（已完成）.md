### Step 3.2 — 短期上下文记忆（已完成）

#### Overview
实现轻量、确定性的短期上下文记忆。

#### Goal
支持连续问答上下文拼接与裁剪。

#### Implementation Plan
- 自研 ContextStore/ContextAssembler
- 轮次可配置

#### Test Acceptance
- 单元测试覆盖轮次配置与拼接/裁剪策略

#### 约束与假设
- 不依赖 LangChain memory abstractions

---
