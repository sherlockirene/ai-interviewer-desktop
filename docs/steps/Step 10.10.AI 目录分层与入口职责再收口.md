# Step 10.10 — AI 目录分层与入口职责再收口（测试先行 / 小批次 / 结构优化）

## Overview
经过 10.9 的目录结构与文件职责收口，`src/lib/ai` 与 `src/preload/ai` 的整体形态已经明显改善：增长性 manifest 注册表已拆分，`OllamaProvider` 已按 IO / parse / 入口分层，流式结构化共享工具也已迁入独立主题目录。

当前剩余的问题不再是“单个文件过大”，而是“目录层级和入口职责还能更清晰”：

- `src/preload/ai/aiAPI.ts` 仍同时承载运行时调用入口与 provider 验证入口
- `src/preload/ai` 顶层仍平铺了一组基础设施文件，和 `request/usage/egress/stream` 并列时主题边界不够直观
- `src/lib/ai/providers` 中 OpenAI-compatible 共享 runner 已形成完整子主题，但仍平铺在顶层
- 生产结构已经分层，但测试目录还未随主题层级同步收口

Step 10.10 的目标是继续做一轮“目录分层与入口职责”的轻量优化：
- 不改变业务语义
- 不改 AI 主链路协议和状态机
- 只通过目录重组、 facade 拆分、命名聚类，让代码更易读、更清晰、更利于后续维护。

---

## Goal
- 让 `aiAPI.ts` 成为更薄的总入口，只负责装配 facade
- 将 `src/preload/ai` 顶层基础设施文件聚类到独立目录
- 将 OpenAI-compatible 共享 runner 形成独立子主题目录
- 让测试目录更贴近生产结构主题边界
- 保持对外入口稳定，避免无意义的大范围改 import

---

## Non-Goals
- 不改变 AI 请求语义
- 不改 provider 能力规划逻辑
- 不新增 provider
- 不改 `reserve -> authorize -> report -> settle/cancel` 闭环
- 不重做 renderer/store 结构
- 不整理 STT/OCR 目录

---

## Scope Boundaries
- 仅限 `ai-interviewer` 子仓
- 重点范围：
  - `src/preload/ai/aiAPI.ts`
  - `src/preload/ai/aiConfig.ts`
  - `src/preload/ai/aiErrorMapper.ts`
  - `src/preload/ai/aiProviderFactory.ts`
  - `src/preload/ai/providerRegistry.ts`
  - `src/preload/ai/providerRuntimeAdapters.ts`
  - `src/preload/ai/providerValidationRegistry.ts`
  - `src/preload/ai/providerValidationRegistry.shared.ts`
  - `src/preload/ai/providerValidationRegistry.manifest.ts`
  - `src/lib/ai/providers/openAiCompatibleRunner.ts`
  - `src/lib/ai/providers/openAiCompatibleRunner.*`
  - `src/lib/ai/providers/__test__/*`

---

## Core Principle（强约束）
1. **结构优化不得改业务行为**：仅允许目录分组、 facade 拆分、命名整理。
2. **测试先行**：每一批先锁行为，再迁移目录或入口职责。
3. **迁移即删旧**：同批删除被替代的旧入口或旧文件，不保留长期双轨。
4. **外部入口稳定优先**：尽量保持对外导入路径不变；若必须变更，限制在同主题最小范围。

---

## Step 10.10.1 — 拆分 `aiAPI` 为 runtime / validation facade
### Goal
- 让 `src/preload/ai/aiAPI.ts` 只保留总装配入口，减少职责混合。

### Implementation Plan
1. 先补测试：
   - `aiAPI.test.ts`
   - `aiAPI.stream.test.ts`
   保持当前行为不变
2. 新增 facade：
   - `src/preload/ai/aiRuntimeApi.ts`
   - `src/preload/ai/aiValidationApi.ts`
3. `aiAPI.ts` 改为：
   - 创建共享依赖（如 `requestState`）
   - 装配 runtime facade
   - 装配 validation facade
   - 合并并返回统一 API
4. 当批删除旧的内联 validation / runtime 实现分支。

### Acceptance
- `createAiAPI()` 对外接口不变
- `aiAPI.ts` 显著收瘦
- runtime 调用与 validation 逻辑边界更清楚

---

## Step 10.10.2 — 聚类 `preload/ai` 顶层基础设施到 `core/`
### Goal
- 让 `src/preload/ai` 顶层只保留入口和业务主题目录。

### Implementation Plan
1. 先补测试：
   - `providerRegistry.test.ts`
   - `providerValidationRegistry.test.ts`
   - `aiConfig.test.ts`
   - `aiProviderFactory.test.ts`
2. 新增目录：
   - `src/preload/ai/core/`
3. 迁入文件：
   - `aiConfig.ts`
   - `aiErrorMapper.ts`
   - `aiProviderFactory.ts`
   - `providerRegistry.ts`
   - `providerRuntimeAdapters.ts`
   - `providerValidationRegistry.ts`
   - `providerValidationRegistry.shared.ts`
   - `providerValidationRegistry.manifest.ts`
4. 更新导入并在同批删除旧位置。

### Acceptance
- `src/preload/ai` 顶层更聚焦于 `aiAPI.ts` 与业务主题目录
- 基础设施文件集中在 `core/`
- 不保留旧路径双轨

---

## Step 10.10.3 — 聚类 OpenAI-compatible shared runner 到独立子目录
### Goal
- 让 `src/lib/ai/providers` 顶层更聚焦于 provider 实现，OpenAI-compatible 家族共享实现有自己的主题目录。

