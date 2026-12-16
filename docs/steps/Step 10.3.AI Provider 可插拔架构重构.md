# Step 10.3 — AI Provider 可插拔架构重构（Registry 驱动 / 请求装配收敛 / 流式策略分层）

## Overview
本步骤聚焦 AI 请求链路与 Provider 架构重构，目标是把当前“多处硬编码”的 provider 逻辑收敛为注册驱动（registry-driven）模型：新增 provider 时，不再需要跨 preload/renderer/store 多点改动，而是通过统一注册项接入运行时工厂、验证适配器、请求装配策略、错误映射与 fallback 策略。

重构完成后，AI 主链路将保持 `reserve -> authorize -> provider call -> report -> settle/cancel` 不变，但 provider 选择、请求构造、流式回退与错误语义全部由 registry 策略决定，减少语义漂移与维护成本。

---

## Goal
- Provider 新增成本从“多文件硬编码修改”降到“新增 provider 实现 + 注册配置”
- Prompt/Message 装配单一来源，避免多层重复注入
- 流式回退策略 provider 化，避免一次点击双请求等冗余行为
- 配置模型 schema 化，兼容现有数据迁移且不回流敏感字段
- 验证流程抽象为 adapter，UI 列表改为 registry 渲染
- 全链路可测试、可观测、可验收

---

## Non-Goals
- 不改现有控制面结算协议（`reserve/authorize/report/settle` contract）
- 不在本步骤引入新的商业计费语义
- 不强制一次性接入所有候选 provider（先确保架构可插拔，再逐个接入）
- 不放宽敏感信息持久化约束（BYOK 明文仍禁止进入 settings persist）

---

## Step 10.3.1 — 现状行为冻结（回归护栏先行）
### Overview
在重构前先锁定关键行为，避免“重构后功能漂移但测试未发现”。

### Goal
- 建立请求编排、流式回退、prompt 构造的回归基线
- 明确当前行为中的已知缺陷（如双请求）并可被测试观测

### Implementation Plan
1. 增加 preload 请求编排测试：覆盖 `byok/server`、`reserve/authorize/report/settle` 顺序与调用次数。
2. 增加流式回退矩阵测试：覆盖 401/403/429/5xx/网络错误/Abort。
3. 增加 prompt 构造 golden 测试：同输入下最终 payload 可比对。
4. 输出回归基线日志键：`ai.pipeline.phase`、`provider`、`mode`、`fallbackUsed`。

### Test Acceptance
- `pnpm lint:structure` 通过
- `pnpm lint` 通过
- `pnpm typecheck` 通过
- `CI=1 pnpm test` 通过
- 新增测试可稳定复现“流式失败导致 fallback 再请求”的现状

### Observability
- 关键日志字段：`requestId`, `providerId`, `providerSource`, `phase`, `attempt`
- 可观测目标：单次用户请求在日志中可追踪完整生命周期

---

## Step 10.3.2 — Provider Registry 骨架落地（保持行为不变）
### Overview
新增统一 provider 注册表，先把现有 openai/ollama 接入，不改变外部行为。

### Goal
- 通过 registry 统一管理 provider 元信息与执行策略入口
- 移除核心执行路径中的 provider 分支扩散

### Implementation Plan
1. 定义 `ProviderRegistryItem`：
   - `providerId`
   - `runtimeFactory`
   - `validationAdapter`
   - `requestPolicy`
   - `fallbackPolicy`
   - `errorMapper`
   - `capabilities`（stream/server/byok/domain）
2. 新建 registry 入口与查询 API（含 provider 缺失错误）。
3. 将 openai/ollama 注册到 registry。
4. 让 `aiProviderFactory` 改为从 registry 解析实例。

### Test Acceptance
- registry 查找/缺失/重复注册测试通过
- openai/ollama 创建路径与重构前等价
- 全量门禁通过

### Observability
- 启动日志输出 `registryProviders`（仅 providerId 列表）
- 请求日志输出 `registryProviderResolved=true/false`

---

## Step 10.3.3 — 请求装配单一化（Prompt/Message 单源）
### Overview
把 prompt/messages 装配收敛到单入口，provider 仅消费标准化请求包，不再二次注入系统提示。

### Goal
- 彻底消除 prompt 在 service/provider 两层重复拼接
- 统一不同 provider 的请求装配语义

