# Step 10.6 — AI Provider 适配器标准化与协议家族收口（测试先行 / 小批次 / 防共享层再次膨胀）

## Overview
Step 10.5 已完成推理能力编排与 OpenAI-compatible shared runner 的收口，但当前还有两个明显的后续问题：

- `openAiCompatibleRunner.ts` 已成为新的共享核心，后续如果继续堆逻辑，很容易再次膨胀
- provider 侧虽然已瘦身，但“适配器该提供哪些钩子”还没有形成明确的标准契约

Step 10.6 的目标不是继续做大重构，而是把“共享 runner 的边界”和“provider 适配器的最小标准”固定下来，避免 10.5 刚收口完就重新漂移。

---

## Goal
- 固定 provider adapter 的最小标准契约
- 将 `openAiCompatibleRunner` 拆成稳定的内部职责层，避免继续膨胀
- 用统一的 mock fixture 验证 reasoning / non-reasoning / fallback / retry 组合
- 为后续新增协议家族（而不是新增单个 provider）准备边界

---

## Non-Goals
- 不新增业务 provider
- 不重做 settings / store / manifest 结构
- 不改变现有 `AiService` 对外接口
- 不把 Ollama 强行并入 OpenAI-compatible runner

---

## Scope Boundaries
- 仅限 `ai-interviewer` 子仓
- 重点范围：
  - `src/lib/ai/providers/openAiCompatibleRunner.ts`
  - `src/lib/ai/providers/MockAiProvider.ts`
  - `src/lib/ai/providers/__test__/**`
  - 必要时补 `src/lib/ai/providers/*Adapter*.ts`

---

## Core Principle（强约束）
1. **测试先行**：先用 fixture 锁住共享 runner 当前行为。
2. **迁移即删旧**：共享 runner 内部拆分后，旧内联实现当批删除。
3. **适配器最小化**：provider 只暴露必要钩子，不接受无边界扩展。
4. **协议家族优先**：优先沉淀协议家族契约，而不是继续堆 provider 特判。

---

## Step 10.6.1 — 冻结 Shared Runner 契约矩阵
### Goal
- 固定 OpenAI-compatible runner 的行为矩阵，防止后续拆分漂移。

### Implementation Plan
1. 先补 fixture 测试：
   - non-reasoning stream
   - reasoning stream
   - one-shot
   - fallback completion payload
   - json mode retry
2. 用统一 fixture builder 减少重复测试构造。
3. 当批删除重复的测试样板工具（若有）。

### Acceptance
- shared runner 契约矩阵测试通过
- 现有 provider 回归不变

---

## Step 10.6.2 — 拆分 Shared Runner 内部职责
### Goal
- 防止 `openAiCompatibleRunner.ts` 再次变成单文件巨石。

### Implementation Plan
1. 先补针对内部职责的测试覆盖。
2. 将 runner 拆成内部纯函数/模块：
   - request assembly
   - response parsing
   - stream line parsing
   - retry decision
3. 保持对外入口不变。
4. 当批删除旧的内联实现。

### Acceptance
- `openAiCompatibleRunner.ts` 只保留对外编排入口
- 拆分后行为不变

---

## Step 10.6.3 — 标准化 Provider Adapter 最小契约
### Goal
- 固定 provider adapter 可以提供哪些钩子，避免共享层被随意扩展。

### Implementation Plan
1. 先补 contract tests。
2. 明确 adapter 允许的最小能力：
   - `parseAnswerFromContent`
   - `transformMessages`
   - `shouldRetryWithoutJsonMode`
   - `reasoningStrategy`
3. 将当前 provider 接线统一到该标准契约。
4. 删除超出标准契约的临时分支（若存在）。

### Acceptance
- provider adapter 接口清晰且最小化
- 新增标准 provider 时不需要新增临时钩子类型

---

## Step 10.6.4 — Mock Provider Fixture 升级与最终审计
### Goal
- 用更完整的 mock fixture 验证共享 runner 和 adapter 契约稳定。

### Implementation Plan
1. 升级 `MockAiProvider` 或新增测试专用 mock adapter：
   - 支持 stream
   - 支持 reasoning
   - 支持 fallback fixture
2. 验证无需修改：
   - `AiService`
   - settings/store
   - core orchestrator
3. 写回 10.6 实现审计。

### Acceptance
- mock fixture 可覆盖协议家族关键路径
- 10.6 审计完成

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

## Final Checklist (Must print after Step 10.6)
- [x] shared runner 契约矩阵已冻结
- [x] `openAiCompatibleRunner` 已拆成稳定内部职责层
- [x] provider adapter 最小契约已标准化
- [x] mock fixture 可覆盖 reasoning / fallback / retry 组合
- [x] 无新增共享层失控膨胀迹象
- [x] `pnpm lint:structure` 通过
- [x] `pnpm lint` 通过
- [x] `pnpm typecheck` 通过
- [x] `CI=1 pnpm test` 通过

---

## 实现审计（2026-02-28）
### 完成结论
- `Step 10.6` 已完成。

### 关键收口结果
1. 已冻结 shared runner 契约矩阵：
   - `src/lib/ai/providers/__test__/openAiCompatibleRunner.test.ts`
   - `src/lib/ai/providers/__test__/openAiCompatibleRunner.fixtures.ts`
2. `openAiCompatibleRunner` 已拆分为稳定内部职责层：
   - `src/lib/ai/providers/openAiCompatibleRunner.ts`
   - `src/lib/ai/providers/openAiCompatibleRunner.request.ts`
   - `src/lib/ai/providers/openAiCompatibleRunner.stream.ts`
   - `src/lib/ai/providers/openAiCompatibleRunner.shared.ts`
   - `src/lib/ai/providers/openAiCompatibleRunner.types.ts`
3. provider adapter 最小契约已固定：
   - `src/lib/ai/providers/openAiCompatibleRunner.adapter.ts`
   - 允许的唯一扩展点：
     - `parseAnswerFromContent`
     - `transformMessages`
     - `shouldRetryWithoutJsonMode`
     - `reasoningStrategy`
4. 现有 `AliyunProvider` / `VolcengineProvider` 与 mock fixture 已统一走该契约，不再向 runner 配置散落 provider 专属钩子。

### Mock Fixture 验收证据
1. runtime registry 级 smoke 已覆盖：
   - 最小 non-reasoning provider
   - reasoning provider
   - `retry + fallback + reasoning` 组合链路
   - 文件：`src/preload/ai/__test__/providerPluggability.smoke.test.ts`
2. 上述组合链路验证了：
   - 无需修改 `AiService`
   - 无需修改 settings/store
   - 无需修改 core orchestrator
   - 仅通过 mock provider + manifest/runtime adapter 注册即可完成协议家族关键路径验收

### 文件规模结果
1. `src/lib/ai/providers/openAiCompatibleRunner.ts` 已从上一阶段的单文件大体积收缩为对外入口文件。
2. 内部职责文件均保持在可维护区间，未引入新的共享层巨石。

### 测试与门禁证据
- 定向测试：
  - `src/lib/ai/providers/__test__/openAiCompatibleRunner.request.test.ts`
  - `src/lib/ai/providers/__test__/openAiCompatibleRunner.adapter.test.ts`
  - `src/lib/ai/providers/__test__/openAiCompatibleRunner.test.ts`
  - `src/preload/ai/__test__/providerPluggability.smoke.test.ts`
- 全量门禁：
  - `pnpm lint:structure`
  - `pnpm lint`
  - `pnpm typecheck`
  - `CI=1 pnpm test`
