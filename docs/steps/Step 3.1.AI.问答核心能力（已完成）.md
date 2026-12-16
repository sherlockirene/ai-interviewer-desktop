
## Milestone 3 — 智能与记忆系统

#### 1) 功能概述
构建 AI 推理与上下文/长期记忆系统，保持与 UI/输入层解耦。

#### 2) Stage Goals（阶段目标）
- Step 3.1：AI 问答核心能力
- Step 3.2：短期上下文记忆
- Step 3.3：长期记忆系统（允许引入 LangChain）

#### 3) 验收标准 Check List
- AI 推理入口可配置、多 provider 可替换
- 短期上下文拼接/裁剪可配置并可测试
- 长期记忆具备写入/检索策略与可测性
- 单元测试覆盖：输入→输出/状态
- 不破坏 Milestone 1–2 约束

#### 约束与假设
- 推理逻辑独立于 UI/输入层
- Step 3.1/3.2 禁止 LangChain；Step 3.3 才允许

---

### Step 3.1 — AI 问答核心能力（已完成）

#### Overview
建立统一 AI 推理入口与结构化答案输出。

#### Goal
交付可替换、可测试的 AI 推理能力。

#### Implementation Plan
- 统一推理入口与参数化调用
- 输出结构化答案（summary/keyPoints/explanation）

#### Test Acceptance
- 单元测试（mock provider）：输入问题/上下文→输出结构化答案

#### 约束与假设
- 不引入 LangChain/Agent/Tool Calling
- 不实现 streaming 或实时推理

---