### Implementation Plan
1. 定义 `AiRequestEnvelope`（包含 normalized messages/system/user/context）。
2. 在 `AiService` 生成 envelope，provider 只负责协议映射。
3. 清理 provider 内部重复注入 `JSON_SYSTEM_PROMPT` 的逻辑。
4. 保留兼容层，确保外部 API 不破坏。

### Test Acceptance
- 相同输入下，请求语义与预期一致（无重复 system 指令）
- golden test 通过（对比 payload 结构）
- 全量门禁通过

### Observability
- 日志新增：`systemPromptHash`, `systemInstructionCount`, `messageCount`
- 验收观测：`systemInstructionCount` 应为 1

---

## Step 10.3.4 — 流式回退策略分层（按 provider + error 码决策）
### Overview
将“stream 失败统一 fallback”改为策略化决策，避免无意义二次请求。

### Goal
- 对确定性失败（401/403/429/quota）禁用 fallback
- 对可恢复流式解析错误保留按策略 fallback

### Implementation Plan
1. 定义 `FallbackPolicy`：
   - `never`
   - `stream_to_oneshot_on_parse_only`
   - `stream_to_oneshot_on_retryable_transport`
2. 在 registry 为 openai/ollama 配置默认策略。
3. 将 `AiService.executeWithStreamingFallback` 改为读取 policy。
4. 错误分类从 status/code 扩展到 provider payload（如 `insufficient_quota`）。

### Test Acceptance
- 错误矩阵测试：401/403/429/quota 不触发 fallback 二次请求
- transport/parse 场景按策略执行
- 全量门禁通过

### Observability
- 日志新增：`fallbackDecision`, `fallbackReason`, `attemptCount`
- 验收观测：quota 场景 `attemptCount=1`

---

## Step 10.3.5 — 配置模型 schema 化（去 provider 专属字段扩散）
### Overview
将 `openAi* / ollama*` 等专属字段逐步迁移为 provider-keyed 配置结构。

### Goal
- 新 provider 不再要求新增一组 store 字段
- 配置读取与默认值由 provider schema 决定

### Implementation Plan
1. 新增 `providerConfigs[providerId]` 结构与 schema。
2. 为 openai/ollama 提供迁移适配（旧字段 -> 新结构）。
3. `aiConfig` 改为从 schema 读取默认值与覆盖值。
4. 严格保持敏感字段不进入 persisted settings（仅保留非敏感引用）。

### Test Acceptance
- migration 单测：旧快照迁移正确
- 读写单测：byok/server 下解析一致
- 全量门禁通过

### Observability
- 日志打印 `providerConfigs.keys`（不含密钥）
- 迁移日志打印 `configMigrationApplied=true/false`

---

## Step 10.3.6 — 验证流程 Adapter 化（validate/list-models 解耦）
### Overview
将验证逻辑抽象为 provider adapter，替代 `if providerId === ...` 分支。

### Goal
- 新 provider 通过实现 adapter 即可接入验证 UI
- 验证结果、模型列表、错误映射语义统一

### Implementation Plan
1. 定义 `ProviderValidationAdapter` 接口：`validate`, `listModels`（可选）。
2. openai/ollama 迁移到 adapter 实现。
3. settings validation runner 改为调用 registry adapter。
4. 清理旧分支逻辑。

### Test Acceptance
- adapter 合约测试通过
- settings 验证状态机（idle/validating/available/error）不回归
- 全量门禁通过

### Observability
- 日志统一键：`provider.validation.start/ok/fail`
- 验收观测：不同 provider 验证路径日志结构一致

---

## Step 10.3.7 — Settings 卡片 registry 渲染（UI 动作语义统一）
### Overview
将 provider 卡片渲染与动作（select/remove/source 切换）统一为策略函数，避免 UI 层硬编码 provider。

### Goal
- provider 列表、输入项、标签、按钮行为由 metadata + policy 决定
- server-only/byok-only/dual-source 语义在所有 domain 一致

### Implementation Plan
1. 定义 `ProviderCardPolicyResolver`。
2. `providerListBuilder` 改为 registry 驱动（不再仅 openai）。
3. 统一 remove/select/source 规则，复用到 text/embedding/stt/ocr。
4. 清理旧卡片分支代码。

### Test Acceptance
- 组件测试覆盖三态：byok-only/server-only/dual-source
- domain 一致性测试：text/embedding/stt/ocr 行为一致
- story 覆盖三态 + 错误态
- 全量门禁通过

