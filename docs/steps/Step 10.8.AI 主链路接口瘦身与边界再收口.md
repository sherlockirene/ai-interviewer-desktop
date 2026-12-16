# Step 10.8 — AI 主链路接口瘦身与边界再收口（测试先行 / 小批次 / 迁移即删旧）

## Overview
Step 10.7 已完成 AI 主链路的第一轮语义收口与执行分层，但从本轮审计看，仍有几处“接口语义已改善、类型和边界尚未完全收紧”的残留：

- `AiService` 已构造 `envelope.normalizedMessages`，但 `AiProviderRequest` 仍同时携带 `messages`
- `aiPromptPolicy` 已拆出，但 prompt 组装仍依赖带前置换行的字符串拼接，可读性一般
- `AiService` 仍同时承担调用编排与结果 schema 校验
- `providerCapabilityPlanner` 已集中，但仍主要依赖固定 `providerId` 代码表
- preload AI 执行链已拆阶段，但失败阶段语义仍以统一 `catch` 收口
- `OpenAiCompatibleProviderAdapter` 的类型契约仍比运行时约束更宽

Step 10.8 的目标不是继续扩 provider，也不是重做现有链路，而是在 10.7 的基础上继续把“接口语义、类型契约、阶段边界”再收紧一轮，减少未来继续迭代时的漂移空间。

---

## Goal
- 让 provider 侧只消费单一、规范化的消息输入
- 提升 prompt policy 的结构可读性与文本稳定性
- 将 AI 结果 schema 校验从 `AiService` 中拆出
- 将能力规划从“固定代码表”推进到“metadata + heuristic”
- 让 preload AI 执行失败具备更明确的阶段来源语义
- 让 adapter 类型契约与运行时约束保持一致

---

## Non-Goals
- 不新增业务 provider
- 不改变 `reserve -> authorize -> report -> settle/cancel` 控制面闭环
- 不重做 settings/provider 选择逻辑
- 不重做 `openAiCompatibleRunner` 协议家族结构
- 不改 STT/OCR 主链路

---

## Scope Boundaries
- 仅限 `ai-interviewer` 子仓
- 重点范围：
  - `src/lib/ai/AiService.ts`
  - `src/lib/ai/types.ts`
  - `src/lib/ai/aiPromptPolicy.ts`
  - `src/lib/ai/providers/providerCapabilityPlanner.ts`
  - `src/lib/ai/providers/openAiCompatibleRunner*`
  - `src/preload/ai/request/aiGenerateAnswerExecution.ts`
  - `src/preload/ai/request/aiGenerateAnswerFinalize.ts`
  - `src/shared/providers/*`（如需下沉默认能力 metadata）

---

## Core Principle（强约束）
1. **先收口接口，再做实现细化**：优先消除同一语义存在多入口的问题。
2. **测试先行**：每一批先让目标行为可观察，再迁移代码。
3. **迁移即删旧**：被替代的旧字段、旧入口、旧分支当批删除，不保留长期双轨。
4. **结构优化不得改业务语义**：除非明确修 bug，本步骤只做边界收紧和可维护性优化。

---

## Step 10.8.1 — 收紧 `AiProviderRequest` 的消息输入为单一来源
### Goal
- 消除 `request.messages` 与 `request.envelope.normalizedMessages` 的双语义。

### Implementation Plan
1. 先补测试：
   - provider 仅依赖 `envelope.normalizedMessages` 仍可正常工作
   - 自定义 `messages` 与自动注入 `system` 的语义保持不变
2. 将 provider 规范输入收口到单一来源：
   - 优先方案：删除 `AiProviderRequest.messages`
   - 若需过渡：将其降级为兼容字段，并禁止 provider 直接使用
3. 当批删除旧的直接读取路径与冗余类型定义。

### Acceptance
- provider 调用链只有一个消息真相源
- 后续新增 provider 不再存在误用原始 `messages` 的空间

---

## Step 10.8.2 — 整理 Prompt Policy 的模板拼装方式
### Goal
- 保持 prompt 输出语义不变，但提升 `aiPromptPolicy` 的结构可读性与稳定性。

### Implementation Plan
1. 先补测试：
   - prompt 文本快照或精确文本断言
   - `context` 有无、`systemPrompt` 自定义、常规问题等场景
2. 将模板改为显式 block 组装：
   - 文本块数组
   - 空块过滤
   - 固定空行分隔
3. 当批删除“带前置换行字符串 + join”的旧拼装方式。

### Acceptance
- prompt 文本输出不变
- 模板结构一眼可读，减少换行/空行隐式风险

---

## Step 10.8.3 — 将 AI 结果 Schema 校验从 `AiService` 中拆出
### Goal
- 让 `AiService` 只负责调用编排，不内嵌产品层结果结构校验。

### Implementation Plan
1. 先补测试：
   - 合法答案通过
   - `summary/keyPoints/explanation` 缺失时保持现有错误语义
2. 新增独立校验模块（命名按实际调整）：
   - 例如 `src/lib/ai/aiAnswerValidator.ts`
3. `AiService` 改为调用该模块，不再维护内联 `ensureValidAnswer()`。
4. 当批删除 `AiService` 内部被替代的校验实现。

### Acceptance
- `AiService` 职责更单一
- 结果 schema 变更不再触碰核心调用编排

---

