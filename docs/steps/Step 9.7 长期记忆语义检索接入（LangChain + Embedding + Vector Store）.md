# Step 9.7 长期记忆语义检索接入（LangChain + Embedding + Vector Store）

## Overview

在现有 MemoryProvider + ContextAssembler 架构保持不变的前提下，引入基于语义检索（RAG）的长期记忆能力，使 AI 在生成回答时能够利用真实的长期知识上下文。

本步骤以工程稳定性和可演进性为第一目标，避免对现有 AI flow、prompt 结构和测试体系造成破坏。

---

## Goal

- 将长期记忆从“安全降级占位能力”升级为“真实可用的语义检索能力”
- 保持 Prompt 结构稳定（Memory context → Short-term context → Current question）
- 确保长期记忆失败时自动降级，不影响 AI 请求
- 为后续更高级的记忆策略（聚类、衰减、Agent）提供可扩展基础

---

## Non-Goals

- 不引入 Agent / Tool Calling
- 不改变 ContextAssembler 的 section 结构和顺序
- 不在本阶段实现记忆自动总结、清洗或合并
- 不允许长期记忆失败阻断 AI 主流程

---

## Architecture Scope

ContextAssembler
  → MemoryProvider（语义实现）
    → Embedding Provider
    → Vector Store
    → Retrieval Strategy

LangChain 仅作为“检索与写入的协调层”，Embedding 模型与向量数据库由外部实现提供。

---

## Step 9.7.1 — 明确长期记忆语义模型与边界

### Overview

在引入语义检索之前，明确长期记忆的“语义职责”和最小数据模型，避免后续实现漂移。

### Goal

- 明确长期记忆只承载“可复用知识信号”，而非完整对话历史
- 固化 MemoryChunk / MemoryEntry 的最小语义约束

### Implementation Plan

- 明确 MemoryChunk 表示“可被检索的知识片段”，而不是原始日志
- 明确写入内容以“问题 + 答案摘要 / 关键结论”为主
- 明确检索结果只用于 Prompt 增强，不参与业务逻辑判断

### Test Acceptance

- 文档中明确 MemoryChunk 的语义定义
- 现有 DefaultMemoryProvider 行为不发生变化

---

## Step 9.7.2 — 引入 LangChain 作为 MemoryProvider 的语义适配层

### Overview

在不修改 MemoryProvider 接口的前提下，引入基于 LangChain 的实现，用于协调 Embedding 与 Vector Store。

### Goal

- 使用 LangChain 统一管理 embedding 与向量检索流程
- 将 LangChain 约束在 MemoryProvider 实现内部

### Implementation Plan

- 新增 LangChainMemoryProvider，实现 MemoryProvider 接口
- search：通过 LangChain Retriever 执行语义检索
- write：通过 LangChain 向向量存储写入文本
- 所有异常必须被捕获并降级为空结果

### Test Acceptance

- search 在无数据、异常情况下返回空数组
- write 失败不会影响调用方
- 不修改 ContextAssembler 与 AI flow 的调用方式

---

## Step 9.7.3 — 接入 Embedding Provider（语义向量生成）

### Overview

为语义检索提供统一的向量生成能力。

### Goal

- 明确 embedding 是长期记忆能力的基础依赖
- 将 embedding 生成逻辑与业务代码解耦

### 组装与联动（Composition Root 原则）

- Embedding Provider 的实例化发生在应用启动的装配阶段（renderer 启动、Facade 选择完成后）。
- 上层只依赖统一的 EmbeddingProvider 抽象，不直接依赖 LangChain。
- LangChain 仅作为某个 Provider 的内部实现细节，可被替换或并存。

### Implementation Plan

- 选定一个 Embedding Provider（如 OpenAI Embeddings 或本地 Ollama（model=embeddinggemma））
- Embedding 通过 EmbeddingProvider 统一注入，仅在 MemoryProvider 内部使用
- 明确 embedding 生成失败时的降级策略

### Embedding Provider Responsibilities

- Embedding 是纯粹的“文本 → 向量”能力，上层不应将其视为业务逻辑或直接纳入 prompt/决策。
- MemoryProvider 负责将 embedding 结果交给 Vector Store、执行检索与降级；Vector Store 只持有向量与 payload，维持存储与相似度查询职责。
- 任何 embedding 调用失败或返回空向量，都应被 MemoryProvider 视为“无结果”并跳过写入，search/write 继续执行并返回空数组，不向业务抛出异常。
- 后续 Step 9.8（长期记忆治理）会围绕 Embedding Provider 的成本、限流与缓存策略（如批次、重试预算、最小令牌限制）做补充治理。
- LangChainMemoryProvider 通过依赖注入获取 EmbeddingProvider，并在调用任何 retriever/vector store 之前先验证 embedding，确保空向量或错误自动降级并保持 search/write 的稳定语义。
- Embedding Provider 的实例化在 renderer 的应用装配阶段完成（`createEmbeddingProvider` → `InterviewApplicationService` → `InterviewCoordinator`），并通过依赖注入链传递给未来的 MemoryProvider，避免上层模块直接接触具体 LangChain 细节。