### Observability
- UI 行为日志：`domain`, `providerId`, `source`, `action`, `result`

---

## Step 10.3.8 — 插拔能力验收（最小新增 provider 演示）
### Overview
通过接入一个最小 provider（可 mock）验证“新增 provider 不改核心流程”的目标达成。

### Goal
- 用真实改造结果证明架构可插拔

### Implementation Plan
1. 新增最小 provider 包（runtime + validation adapter + metadata）。
2. 仅改 registry 注册，不改核心 orchestrator 分支。
3. 跑端到端 smoke：验证、选择、请求、错误映射。

### Test Acceptance
- 新 provider 接入测试通过
- 变更 diff 不包含核心执行器的 provider 分支新增
- 全量门禁通过

### Observability
- 启动日志出现新 providerId
- 请求日志可完整追踪新 provider 生命周期

---

## Step 10.3.9 — 冗余清理与结构守卫
### Overview
在功能稳定后清理遗留分支，并加入结构守卫防止回潮。

### Goal
- 删除旧硬编码路径
- 增加结构 lint 守卫，约束核心层不得新增 provider-specific 分支

### Implementation Plan
1. 删除废弃 helper/分支/旧字段桥接代码（保留必要迁移层）。
2. 更新 `lint:structure` 规则，限制核心路径中的 provider switch。
3. 补回归测试，确认清理后无行为退化。

### Test Acceptance
- dead-path 清理后全量门禁通过
- 结构检查可阻止新增硬编码分支

### Observability
- CI 产物包含 registry contract check 结果

---

## Implementation Audit (2026-02-23)
- `10.3.1` 回归护栏已补齐：请求编排、fallback、prompt golden、观测键测试均已覆盖。
- `10.3.2` runtime registry 已接管 provider 工厂与策略入口，核心执行链路不再直接 new provider。
- `10.3.3` 引入 `AiRequestEnvelope`，`AiService` 单源生成请求包并补齐 `systemInstructionCount/messageCount` 观测字段。
- `10.3.4` fallback 决策已 provider 化，401/403/429/quota 与 transport 场景按策略生效。
- `10.3.5` `providerConfigs` schema 读取已落地，`aiConfig` 运行时解析改为映射式并保留旧字段迁移兼容。
- `10.3.6` 验证流程已 adapter 化（validate/listModels/validateModel），settings runner 接入统一入口。
- `10.3.7` settings provider 卡片与策略函数已统一，行为测试与 story 覆盖已补齐。
- `10.3.8` 最小新增 provider 演示已完成（claude），通过 registry 接入路径验证可插拔性。
- `10.3.9` 冗余路径已清理并补结构守卫，防止核心路径回潮硬编码分支。

### Audit Addendum (2026-02-23, closure pass)
- `validation-core`：`useProviderValidation` 的 runtime config 解析、BYOK secret payload、server catalog 同步已改为 providerId 映射驱动；单 provider 专属处理下沉到 policy registry。
- `byok-summary`：`useByokKeysSummary` 删除固定 provider 数组，改为由 `providerDomainRegistry` 派生 provider 集合并动态构建空状态。
- `settings-form`：BYOK Add 字段的 label/value/change 路由已迁移到 `byokAddProviderRegistry` 字段绑定配置，`SettingsProviderSection` 不再基于 `byokAddProvider` 写分支。
- `structure-guard`：新增防回潮规则，限制 settings validation/BYOK summary/BYOK form 出现 provider 字面量分支与旧式 runtimeConfig 点访问。
- 全量门禁复验：`pnpm lint:structure`、`pnpm lint`、`pnpm typecheck`、`CI=1 pnpm test` 全通过。

## Final Checklist (Must print after finishing Step 10.3)
- [x] 已完成 Step 10.3.1 ~ 10.3.9
- [x] AI 请求链路仍满足 `reserve -> authorize -> provider -> report -> settle/cancel`
- [x] 新增 provider 接入不需要改核心执行器分支
- [x] Prompt 装配单源，无重复 system 注入
- [x] 401/403/429/quota 场景无二次 fallback 请求
- [x] 敏感字段未回流 settings persist
- [x] `pnpm lint:structure` 通过
- [x] `pnpm lint` 通过
- [x] `pnpm typecheck` 通过
- [x] `CI=1 pnpm test` 通过
