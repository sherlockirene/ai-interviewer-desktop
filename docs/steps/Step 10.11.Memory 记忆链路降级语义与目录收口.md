# Step 10.11 — Memory 记忆链路降级语义与目录收口（测试先行 / 小批次 / 先稳语义再收结构）

## Overview
`src/lib/memory` 当前的方向是对的：已经有清晰的抽象接口、默认实现、provider 适配和 LangChain 集成层，长期记忆能力也已经接入主链路。

但从最近一轮代码审计看，这一块仍有三类问题需要继续收口：

1. **降级语义不够明确**
   - 当 embedding 失败时，AI 正常请求不应该被阻断。
   - 正确行为应该是：说明原因、记录可观测信息、并降级为“不带长期记忆”的请求。
   - 当前长期记忆的部分失败路径仍过于静默，容易让调用方误判“成功”。

2. **性能与调用路径还有冗余**
   - `LangChainMemoryProvider` 在搜索前的可搜索性判断，存在重复 embedding 的风险。
   - 这会增加无意义延迟，尤其在远程或本地大模型 embedding 下更明显。

3. **目录结构还不够主题化**
   - `src/lib/memory` 根目录仍平铺了 contracts、stores、context 组装、工具函数和实现类。
   - `provider/` 的命名也不够直观，和根目录的 `*Provider.ts` 抽象接口容易混淆。

Step 10.11 的目标是先把“记忆失败如何降级”的产品语义锁死，再解决成功语义和重复成本，最后才做目录层级收口。

---

## Goal
- 明确：embedding 失败时不阻断 AI 请求，而是降级为无长期记忆请求
- 让长期记忆写入的“成功/失败”语义与真实持久化结果一致
- 去掉长期记忆搜索前的重复 embedding 成本
- 将 `src/lib/memory` 收口为更清晰的主题目录结构
- 保持对外入口尽量稳定，避免大范围业务层改动

---

## Non-Goals
- 不改 AI provider 协议
- 不改 `src/lib/ai` 主链路架构
- 不更换 LangChain 或 vector store 方案
- 不新增新的长期记忆 provider
- 不调整 `main / preload / renderer` 边界

---

## Scope Boundaries
- 仅限 `ai-interviewer` 子仓
- 重点范围：
  - `src/lib/memory/context/DefaultContextAssembler.ts`
  - `src/lib/memory/context/contextSectionFormatter.ts`
  - `src/lib/memory/store/LongTermMemoryStore.ts`
  - `src/lib/memory/store/InMemoryVectorStore.ts`
  - `src/lib/memory/contracts/MemoryProvider.ts`
  - `src/lib/memory/contracts/EmbeddingProvider.ts`
  - `src/lib/memory/contracts/VectorStore.ts`
  - `src/lib/memory/contracts/ContextAssembler.ts`
  - `src/lib/memory/providers/DefaultMemoryProvider.ts`
  - `src/lib/memory/providers/LangChainMemoryProvider.ts`
  - `src/lib/memory/providers/OllamaEmbeddingProvider.ts`
  - `src/lib/memory/providers/langchain/*`
  - `src/lib/memory/types.ts`
  - `src/lib/memory/formatMemoryResults.ts`
  - `src/lib/memory/knowledgeBase.ts`

---

## Core Principle（强约束）
1. **先稳语义，再做结构**：先修失败降级和成功语义，再动目录层级。
2. **embedding 失败不得阻断 AI 主请求**：长期记忆失败只能降级，不能让回答链路整体失败。
3. **必须可观测**：降级不是静默吞掉；至少要有明确日志和可追踪原因。
4. **测试先行**：每一批先补行为测试，再改实现。
5. **迁移即删旧**：结构收口时当批删除旧目录/旧实现，不保留长期双轨。
6. **`src/lib/memory/` 变更必须小步且测试充分**：遵守子仓 `AGENTS.md`。

---

## Step 10.11.1 — 锁定“embedding 失败仅降级长期记忆，不阻断 AI 请求”
### Goal
- 明确长期记忆检索失败时的产品语义：AI 继续正常请求，但不再附带长期记忆上下文。

### Implementation Plan
1. 先补测试：
   - `DefaultContextAssembler` 相关单测
   - 锁住以下场景：
     - long-term memory 正常命中
     - embedding/provider 检索失败
     - 降级后仍返回 short-term 或空 context