### Implementation Plan
1. 先补测试：
   - `openAiCompatibleRunner.test.ts`
   - `openAiCompatibleRunner.request.test.ts`
   - `openAiCompatibleRunner.adapter.test.ts`
   - 相关 provider（`OpenAiProvider` / `AliyunProvider` / `VolcengineProvider`）测试保持通过
2. 新增目录：
   - `src/lib/ai/providers/openai-compatible/`
3. 迁入：
   - `openAiCompatibleRunner.ts`
   - `openAiCompatibleRunner.adapter.ts`
   - `openAiCompatibleRunner.request.ts`
   - `openAiCompatibleRunner.shared.ts`
   - `openAiCompatibleRunner.stream.ts`
   - `openAiCompatibleRunner.types.ts`
4. 更新导入并删除旧位置。

### Acceptance
- `providers/` 顶层更接近“provider 实现 + 少量共享入口”
- OpenAI-compatible 协议家族边界更直观

---

## Step 10.10.4 — 测试目录随主题结构轻量对齐
### Goal
- 让测试结构更贴近生产目录，降低定位成本。

### Implementation Plan
1. 先确认生产目录分层已经稳定
2. 按主题轻量整理测试（命名按实际调整）：
   - `src/lib/ai/providers/__test__/openai-compatible/`
   - `src/lib/ai/providers/__test__/stream/`
   - 其他 provider 测试保留在当前层级或按 provider 主题分组
3. 更新测试导入
4. 同批删除旧路径

### Acceptance
- 测试目录和生产结构主题基本对齐
- 查找某一主题的生产代码和测试更直接

---

## Step 10.10.5 — 审计收口与目录一致性复查
### Goal
- 对 10.10 的目录分层和入口职责优化做最终闭环验收。

### Implementation Plan
1. 复查：
   - `src/lib/ai`
   - `src/lib/ai/providers`
   - `src/preload/ai`
2. 确认：
   - 入口更薄
   - 主题目录更明确
   - 没有旧路径双轨残留
3. 将 10.10 实现审计写回文档。

### Acceptance
- 10.10 审计完成
- 目录分层、入口职责、文件命名与实际代码一致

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

## Final Checklist (Must print after Step 10.10)
- [x] `aiAPI.ts` 已成为更薄的总入口
- [x] `preload/ai` 顶层基础设施已聚类到独立目录
- [x] OpenAI-compatible shared runner 已聚类到独立子目录
- [x] 测试目录已按主题轻量对齐
- [x] 旧路径已删除，无兼容双轨残留
- [x] `pnpm lint:structure` 通过
- [x] `pnpm lint` 通过
- [x] `pnpm typecheck` 通过
- [x] `CI=1 pnpm test` 通过

---

## Implementation Audit

### Completed
1. `src/preload/ai/aiAPI.ts` 已收口为总装配入口；运行时调用与 provider 校验已拆到：
   - `src/preload/ai/aiRuntimeApi.ts`
   - `src/preload/ai/aiValidationApi.ts`
2. `src/preload/ai` 顶层基础设施已聚类到：
   - `src/preload/ai/core/aiConfig.ts`
   - `src/preload/ai/core/aiErrorMapper.ts`
   - `src/preload/ai/core/aiProviderFactory.ts`
   - `src/preload/ai/core/providerRegistry.ts`
   - `src/preload/ai/core/providerRuntimeAdapters.ts`
   - `src/preload/ai/core/providerValidationRegistry.ts`
   - `src/preload/ai/core/providerValidationRegistry.shared.ts`
   - `src/preload/ai/core/providerValidationRegistry.manifest.ts`
3. OpenAI-compatible shared runner 已聚类到：
   - `src/lib/ai/providers/openai-compatible/openAiCompatibleRunner.ts`
   - `src/lib/ai/providers/openai-compatible/openAiCompatibleRunner.adapter.ts`
   - `src/lib/ai/providers/openai-compatible/openAiCompatibleRunner.request.ts`
   - `src/lib/ai/providers/openai-compatible/openAiCompatibleRunner.shared.ts`
   - `src/lib/ai/providers/openai-compatible/openAiCompatibleRunner.stream.ts`
   - `src/lib/ai/providers/openai-compatible/openAiCompatibleRunner.types.ts`
4. 测试目录已按主题轻量对齐：
   - `src/lib/ai/providers/__test__/openai-compatible/`
   - `src/lib/ai/providers/__test__/stream/`
5. 旧路径已删除；未保留兼容 re-export 双轨。

### Validation Evidence
1. 每批都按步骤执行：
   - 先跑定向测试
   - 再跑 `pnpm lint:structure`
   - 再跑 `pnpm lint`
   - 再跑 `pnpm typecheck`
   - 再跑 `CI=1 pnpm test`
2. 关键提交：
   - `77d323a` 拆分 `aiAPI` facade
   - `9ec1a4f` 聚类 `preload/ai/core`
   - `b6fe14a` 聚类 OpenAI-compatible 协议目录
   - `bde148a` 对齐测试主题目录

### Residual Notes
1. `src/preload/ai/aiValidation.ts` 仍位于顶层，因其属于 validation 通用原语，不属于 registry/config/factory 基础设施集合，当前保留在顶层是有意选择。
2. `src/lib/ai/providers/providerCapabilityPlanner.ts` 仍位于 `providers/` 顶层，因它横跨多个 provider 家族，不适合并入 `openai-compatible/` 或 `stream/`。
