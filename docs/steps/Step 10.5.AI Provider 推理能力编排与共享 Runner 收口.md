# Step 10.5 — AI Provider 推理能力编排与共享 Runner 收口（测试先行 / 迁移即删旧 / 小批次闭环）

## Overview
Step 10.4 已完成 provider manifest、runtime/validation registry 与 settings/store 的收口，但“思考/非思考模型”相关的执行策略仍然没有完全收干净：

- provider 内仍保留部分模型能力判断
- OpenAI-compatible provider 之间仍存在重复的请求装配与流式解析骨架
- reasoning 策略虽然已有共享工具，但还没有成为正式的统一执行输入

Step 10.5 不再走“大而全重构”路线，而是按小批次推进：

- 每一批只解决一个清晰问题
- 每一批先补测试
- 每一批迁移后立刻删除旧逻辑
- 每一批都独立通过全量门禁并提交

目标是用最小回溯成本，把“推理能力编排”和“共享协议骨架”真正收口。

---

## Goal
- “思考/非思考模型”的能力判断收口到唯一入口
- OpenAI-compatible provider 共享请求装配与流式解析骨架
- provider 实现文件收缩为“协议适配器”，不再承载模型能力策略
- reasoning 策略从工具函数升级为正式执行策略输入
- 每完成一部分迁移，就同步删除一部分旧代码，不保留双轨

---

## Non-Goals
- 不改变现有控制面结算链路（`reserve -> authorize -> report -> settle/cancel`）
- 不改变现有 `AiService` 对外接口
- 不在本步骤重做 settings/provider 选择 UI
- 不一次性引入新的业务 provider
- 不重写非 AI 主链路模块（如 STT 主流程）

---

## Scope Boundaries
- 仅限 `ai-interviewer` 子仓
- 重点范围：
  - `src/lib/ai/providers/**`
  - `src/lib/ai/AiService.ts`
  - `src/shared/providers/**`（必要时补能力元信息）
  - `src/preload/ai/**`（仅限最小接线）

---

## Core Principle（强约束）
1. **测试先行**：每一批先补测试，让缺口先显性化。
2. **迁移即删旧**：每一批迁移完成后，当批立即删除被替代的旧逻辑。
3. **小批次提交**：每一批都单独跑门禁、单独提交，降低回溯成本。
4. **共享层优先**：先抽能力规划层和共享 runner，再让 provider 逐个迁移。

---

## Step 10.5.1 — 冻结 Reasoning 行为并抽 Capability Planner
### Overview
先锁定“思考/非思考模型”的现有行为，再抽出统一能力决策入口。

### Goal
- 固定 reasoning 相关的现有行为
- 建立唯一的模型能力规划入口

### Implementation Plan
1. 先补测试：
   - reasoning provider：`aliyun`、`ollama`
   - non-reasoning provider：`openai`、`claude`、`volcengine`
   - 覆盖 stream / one-shot / fallback 的 reasoning 输出
   - 固定当前 json mode / response_format 行为
2. 新增纯函数：
   - `src/lib/ai/providers/providerCapabilityPlanner.ts`
3. 让 provider 开始读取 planner，但先不大改执行骨架。
4. 当批删除 provider 内最直接的“模型能力判断”旧分支。

### Test Acceptance
- planner 单测通过
- 现有 provider 行为回归不变
- 全量门禁通过

### Observability
- 日志新增：`provider.capability.plan`
- 仅记录非敏感能力信息

---

## Step 10.5.2 — 抽 OpenAI-Compatible Shared Runner（先迁移 OpenAI）
### Overview
先抽共享协议骨架，只迁移一个最简单的 provider，控制风险。

### Goal
- 建立共享的 OpenAI-compatible 请求执行骨架
- 先让 `OpenAiProvider` 接入，验证抽象是否稳定

### Implementation Plan
1. 先补测试：
   - request body 装配 contract
   - SSE `data:` 解析 contract
   - stream -> structured delta contract
   - one-shot/fallback contract
2. 新增：
   - `src/lib/ai/providers/openAiCompatibleRunner.ts`
3. 迁移 `OpenAiProvider` 到 shared runner。
4. 当批删除 `OpenAiProvider` 内被替代的重复骨架代码。

### Test Acceptance
- `OpenAiProvider` 行为不变
- `OpenAiProvider` 文件显著瘦身
- 全量门禁通过