### Test Acceptance

- embedding 调用失败不会导致 search / write 抛错
- embedding 不出现在 prompt 或日志中

---

## Step 9.7.4 — 接入 Vector Store（向量存储与检索）

### Overview

引入真实的向量存储系统以支持语义相似度搜索。

### Goal

- 使用独立的 Vector Store 管理向量数据
- 支持 topK 相似度检索

### Implementation Plan

- 选定一个 Vector Store（如 Qdrant、FAISS、Chroma 等）
- 通过 LangChain 的 VectorStore 接口接入
- 明确 collection / index 的生命周期与命名规范

### Vector Store Responsibilities

- 向量存储仅负责持久化与相似度查询，不引入业务语义或状态机逻辑。
- Qdrant 作为默认实现，通过 `QdrantVectorStore.fromExistingCollection` 连接现有集合，缺失时不主动创建。
- collection 命名默认使用 `ai-interviewer-memory`，可通过 `VITE_QDRANT_COLLECTION` / `QDRANT_COLLECTION` 覆盖。
- 连接地址默认使用 `http://localhost:6333`，可通过 `VITE_QDRANT_URL` / `QDRANT_URL` 覆盖。
- Vector Store 的实例化在 renderer 装配阶段完成（`createVectorStore` → `InterviewRuntime`），以惰性初始化复用连接。
- 任意初始化/查询/写入失败均降级为 search 返回空数组、write 无副作用，并记录 debug 降级日志。

### Test Acceptance

- Vector Store 不可用时，MemoryProvider.search 自动降级
- 不影响 short-term-only 或 no-memory 场景

---

## Step 9.7.5 — 长期记忆写入生命周期接入

### Overview

将长期记忆写入融入真实业务流程，而不是测试或手动调用，支持多种写入触发方式，
并确保写入行为不会影响主流程稳定性。

### 权威来源
`/Users/developer/Code/ai-interviewer/docs/steps/Step 9.7.5 - 长期记忆写入生命周期接入.md`

---

## Step 9.7.6 — Prompt 级验证与格式稳定性保障

### Overview

验证语义长期记忆在 Prompt 中的表现形式与结构稳定性。

### Goal

- 保证 Memory context 始终位于 Prompt 顶部
- 保证 Prompt 在不同记忆组合下结构一致

### Implementation Plan

- 使用现有 ContextAssembler 拼接逻辑
- Memory context 内容来源于语义检索结果
- 严格限制 memory 内容长度与条目数量

### Test Acceptance

- Prompt 始终以 Memory context / Short-term context / Current question 顺序出现
- Memory 为空时不输出空 section

---

## Step 9.7.7 — 测试覆盖与回归验证

### Overview

确保长期记忆语义接入不破坏现有行为。

### Goal

- 所有已有测试继续通过
- 新增测试锁定语义记忆行为

### Implementation Plan

- MemoryProvider 单元测试（search / write / degraded）
- ContextAssembler 测试（memory-only / mixed / degraded）
- Flow 级测试验证 prompt 结构未发生漂移

### Test Acceptance

- 全量单测通过
- 无 prompt snapshot 变化未被测试覆盖

---

## Step 9.7.8 — 风险与降级策略确认

### Overview

明确长期记忆在异常情况下的系统行为。

### Goal

- 长期记忆永远是“增强能力”，而非“硬依赖”
- 任意失败都应安全降级

### Implementation Plan

- 明确 embedding、vector store、LangChain 任一失败的处理路径
- 统一 debug 日志标识 degraded 状态
- 明确关闭 longTermEnabled 时的行为

### Test Acceptance

- 所有降级路径可通过测试或日志验证
- AI 主流程不受影响

---

## Completion Criteria

- MemoryProvider 具备真实语义检索能力
- Prompt 结构稳定、可预测、可测试
- 长期记忆失败不会影响 AI 请求
- 架构支持未来替换 embedding / vector store 而不返工

---

## Summary

Step 9.7 的目标不是“引入 LangChain”，而是：

将长期记忆从“接口存在”升级为“工程级、语义增强、可演进的系统能力”。

完成本步骤后，系统将具备：
- 真实语义检索
- 稳定 Prompt 结构
- 可扩展的长期记忆基础
