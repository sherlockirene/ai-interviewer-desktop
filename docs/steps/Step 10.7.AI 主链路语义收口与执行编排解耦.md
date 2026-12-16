# Step 10.7 — AI 主链路语义收口与执行编排解耦（测试先行 / 小批次 / 先修语义风险）

## Overview
Step 10.6 已完成 AI provider shared runner 与 adapter 契约的标准化，但当前主链路仍有几处值得优先处理的结构问题：

- `AiService` 在自定义 `messages` 场景下，会让 `systemPrompt` 注入语义变得不明确，存在静默漂移风险
- preload 的 `aiGenerateAnswerExecution.ts` 仍是 600+ 行多职责编排巨石
- `openAiCompatibleRunner` 的答案解析仍保留双入口（`normalizeAnswer` / `adapter.parseAnswerFromContent`）
- prompt policy 仍内嵌在 `AiService`
- runtime config 仍按“全 provider 配置表”构建，而不是按选中 provider 精确解析

Step 10.7 的目标不是继续扩 provider，而是把 AI 主链路里剩余的语义边界和执行边界收干净，降低后续功能迭代的理解成本与回归风险。

---

## Goal
- 明确并锁住 `AiService` 的 system prompt / messages 语义
- 将 preload AI 请求执行器拆成可读、可测、可替换的阶段模块
- 收紧 shared runner 的答案解析入口为单一路径
- 将 prompt policy 从调用编排中拆出
- 降低 runtime provider config 的无效构造和隐式耦合

---

## Non-Goals
- 不新增业务 provider
- 不改变现有 control-plane 结算策略（`reserve -> authorize -> report -> settle/cancel`）
- 不重做 settings/provider 选择 UI
- 不在本步骤改 STT/OCR 主链路
- 不在本步骤重做 provider manifest 结构

---

## Scope Boundaries
- 仅限 `ai-interviewer` 子仓
- 重点范围：
  - `src/lib/ai/AiService.ts`
  - `src/lib/ai/types.ts`
  - `src/lib/ai/providers/openAiCompatibleRunner*`
  - `src/preload/ai/request/aiGenerateAnswerExecution.ts`
  - `src/preload/ai/request/*.ts`（必要时新增阶段模块）
  - `src/shared/ai/systemPrompt.ts`（必要时配合 prompt policy 收口）

---

## Core Principle（强约束）
1. **先修真实语义风险**：优先处理会改变请求语义的缺口，再处理结构优化。
2. **测试先行**：每一批先补测试，让现状与目标都可观测。
3. **迁移即删旧**：模块拆分完成后，当批删除旧内联逻辑，不保留双轨。
4. **入口稳定**：对外 API 尽量保持稳定，内部职责层逐步清晰化。

---

## Step 10.7.1 — 锁定 `messages` / `systemPrompt` 语义并消除静默漂移
### Goal
- 明确 `AiService` 在传入自定义消息时，system prompt 是否由框架负责注入。

### Implementation Plan
1. 先补测试：
   - 自定义 `messages` 时，system prompt 不应被静默丢失
   - 传入完整消息链时，不应重复注入 `system`
   - `prompt` / `messages` / `envelope.normalizedMessages` 的优先级应固定
2. 在 `AiService` 中收紧请求语义，采用单一且明确的规则：
   - 要么框架统一注入 system message
   - 要么将外部传入参数改成显式“完整归一化消息链”
3. 当批删除旧的模糊双语义路径。

### Acceptance
- `AiService` 请求语义测试通过
- 自定义消息链场景不再依赖隐式约定

---

## Step 10.7.2 — 将 Prompt Policy 从 `AiService` 编排层中拆出
### Goal
- 让 `AiService` 只负责请求编排，不再直接维护大段 prompt 模板。

### Implementation Plan
1. 先补测试：
   - prompt 模板快照测试
   - 空 `context` / 自定义 `systemPrompt` / 常规问题场景测试
2. 新增 prompt policy 模块：
   - 例如 `src/lib/ai/aiPromptPolicy.ts`
3. `AiService` 改为调用该模块构造 prompt。
4. 当批删除 `AiService` 内联 prompt 模板字符串。

### Acceptance
- `AiService` 文件职责更单一
- prompt 改动不再触碰调用编排核心

---

## Step 10.7.3 — 收紧 Shared Runner 的答案解析入口为单一路径
### Goal
- 消除 `normalizeAnswer` 与 `adapter.parseAnswerFromContent` 的双入口歧义。

### Implementation Plan
1. 先补测试：
   - 标准 JSON answer 场景
   - provider 自定义 parse 场景
   - 错误输入场景
2. 将答案解析收口为单一入口：
   - 保留 `adapter.parseAnswerFromContent`
   - 或引入标准 `json-object adapter` 工厂并删除裸 `normalizeAnswer`
3. 更新现有 provider 接线。
4. 当批删除被替代的旧入口。

### Acceptance
- shared runner 的答案解析入口唯一且望文生义
- 新增 provider 时不再需要判断“该传哪一种解析接口”