### Observability
- 日志新增：`sharedRunner=openai_compatible`
- 可观测 `capabilityPlanApplied=true`

---

## Step 10.5.3 — 迁移 Aliyun 到 Shared Runner，并同步删旧
### Overview
在共享 runner 稳定后迁移阿里云，同时保留它的专属降级规则。

### Goal
- 阿里云复用共享骨架
- 仅保留阿里云特有差异

### Implementation Plan
1. 先补测试：
   - json mode 降级
   - reasoning delta / one-shot reasoning
   - fallback 内容提取
2. 迁移 `AliyunProvider` 到 shared runner。
3. 保留阿里云专属：
   - 错误映射
   - json mode 不支持时的降级策略
4. 当批删除 `AliyunProvider` 中被替代的：
   - body 装配
   - SSE 主循环
   - 通用 fallback 骨架

### Test Acceptance
- 阿里云行为不变
- 请求次数与降级时机不变
- 全量门禁通过

### Observability
- 日志可区分：`sharedRunner=openai_compatible`、`providerSpecificFallback=aliyun_json_mode`

---

## Step 10.5.4 — 迁移 Volcengine 到 Shared Runner，并同步删旧
### Overview
完成 OpenAI-compatible 家族的共享 runner 迁移。

### Goal
- `openai / aliyun / volcengine` 共享同一执行骨架

### Implementation Plan
1. 先补测试。
2. 迁移 `VolcengineProvider` 到 shared runner。
3. 当批删除 `VolcengineProvider` 内重复骨架代码。

### Test Acceptance
- OpenAI-compatible 三个 provider 共用骨架
- provider 文件仅保留协议差异
- 全量门禁通过

### Observability
- 日志新增：`protocolFamily=openai_compatible`

---

## Step 10.5.5 — 收口 Reasoning 策略输入，并删除 provider 内重复提取
### Overview
把 reasoning 从“工具函数调用”升级为“planner + runner 的正式输入”。

### Goal
- reasoning 的 stream / fallback / one-shot 语义统一
- provider 内不再各自维护 reasoning 判断

### Implementation Plan
1. 先补测试：
   - reasoning 在三条路径下输出一致
2. 让 shared runner 和相关 provider 统一走 planner 的 reasoning 配置。
3. 删除 provider 内散落的重复 reasoning 提取分支。
4. `OllamaProvider` 保留 NDJSON 协议，但也改为复用同一 reasoning 策略输入。

### Test Acceptance
- reasoning 回归测试通过
- provider 内重复 reasoning 分支已删除
- 全量门禁通过

### Observability
- 日志新增：`reasoningApplied`, `reasoningSource`

---

## Step 10.5.6 — Mock Provider 验收与实现审计
### Overview
用最小 mock provider 证明 10.5 的架构收益，并写回步骤审计。

### Goal
- 证明 reasoning / non-reasoning provider 都能以最小改动接入
- 完成 10.5 的最终审计与删旧清单

### Implementation Plan
1. 先补测试：
   - mock non-reasoning provider
   - mock reasoning provider
2. 验证只改：
   - provider 实现
   - manifest
   - runtime adapter 注册（若仍需要）
3. 不修改核心执行器 / settings orchestrator / store 结构。
4. 写回 10.5 实现审计，附删除清单与门禁结果。

### Test Acceptance
- mock provider 接入测试通过
- 不改核心编排层
- 全量门禁通过

### Observability
- 日志中可观测 mock provider 的：
  - capability plan
  - shared runner 使用情况
  - reasoning 是否生效

---

## 批次执行规则（每批必做）
1. 先补测试，确认缺口可被测试观察到
2. 再做实现
3. 当批删除被替代的旧逻辑
4. 跑当批定向测试
5. 跑全量门禁：
   - `pnpm lint:structure`
   - `pnpm lint`
   - `pnpm typecheck`
   - `CI=1 pnpm test`
6. 单独提交

---

## 验收矩阵（跨步骤统一）
1. reasoning / non-reasoning 能力规划有唯一入口
2. OpenAI-compatible provider 共享执行骨架已落地
3. provider 实现已瘦身为协议适配器
4. reasoning 策略不再散落在 provider 内部
5. mock reasoning / non-reasoning provider 可最小改动接入
6. 旧重复逻辑已按批次删除且无双轨残留
7. 全量门禁：
   - `pnpm lint:structure`
   - `pnpm lint`
   - `pnpm typecheck`
   - `CI=1 pnpm test`