## Step 10.8.4 — 将 Capability Planner 推进为 `metadata + heuristic`
### Goal
- 降低新增 provider 或调整默认能力时对核心 planner 的代码改动面。

### Implementation Plan
1. 先补测试：
   - 现有 provider 的能力规划结果保持不变
   - metadata 缺省时的默认行为明确
2. 将 provider 默认能力尽量下沉到 manifest/provider metadata。
3. `providerCapabilityPlanner` 只保留：
   - metadata 读取
   - 模型级 heuristic（如 reasoning 关键字）
   - 最终 plan 合并
4. 当批删除被 metadata 取代的固定 `providerId` 分支。

### Acceptance
- planner 更像合并器，而非固定代码表
- 新增 provider 的默认能力配置改动面更小

---

## Step 10.8.5 — 显式化 preload AI 执行失败的阶段语义
### Goal
- 让失败链路不仅“能收口”，还能够明确知道失败发生在哪个阶段。

### Implementation Plan
1. 先补测试：
   - selection / control-plane / provider-call 各自失败时，最终收口保留阶段来源
   - cancelled / timeout / retryable 的现有产品语义不变
2. 为阶段结果增加显式来源：
   - 方案 A：阶段化错误类型
   - 方案 B：结构化结果对象附带 `phase`
3. `finalize` 基于阶段来源处理，而不是仅依赖统一 `catch`
4. 当批删除不再需要的隐式上下文分支。

### Acceptance
- 日志、错误分类、后续重试策略都能稳定识别阶段来源
- 主编排可读性继续提升

---

## Step 10.8.6 — 收紧 Adapter 类型契约并完成审计收口
### Goal
- 让 `OpenAiCompatibleProviderAdapter` 的类型约束与运行时约束完全一致，并完成 10.8 审计。

### Implementation Plan
1. 先补测试：
   - 缺少 `parseAnswerFromContent` 时在类型层就被拦住
   - dev guard 仍拦截未知 key
2. 将最终 adapter 契约收紧：
   - `parseAnswerFromContent` 改为必填
   - 如需“可选 builder 输入”，只保留在 builder 层，不出现在最终 adapter 类型上
3. 复查：
   - `AiService`
   - `aiPromptPolicy`
   - capability planner
   - preload 执行链
   - shared runner / adapter
4. 写回 10.8 实现审计。

### Acceptance
- 类型契约与运行时契约一致
- 10.8 审计完成，旧逻辑无双轨残留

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

## Final Checklist (Must print after Step 10.8)
- [x] provider 侧消息输入已收口为单一真相源
- [x] prompt policy 的模板拼装已显式 block 化
- [x] AI 结果 schema 校验已从 `AiService` 中拆出
- [x] capability planner 已推进为 `metadata + heuristic`
- [x] preload AI 执行失败已具备显式阶段来源
- [x] adapter 类型契约与运行时约束一致
- [x] 旧逻辑已删除，无双轨残留
- [x] `pnpm lint:structure` 通过
- [x] `pnpm lint` 通过
- [x] `pnpm typecheck` 通过
- [x] `CI=1 pnpm test` 通过

## Implementation Audit
- `AiProviderRequest` 已删除 `messages` 字段，provider 统一只消费：
  - `request.envelope.normalizedMessages`
  - 或兜底 `request.prompt`
  - 证据：`src/lib/ai/types.ts`、`src/lib/ai/providers/openAiCompatibleRunner.request.ts`
- `ContextAwareAiService` 已将当前问题并入规范化消息链，避免在单一消息真相源下丢失当前 user turn：
  - 证据：`src/lib/ai/context/ContextAwareAiService.ts`
- `aiPromptPolicy` 已改为显式 block 组装，并通过精确文本测试锁住输出不变：
  - 证据：`src/lib/ai/aiPromptPolicy.ts`、`src/lib/ai/__test__/aiPromptPolicy.test.ts`
- AI 结果 schema 校验已从 `AiService` 下沉到独立模块：
  - `src/lib/ai/aiAnswerValidator.ts`
  - `AiService` 不再维护内联 `ensureValidAnswer()`
- `providerCapabilityPlanner` 已改为读取 manifest 中的 `capabilityDefaults`，仅保留 metadata 合并和 `deepseek` heuristic：
  - 证据：`src/shared/providers/manifests.ts`、`src/lib/ai/providers/providerCapabilityPlanner.ts`
- preload AI 执行链已通过阶段错误包装器显式标记失败来源：
  - `selection`
  - `control_plane`
  - `provider_call`
  - 证据：`src/preload/ai/request/aiGenerateAnswerFailure.ts`
- `OpenAiCompatibleProviderAdapter` 最终类型已与运行时约束一致：
  - `parseAnswerFromContent` 改为必填
  - shared runner 不再保留“缺失 parser 时运行时兜底抛错”的旧路径
  - 证据：`src/lib/ai/providers/openAiCompatibleRunner.types.ts`
  - 类型级约束测试证据：`src/lib/ai/providers/__test__/openAiCompatibleRunner.adapter.test.ts`

## Residual Notes
- `createOpenAiCompatibleJsonObjectAdapter(...)` 仍使用名为 `normalizeAnswer` 的工厂参数，但它只在 JSON adapter 工厂内部作为本地命名，不再是 shared runner 的配置入口，不构成双轨。
- `OllamaProvider` 仍保留 provider 内部的 prompt 适配逻辑，这属于其协议族实现细节，不属于 10.8 的接口双轨残留。