---

## Step 10.7.4 — 拆分 `aiGenerateAnswerExecution` 的阶段职责
### Goal
- 将 preload AI 请求执行器从 600+ 行巨石拆成清晰阶段模块。

### Implementation Plan
1. 先补阶段级测试：
   - provider 选择 / source 修正
   - reserve / authorize
   - provider 调用 / stream event 转发
   - settle / cancel / error path
2. 将执行链拆分为内部模块（命名可按实际调整）：
   - `aiGenerateAnswerSelection.ts`
   - `aiGenerateAnswerControlPlane.ts`
   - `aiGenerateAnswerProviderCall.ts`
   - `aiGenerateAnswerFinalize.ts`
3. 保留 `aiGenerateAnswerExecution.ts` 作为总入口编排。
4. 当批删除旧的内联阶段逻辑。

### Acceptance
- `aiGenerateAnswerExecution.ts` 仅保留总编排
- 各阶段可单测，不需要每次回归整条巨链

---

## Step 10.7.5 — 精确化 Runtime Config 构造并补轻量 Guard
### Goal
- 减少无效的全量 provider 配置构造，并对 adapter 扩展边界增加轻量保护。

### Implementation Plan
1. 先补测试：
   - 仅选中 provider 的 config 解析路径
   - adapter 出现未知字段时的 dev guard 行为
2. 将 runtime config 构造从“全量 provider record”逐步收敛到“按选中 provider 精确解析”。
3. 在 adapter factory 增加轻量 key 白名单校验（至少 dev 环境有效）。
4. 当批删除不再需要的冗余构造路径。

### Acceptance
- runtime config 输入更直观
- provider 增多时不再重复构造无关配置
- 共享层扩展边界更难漂移

---

## Step 10.7.6 — 审计收口与全链路复查
### Goal
- 对 10.7 的语义与结构优化做最终闭环验收。

### Implementation Plan
1. 复查从 prompt 组装到 provider 调用的完整链路：
   - prompt
   - envelope
   - service orchestration
   - preload execution
   - shared runner
2. 确认旧逻辑已删除、无双轨残留。
3. 写回 10.7 实现审计。

### Acceptance
- 10.7 审计完成
- 关键链路结构、语义、测试证据一致

### Implementation Audit
- `AiService` 已锁定 `messages/systemPrompt` 语义：
  - 自定义 `messages` 未带 `system` 时自动注入
  - 已包含 `system` 时不重复注入
  - 证据：`src/lib/ai/AiService.ts`、`src/lib/ai/__test__/AiService.test.ts`
- prompt policy 已从 `AiService` 中拆出：
  - `AiService` 不再维护内联大段模板
  - 统一通过 `src/lib/ai/aiPromptPolicy.ts` 生成结构化 prompt
- shared runner 的答案解析已收口为单一路径：
  - `OpenAiCompatibleRunnerConfig` 仅接受 `adapter`
  - 旧 `normalizeAnswer` 配置入口已删除
  - 标准 JSON provider 通过 `createOpenAiCompatibleJsonObjectAdapter(...)` 接入
- preload AI 执行链已拆成阶段职责层：
  - `aiGenerateAnswerSelection.ts`
  - `aiGenerateAnswerControlPlane.ts`
  - `aiGenerateAnswerProviderCall.ts`
  - `aiGenerateAnswerFinalize.ts`
  - `aiGenerateAnswerExecution.ts` 仅保留总编排入口
- runtime config 已从“全量 provider record”收口为“当前 provider 单配置对象”：
  - `providerRegistry` / `aiProviderFactory` / `selection` 已统一单 provider config 契约
- adapter 轻量 guard 已落地：
  - 非生产环境下，未知 adapter key 会抛出
  - 证据：`src/lib/ai/providers/openAiCompatibleRunner.adapter.ts`

### Residual Notes
- `OllamaProvider` 内仍有本地 `buildPrompt(request)`，这是其 NDJSON 协议实现自己的 provider 内部细节，不再属于 `AiService` 的 prompt policy 双轨残留。
- `createOpenAiCompatibleJsonObjectAdapter(...)` 仍接收名为 `normalizeAnswer` 的回调参数，但它只作为 adapter 工厂的本地命名，不再是 shared runner 的配置入口，不构成双轨。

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

## Final Checklist (Must print after Step 10.7)
- [x] `AiService` 的 `messages/systemPrompt` 语义已锁定且无静默漂移
- [x] prompt policy 已从 `AiService` 中拆出
- [x] shared runner 的答案解析入口已收口为单一路径
- [x] `aiGenerateAnswerExecution` 已拆成阶段职责层
- [x] runtime config 构造已更精确，adapter guard 已到位
- [x] 旧逻辑已删除，无双轨残留
- [x] `pnpm lint:structure` 通过
- [x] `pnpm lint` 通过
- [x] `pnpm typecheck` 通过
- [x] `CI=1 pnpm test` 通过