---

## 删除审计模板（每批提交必填）
- 删除文件：
- 删除分支（函数/条件）:
- 替换入口：
- 为什么可删（调用链证据）:
- 回归测试：
- 风险与回滚点：

---

## 风险与对策
1. 风险：共享 runner 抽象过度，压不住 provider 协议差异。
   - 对策：只抽协议家族（如 OpenAI-compatible），不强行统一 NDJSON/Ollama。
2. 风险：planner 和 manifest 双重配置导致语义漂移。
   - 对策：manifest 为主，planner 仅做归一与兜底。
3. 风险：reasoning 改造影响现有流式 UI 增量行为。
   - 对策：先锁 delta contract，再迁移 provider。
4. 风险：阿里云降级逻辑被抽坏，导致请求次数或错误语义变化。
   - 对策：先用行为测试冻结“何时降级/何时不降级”。
---

## 实现审计（2026-02-28）
### 完成结论
- `Step 10.5` 已完成。

### 关键收口结果
1. 已建立唯一能力规划入口：
   - `src/lib/ai/providers/providerCapabilityPlanner.ts`
2. 已建立共享 reasoning 策略输入：
   - `src/lib/ai/providers/providerReasoningStrategy.ts`
3. OpenAI-compatible 共享执行骨架已落地：
   - `src/lib/ai/providers/openAiCompatibleRunner.ts`
4. `OpenAiProvider` / `AliyunProvider` / `VolcengineProvider` 已收缩为薄适配器。
5. `OllamaProvider` 保持 NDJSON 协议，但 reasoning 读取已改为复用统一策略输入。
6. 原先散落在 provider 内部的：
   - reasoning 开关判断
   - OpenAI-compatible 请求 body 装配
   - SSE 主循环
   - 通用 fallback 骨架
   已按批次删除，不再保留双轨。
7. 文档约定的 observability 已补齐到执行链路：
   - `provider.capability.plan`
   - `ai.provider.runner`（含 `sharedRunner=openai_compatible` / `capabilityPlanApplied=true`）
   - `ai.provider.retry`（含 `providerSpecificFallback=aliyun_json_mode`）
   - `ai.provider.reasoning`（含 `reasoningApplied` / `reasoningSource`）

### Mock Provider 验收证据
1. 共享 runner 契约测试中已增加最小 reasoning mock provider：
   - `src/lib/ai/providers/__test__/openAiCompatibleRunner.test.ts`
2. preload smoke 已增加 provider 级 reasoning mock provider：
   - `src/preload/ai/__test__/providerPluggability.smoke.test.ts`
3. 该验收仅通过：
   - provider 侧调用 `createOpenAiCompatibleRunner(...)`
   - 注册最小 manifest
   - 注册 runtime adapter
   - 提供最小 `parseAnswerFromContent`
   - 提供 `reasoningStrategy`
   即可完成 reasoning provider 的流式接入。
4. 未修改：
   - `AiService`
   - settings orchestrator
   - store 结构

### 测试与门禁证据
- 定向测试：
  - `src/lib/ai/providers/__test__/providerCapabilityPlanner.test.ts`
  - `src/lib/ai/providers/__test__/AliyunProvider.test.ts`
  - `src/lib/ai/providers/__test__/VolcengineProvider.test.ts`
  - `src/lib/ai/providers/__test__/OllamaProvider.test.ts`
  - `src/lib/ai/providers/__test__/openAiCompatibleRunner.test.ts`
  - `src/lib/ai/providers/__test__/OpenAiProvider.test.ts`
- 全量门禁：
  - `pnpm lint:structure`
  - `pnpm lint`
  - `pnpm typecheck`
  - `CI=1 pnpm test`

## Final Checklist (Must print after Step 10.5)
- [x] reasoning / non-reasoning 能力规划有唯一入口
- [x] OpenAI-compatible provider 共享执行骨架已落地
- [x] provider 实现已瘦身为协议适配器
- [x] reasoning 策略不再散落在 provider 内部
- [x] mock reasoning / non-reasoning provider 可最小改动接入
- [x] 旧重复逻辑已按批次删除且无双轨残留
- [x] `pnpm lint:structure` 通过
- [x] `pnpm lint` 通过
- [x] `pnpm typecheck` 通过
- [x] `CI=1 pnpm test` 通过
