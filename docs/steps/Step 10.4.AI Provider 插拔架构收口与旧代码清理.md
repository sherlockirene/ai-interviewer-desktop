# Step 10.4 — AI Provider 插拔架构收口与旧代码清理（Manifest 单入口 / 双轨禁止 / 强制删旧）

## Overview
Step 10.3 已完成“可插拔架构”的主体重构，但实际接入新 provider（如 aliyun）时仍出现大范围改动与多处硬编码扩散。Step 10.4 的目标是把“可插拔”从“部分可插拔”收口为“工程上可持续的强约束可插拔”：

- provider 元信息唯一入口（manifest）
- 核心链路禁止 provider 分支扩散
- 新功能迁移与旧代码删除同步执行（不保留双轨）
- 通过结构守卫与测试守卫防止回潮

本步骤是收口步骤：不是新增功能优先，而是稳定边界、删除冗余、降低后续维护成本。

---

## Goal
- 新增 provider 的改动面收敛到：`provider 实现 + manifest + 注册`。
- preload/renderer/store 不再出现新增 provider 触发的大规模连锁改动。
- 彻底删除历史硬编码路径，禁止“新旧并行”双轨。
- 通过 lint:structure + contract tests 确保后续不会回潮。

---

## Non-Goals
- 不改变现有控制面结算协议（`reserve -> authorize -> report -> settle/cancel`）。
- 不在本步骤引入新的业务计费规则。
- 不重写非 provider 相关模块（如 STT 主流程、Memory 栈）。
- 不在本步骤做 UI 视觉重设计。

---

## Scope Boundaries
- 仅限 `ai-interviewer` 子仓。
- 仅处理 AI provider 架构相关路径：
  - `src/preload/ai/**`
  - `src/lib/ai/providers/**`
  - `src/renderer/features/settings/**`（provider 相关）
  - `src/shared/ai/**`、`src/shared/secrets/**`（provider 元数据相关）

---

## Core Principle（强约束）
1. **Manifest 单入口**：provider 元信息（能力、默认配置、验证、请求策略、错误映射、UI 字段）只能在 manifest 定义。
2. **迁移即删旧**：每完成一个模块迁移，必须在同一批次删除旧路径；禁止保留“兼容双轨”。
3. **核心层禁字面量**：执行器/编排器/通用 hooks 中禁止 `providerId === 'openai'` 这类分支。
4. **验证先于重构**：先补行为测试，再做删改，最后全量门禁。

---

## Step 10.4.1 — Provider Manifest 统一建模（唯一真相源）
### Overview
建立 provider manifest contract，统一承载 runtime/validation/request/ui/secrets 元信息。

### Goal
- 所有 provider 元数据统一放入 `shared provider manifest`。
- registry、validation、settings 渲染从 manifest 派生，不再各自维护硬编码映射。

### Implementation Plan
1. 定义 `ProviderManifest`（建议 `src/shared/providers/types.ts`）：
   - `id`
   - `domains`（ai/embedding/stt/ocr）
   - `sourceCapabilities`（byok/server）
   - `runtimeDefaults`（baseUrl/model）
   - `secretFields`（异构凭据结构）
   - `requestPolicy`（endpoint/response_format/stream 支持）
   - `validationAdapter`（validate/listModels/validateModel）
   - `errorMapper`
   - `fallbackPolicy`
   - `ui`（displayName/field schema）
2. 新建 provider manifests：`openai/ollama/aliyun/claude`。
3. 新建统一注册入口：`src/shared/providers/index.ts`（唯一 provider 列表）。

### Test Acceptance
- manifest contract test：每个 provider 必填字段完整。
- registry bootstrap test：重复 id 会失败。
- 全量门禁通过。

### Observability
- 启动日志输出：`provider.manifest.loaded`（仅 id/domains，不含敏感字段）。

---

## Step 10.4.2 — Preload 执行链路完全 manifest 化（删旧分支）
### Overview
将 runtime provider 创建、请求组装、错误映射、fallback 决策全部改为 manifest 派生。

### Goal
- `aiGenerateAnswerExecution` 不再依赖 provider-specific 分支。
- `providerRegistry.ts` 从手写 entry 转为 manifest 构建。

### Implementation Plan
1. 以 manifest 生成 runtime registry。
2. 把 `resolveRequestTarget/validateConfigForSource/mapError/fallbackPolicy` 统一改成 manifest policy 调用。
3. 删除旧的 provider-specific helper 分支（含过期 fallback 逻辑）。
4. 保留 provider 协议实现文件（`lib/ai/providers/*.ts`）作为 runtime adapter。