2. 明确目标行为：
   - embedding 失败时：
     - 不抛出阻断 AI 的错误
     - 返回“无长期记忆”的 context 结果
     - 记录降级原因（日志与可选 metadata）
3. 在 `DefaultContextAssembler` / `MemoryProvider` 链路中落地统一降级语义。
4. 当批删除旧的“静默吞掉但无明确降级标记”的分支。

### Acceptance
- embedding 失败不会阻断正常 AI 请求
- 请求会明确降级为“无长期记忆”
- 日志可看出是“memory degraded”，而不是“正常无命中”

---

## Step 10.11.2 — 修正 `LongTermMemoryStore.addEntry()` 的成功语义
### Goal
- 避免出现“返回成功对象，但实际没有任何持久化”的语义漂移。

### Implementation Plan
1. 先补测试：
   - `LongTermMemoryStore` 写入成功
   - embedding 失败
   - vectorStore 写入失败
2. 设计明确返回语义（择一，以实现时最小改动为准）：
   - 方案 A：失败时抛出结构化错误
   - 方案 B：返回结构化结果，如：
     - `entry`
     - `persisted`
     - `reason`
3. 更新上层调用点，使其按新语义处理。
4. 当批删除旧的“总是返回 `MemoryEntry`”模糊路径。

### Acceptance
- 调用方能区分“已持久化”和“仅构造成功但未写入”
- 不再出现成功语义与真实状态不一致

---

## Step 10.11.3 — 去掉搜索前的重复 embedding 成本
### Goal
- 避免 `LangChainMemoryProvider.search()` 因预检导致双次 embedding。

### Implementation Plan
1. 先补测试：
   - 搜索正常路径只调用一次 embedding（或只走一次底层检索入口）
   - 不可搜索/降级路径行为保持可预测
2. 审查并调整：
   - `ensureSearchable()` 的职责
   - 是否需要预检 embedding
3. 若保留预检，则必须复用结果；若无法复用，则删除预检并改用更轻量探活/能力判断。
4. 当批删除旧的重复成本路径。

### Acceptance
- 搜索路径不再无意义做两次 embedding
- 检索行为不变，延迟和成本更可控

---

## Step 10.11.4 — 提升记忆退化路径的可观测性
### Goal
- 保留安全降级，但让“为什么降级”可见、可区分。

### Implementation Plan
1. 先补测试：
   - 失败时是否发出预期日志
   - 日志不泄露敏感内容
2. 统一几类降级信号：
   - `memory_search_degraded`
   - `memory_write_skipped`
   - `memory_write_failed`
   - `memory_embedding_empty`
3. 对真正影响结果的失败至少打 `warn`，保留降级上下文。
4. 删除旧的过度静默分支。

### Acceptance
- 能从日志区分：
  - 正常无命中
  - 因 embedding/provider 失败而降级
  - 写入被跳过
  - 写入失败

---

## Step 10.11.5 — 收口 `src/lib/memory` 目录主题结构
### Goal
- 让 memory 目录读起来就能看出 contracts / stores / context / providers 的边界。

### Implementation Plan
1. 先确认前四步语义已稳定
2. 目录收口（命名按实际最小变更调整）：
   - `src/lib/memory/contracts/`
     - `MemoryProvider.ts`
     - `EmbeddingProvider.ts`
     - `VectorStore.ts`
     - `ContextAssembler.ts`
   - `src/lib/memory/store/`
     - `LongTermMemoryStore.ts`
     - `InMemoryVectorStore.ts`
   - `src/lib/memory/context/`
     - `DefaultContextAssembler.ts`
   - `src/lib/memory/providers/`
     - `DefaultMemoryProvider.ts`
     - `LangChainMemoryProvider.ts`
     - `OllamaEmbeddingProvider.ts`
     - `langchain/`
3. 将 `provider/` 改为 `providers/`
4. 更新导入并在同批删除旧路径。

### Acceptance
- 根目录不再混放 contracts / implementations / stores / context
- `provider/` 不再以单数命名承载多实现
- 目录主题更清晰，查找更直接

---

## Step 10.11.6 — 拆分 `DefaultContextAssembler` 的流程与格式化职责
### Goal
- 让 context 组装流程和文本格式化逻辑分离，降低后续继续膨胀的风险。

### Implementation Plan
1. 先补测试：
   - `DefaultContextAssembler` 现有输出结构
   - section 顺序与降级行为
