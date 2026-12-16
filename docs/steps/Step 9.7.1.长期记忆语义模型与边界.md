<!-- Step 9.7.1: Long-term memory semantic model and boundaries. -->
# Step 9.7.1 — 长期记忆语义模型与边界

## 目标与范围

本 Step 仅固化长期记忆的语义模型与边界规则，不引入 LangChain / Embedding / Vector Store 的实现，不修改现有 prompt 拼接结构与顺序，不改变任何运行时代码。

## 长期记忆（Long-term Memory）的语义定义

### 是什么
- **可复用知识信号**：来源于已完成的问题与答案的“稳定结论”。
- **面向检索的知识片段集合**：可被语义检索并作为 prompt 增强输入的片段。
- **永远可降级的增强能力**：任何失败必须降级为空，不影响 AI 主流程。

### 不是
- 不是完整对话历史或逐字转写日志。
- 不是状态机或业务判断依据。
- 不是用户敏感数据的存储容器。

## MemoryChunk 语义约束

### 用途
- 作为**检索返回的最小知识单元**，用于 prompt 的“Memory context”段落拼接。

### 允许内容
- 与问题相关的**结论性知识**、**关键事实**、**稳定经验**。
- 可被复用的简明表达（短句或小段落）。

### 禁止内容
- 原始转写、完整对话记录、长文本原文。
- 用户隐私数据（姓名、联系方式、账号、公司机密、具体项目细节等）。
- 任何会触发后续业务判断的指令性内容。

### 最大长度 / 裁剪原则
- 单条 chunk 必须是**短文本**，不得超过既定长度上限。
- 裁剪只保留可复用结论，移除铺垫与冗余上下文。
- 优先保留“答案结论 + 关键点”的信息密度。

### 来源字段约定
- `content` 必须是**可直接放入 prompt 的文本**。
- `id` 必须唯一且可追踪，但不包含敏感信息。
- 可使用 `metadata` 标识来源（如 questionId、createdAt），但禁止写入敏感信息。

## MemoryEntry（写入条目）语义约束

### 写入时机
- 仅允许用户点击按钮后，批量写入，内容来源：已经载入的某次面试的卡片或者外部的文档。
- 不允许在用户输入或 partial 状态下写入。

### 写入内容范围
- **问题 + 答案摘要/关键结论**。
- 不包含原始上下文或完整回答全文。

### 禁止写入内容
- 原始音频转写、OCR 原文、完整对话日志。
- 任何用户隐私或敏感信息。
- 可导致误用的指令、流程控制语句或系统提示词。

### 敏感信息约束
- 写入前必须进行敏感信息过滤或剔除。
- 不允许写入可识别个人身份的数据（PII）。

## 检索结果使用边界

- 检索结果**只用于 prompt 增强**，仅出现在 Memory context 段落。
- 不得参与状态机判断、业务逻辑分支、错误处理或结果决策。
- 任何检索失败只影响“是否有 Memory context”，不得影响最终状态流转。

## 降级规则（强约束）

- **Embedding / Search / Write 任意失败必须降级为空结果**。
- 不允许向上抛出异常或阻断 AI 请求。
- 降级行为必须是 best-effort，不改变应用状态。

## Token / 长度预算建议（仅规则）

- `longTermTopK` 必须是**小数值**，优先保证短期与当前问题的可读性。
- 单条 MemoryChunk 必须裁剪到**短文本**。
- 当预算紧张时，优先保留**最相关的前 K 条**，其余丢弃。

## 与现有系统的对齐点

### 1) 对齐 DefaultContextAssembler 的 section 结构与顺序
- Prompt 结构必须固定为：
  1. Memory context
  2. Short-term context
  3. Current question
- Memory context 仅来自 MemoryProvider.search 的结果，且为空时不输出段落。

### 2) 对齐 DefaultMemoryProvider 的 safe degradation 行为
- `search()` 与 `write()` 任一失败必须返回空或 no-op，不抛异常。
- 降级策略必须与现有“安全降级”语义一致。

### 3) 对齐日志策略（仅事件名与字段要求）

#### 既有事件名（不得新增/替换）
- `memory.assemble.config`
- `memory.search.start`
- `memory.search.end`
- `memory.search.degraded`
- `memory search degraded`
- `memory write degraded`

#### 字段要求（最小集合）
- `memory.assemble.config`：`shortTermEnabled`, `longTermEnabled`, `shortTermN`, `longTermTopK`, `shortTermCount`
- `memory.search.start`：`requestId`, `cardId`, `shortTermEnabled`, `longTermEnabled`, `shortTermCount`, `longTermTopK`, `status`
- `memory.search.end`：`requestId`, `cardId`, `shortTermEnabled`, `longTermEnabled`, `shortTermCount`, `longTermTopK`, `memoryResultCount`, `durationMs`, `status`
- `memory.search.degraded`：`requestId`, `cardId`, `shortTermEnabled`, `longTermEnabled`, `shortTermCount`, `longTermTopK`, `memoryResultCount`, `durationMs`, `status`
- `memory search degraded`：`module`, `operation`, `degraded`
- `memory write degraded`：`module`, `operation`, `degraded`

> 说明：本 Step 仅列出事件名与字段要求，不新增日志实现。

## 输入 / 输出 / 失败语义（摘要）

### 输入
- `question`：当前问题文本（用于检索）。
- `longTermTopK`：检索上限（小数值）。
- `MemoryEntry`：写入条目（问题 + 结论性答案摘要）。

### 输出
- `MemoryChunk[]`：可直接放入 Memory context 的文本片段集合。
- `[]`：当无命中或降级时返回空数组。

### 失败语义
- 任何失败都必须降级为 `[]` 或 no-op，并且不会向上抛出异常。

## Acceptance Checklist（最小验收清单）

### 不修改业务逻辑也能成立的检查点
- Memory context 仅在有检索结果时出现，且顺序保持 Memory → Short-term → Current question。
- long-term 失败不会阻断 AI 请求，也不会改变状态流转。
- MemoryProvider.search / write 可安全 no-op。

### 未来接入 LangChain / Qdrant / OpenAIEmbeddings 必须满足的不可变约束
- 检索结果只用于 prompt 增强，不参与业务判断。
- 任意失败必须降级为空，不向上抛异常。
- MemoryChunk 与 MemoryEntry 的语义与隐私约束不可突破。
- longTermTopK 与单条裁剪规则必须保留，且不影响 short-term 与当前问题的可读性。

---

本文件作为 Step 9.7.1 的唯一语义基线，后续 9.7.2–9.7.n 的实现必须与此对齐。