### Test Acceptance
- 请求执行矩阵：byok/server + stream/non-stream + 失败分类。
- 保证 401/403/429/quota 不触发二次 fallback。
- 全量门禁通过。

### Observability
- `ai.pipeline.phase` 新增字段：`manifestProviderResolved=true`。

---

## Step 10.4.3 — 验证与模型列表 adapter 收口（删 validate 硬编码）
### Overview
验证逻辑改为 manifest adapter，删掉 `validateOpenAi/validateAliyun/...` 在 orchestrator/hook 层的散落调用。

### Goal
- settings 验证 runner 只认识 providerId，不认识具体 provider 实现。
- listModels/validateModel 可选能力由 manifest 声明。

### Implementation Plan
1. `providerValidationRegistry` 改为 manifest 驱动。
2. `useProviderValidation` / `validateRunner` 删除 provider-specific 条件分支。
3. 模型列表必须遵循统一返回结构（含 empty list 错误语义）。
4. 删除冗余 validate helper（仅保留 manifest adapter 需要的最小实现）。

### Test Acceptance
- adapter contract test：`validate/listModels/validateModel` 行为一致。
- settings 状态机 test：idle/validating/available/error 无回归。
- 全量门禁通过。

---

## Step 10.4.4 — Settings UI 与 BYOK 表单完全 registry 驱动（删 UI 硬编码）
### Overview
把 provider 卡片、字段渲染、BYOK 添加表单、source 标签/动作语义全部改为 manifest + policy 生成。

### Goal
- Settings 组件不再硬编码 `openai/ollama/aliyun` 输入项。
- “新增 provider” 不再需要修改多处 props/types/story fixtures。

### Implementation Plan
1. provider card schema 从 manifest 生成：
   - 标签（BYOK/Server）
   - 字段（baseUrl/key/secretId...）
   - 操作（select/remove/source 切换）
2. 将 BYOK add registry 与 validation UI registry 合并为 manifest view adapter。
3. 清理旧 props（如 `onByokAddAliyunBaseUrlChange` 这类 provider 专属入口）。
4. 删除 UI 旧分支与重复 mapper。

### Test Acceptance
- 组件测试：byok-only/server-only/dual-source 三态一致。
- domain 一致性：text/embedding/stt/ocr 同规则。
- story：四域每域至少三态 + error 态。
- 全量门禁通过。

---

## Step 10.4.5 — Settings Store 与类型收口（去全局强绑定 Record）
### Overview
将 `Record<AiProviderId, ...>` 强耦合改为“catalog 驱动 + partial record”，避免新增 provider 改大量 fixture。

### Goal
- 新增 provider 不要求修改几十个测试默认对象。
- store 初始化由 provider catalog 动态生成。

### Implementation Plan
1. 引入 `buildProviderStateFromCatalog(catalog)` 工厂。
2. 将强绑定 `Record<AiProviderId, T>` 替换为：
   - `Partial<Record<ProviderId, T>>` + runtime ensure。
3. 测试夹具改为 builder（禁止手写巨型对象）。
4. 删除 legacy 字段桥接残留（确认迁移后无消费者）。

### Test Acceptance
- store migration tests 全通过。
- provider fixture builder 覆盖新增 provider 自动生效。
- 全量门禁通过。

---

## Step 10.4.6 — 旧代码删除批次（强制执行，不留双轨）
### Overview
将旧路径按批次删除，确保每批都可验证回归并可回滚。

### Goal
- 彻底移除冗余 provider 硬编码与过渡桥接。

### Implementation Plan
1. 生成删除清单（按 `保留/迁移/删除` 三类标注）。
2. 每批迁移后立即删除旧代码并提交。
3. 删除批次建议顺序：
   - 批次 A：旧 validation helper 分支
   - 批次 B：旧 settings provider form 分支
   - 批次 C：旧 store legacy provider 字段桥接
   - 批次 D：旧 registry compatibility wrapper
4. 每批次必须附：
   - 删除文件列表
   - 替换入口映射
   - 回归结果

### Test Acceptance
- 每批次都通过 `lint:structure/lint/typecheck/test`。
- 全批次完成后无 dead import、无未引用旧模块。

---

## Step 10.4.7 — 结构守卫与防回潮
### Overview
通过结构 lint 规则把“禁止硬编码”变成机器可执行约束。

### Goal
- 防止后续新增 provider 时再次出现核心层分支扩散。

### Implementation Plan
1. 新增结构规则：
   - 禁止在核心路径出现 provider 字面量分支：
     - `src/preload/ai/request/**`
     - `src/renderer/features/settings/hooks/**`
     - `src/renderer/store/settings/**`
2. 白名单路径仅允许：
   - `src/shared/providers/**`
   - `src/lib/ai/providers/**`（协议实现）
   - provider 专属测试数据。