2. 拆分职责：
   - `DefaultContextAssembler.ts`
     - 只保留 assemble 主流程和 memory load orchestration
   - 新增（命名按实际调整）：
     - `contextSectionFormatter.ts`
     - 承担 section 构造与字符串拼装
3. 当批删除旧内联格式化工具。

### Acceptance
- `DefaultContextAssembler.ts` 职责明显收敛
- 文本格式化与业务流程边界清楚

---

## Step 10.11.7 — 审计收口与行为复查
### Goal
- 对 10.11 的语义、日志、目录结构做最终闭环验收。

### Implementation Plan
1. 复查：
   - `src/lib/memory`
   - memory 与 AI 主链路的集成点
2. 确认：
   - embedding 失败只降级长期记忆，不阻断 AI 请求
   - 写入成功语义明确
   - 重复 embedding 成本已收掉
   - 目录结构更清晰
   - 没有旧路径双轨残留
3. 将实现审计写回本文件。

### Acceptance
- 10.11 审计完成
- 文档与实际代码一致

---

## 批次执行规则（每批必做）
1. 先补测试
2. 再做实现
3. 当批删除被替代的旧逻辑
4. 跑定向测试
5. 跑全量门禁：
   - `pnpm lint:structure`
   - `pnpm lint`
   - `pnpm typecheck`
   - `CI=1 pnpm test`
6. 单独提交

---

## Final Checklist (Must print after Step 10.11)
- [x] embedding 失败时不会阻断 AI 请求，只会降级为无长期记忆
- [x] 长期记忆写入成功语义已与真实持久化结果一致
- [x] 搜索路径已去掉无意义的重复 embedding 成本
- [x] 记忆退化路径具备明确可观测性
- [x] `src/lib/memory` 目录已按主题分层收口
- [x] `DefaultContextAssembler.ts` 已完成职责拆分
- [x] 旧路径与旧双轨已删除
- [x] `pnpm lint:structure` 通过
- [x] `pnpm lint` 通过
- [x] `pnpm typecheck` 通过
- [x] `CI=1 pnpm test` 通过

---

## Implementation Audit
Step 10.11 已按计划完成，当前代码与目标语义一致：

1. embedding 失败时，长期记忆检索会抛出 `MemorySearchDegradedError`，由
   `src/lib/memory/context/DefaultContextAssembler.ts`
   统一降级为“无长期记忆”请求，并记录 `memory_search_degraded`，不会阻断 AI 主请求。
2. `src/lib/memory/store/LongTermMemoryStore.ts` 的写入返回值已改为
   `LongTermMemoryWriteResult`，调用方可区分 `persisted` 与失败原因，不再出现“返回成功对象但未落盘”的模糊语义。
3. `src/lib/memory/providers/LangChainMemoryProvider.ts` 已去掉搜索前的重复 embedding 预检；
   在支持 `similaritySearchByVector` 的路径中只会做一次向量计算并复用该向量。
4. 记忆链路的退化/失败日志已统一为：
   - `memory_search_degraded`
   - `memory_write_skipped`
   - `memory_write_failed`
   - `memory_embedding_empty`
5. `src/lib/memory` 已收口为 `contracts / context / store / providers` 四类主题目录，
   且旧的 `provider/` 单数目录与旧平铺路径均已删除。
6. `src/lib/memory/context/DefaultContextAssembler.ts` 已只保留组装流程与 memory load 编排；
   文本格式化职责已迁移到
   `src/lib/memory/context/contextSectionFormatter.ts`。

## Validation Evidence
- 定向测试：
  - `src/lib/memory/context/__test__/DefaultContextAssembler.test.ts`
  - `src/lib/memory/context/__test__/contextSectionFormatter.test.ts`
  - `src/lib/memory/store/__test__/LongTermMemoryStore.test.ts`
  - `src/lib/memory/providers/__test__/LangChainMemoryProvider.test.ts`
  - `src/renderer/application/domain/memory/__test__/MemoryWriteService.test.ts`
- 全量门禁：
  - `pnpm lint:structure`
  - `pnpm lint`
  - `pnpm typecheck`
  - `CI=1 pnpm test`

## Residual Notes
- `src/lib/memory/context/DefaultContextAssembler.ts` 仍保留降级日志和错误语义判断，
  这是该文件的编排职责，不再属于文本格式化耦合。
- `src/lib/memory/providers/LangChainMemoryProvider.ts` 在 retriever 路径中仍依赖底层实现自行处理 query embedding；
  当前已删除额外预检成本，不再存在可避免的双次 embedding。
