### Step 3.3 — 长期记忆系统（已完成）

#### Overview
实现向量存储与检索复用能力。

#### Goal
支持写入、检索与过滤策略。

#### Implementation Plan
- 至少一种向量存储实现
- 明确写入/读取策略
- 可引入 LangChain 作为 provider 内部实现

#### Test Acceptance
- 单元测试：写入/检索/过滤策略可复现
- 若引入 LangChain：需 mock provider 或替代方案

#### 约束与假设
- LangChain 仅作为 AiProvider 内部实现
- 不改变 AiService/AiProvider 公共接口

---