3. 加 contract-lint：manifest 缺字段直接失败。

### Test Acceptance
- 故意注入 provider 字面量分支可被 lint:structure 拦截。
- CI 执行结果包含 guardrail 报告。

---

## 验收矩阵（跨步骤统一）
1. 新增一个 mock provider，仅改：provider 实现 + manifest + index 注册。
2. 不修改核心执行器、settings orchestrator、store 结构代码。
3. 验证通过以下路径：
   - Settings 验证成功
   - 模型列表可见
   - 选择 provider + 模型后请求成功
   - 错误映射与日志结构正确
4. 全量门禁：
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
1. 风险：一次删太多导致行为退化。
   - 对策：每批小步、每批全量门禁、每批独立提交。
2. 风险：测试夹具改造面过大。
   - 对策：先引入 fixture builder，再迁移测试。
3. 风险：UI 与 store 迁移阶段状态不一致。
   - 对策：先 contract test，后组件 test，最后 e2e smoke。

---

## Final Checklist (Must print after Step 10.4)
- [x] provider manifest 成为唯一元信息入口
- [x] 核心执行链无 provider-specific 分支
- [x] settings/store 无 provider 硬编码扩散
- [x] 旧路径已删除且无双轨残留
- [x] 结构守卫可拦截回潮
- [x] `pnpm lint:structure` 通过
- [x] `pnpm lint` 通过
- [x] `pnpm typecheck` 通过
- [x] `CI=1 pnpm test` 通过

---

## Implementation Audit (2026-02-28)

### 审计结论
Step 10.4 已完成。

当前新增一个“标准形态 provider（复用现有 OpenAI-compatible 或已存在 validation/modelResolver 策略）”的改动面已收敛到：

- provider 实现（`src/lib/ai/providers/**`）
- provider manifest（`src/shared/providers/**`）
- runtime adapter 注册（`src/preload/ai/providerRuntimeAdapters.ts`）

不再需要修改核心执行器、settings orchestrator、store 结构代码。

### 关键收口结果
1. provider 元信息唯一入口
   - `src/shared/providers/types.ts`
   - `src/shared/providers/manifests.ts`
   - `src/shared/providers/index.ts`
2. preload runtime registry 已收口为通用工厂 + 单一 adapter 注册入口
   - `src/preload/ai/providerRegistry.ts`
   - `src/preload/ai/providerRuntimeAdapters.ts`
3. preload validation registry 已收口为通用工厂 + manifest 派生逻辑
   - `src/preload/ai/providerValidationRegistry.ts`
   - `src/preload/ai/providerValidationRegistry.shared.ts`
   - `src/preload/ai/providerValidationRegistry.manifest.ts`
4. settings UI registry 已收口为共享工厂 / validation / BYOK 三层
   - `src/renderer/features/settings/model/settingsProviderUiRegistry.ts`
   - `src/renderer/features/settings/model/settingsProviderUiRegistry.shared.ts`
   - `src/renderer/features/settings/model/settingsProviderUiRegistry.validation.ts`
   - `src/renderer/features/settings/model/settingsProviderUiRegistry.byok.ts`
5. settings/store 主链路已去除 provider 专属旧字段与 setter
   - 运行时改为以 `providerConfigs`、`selectedModelByDomain`、`providerAvailableModels` 为准
6. 结构守卫已生效
   - `structure-check.ts`
   - `scripts/lint-manifest-contract.ts`

### 测试与验收证据
1. mock provider 守卫测试
   - `src/preload/ai/__test__/providerRegistry.test.ts`
   - `src/renderer/features/settings/model/__test__/settingsProviderUiRegistry.test.ts`
2. profile/source 回归测试
   - `src/renderer/features/settings/hooks/core/orchestrator/__test__/settingsCore.byokSync.test.tsx`
3. BYOK UI 回归测试
   - `src/renderer/features/settings/ui/SettingsPage/__test__/SettingsProviderSection.test.tsx`
4. 全量门禁
   - `pnpm lint:structure`
   - `pnpm lint`
   - `pnpm typecheck`
   - `CI=1 pnpm test`

### 非阻塞说明（不属于 Step 10.4 未完成项）
以下残留 provider 条件判断不属于本步骤的“AI provider 插拔架构主链路”阻塞：

- `src/main/secrets/byokSecretsMaskFns.ts`
  - 凭据脱敏展示策略（provider-specific mask）
- `src/renderer/application/flows/stt/sttFlow.ts`
  - STT 业务流程内的 provider 逻辑

它们不影响 Step 10.4 的验收矩阵，也不再要求新增 AI provider 时修改核心执行器 / settings 编排 / store 结构。
