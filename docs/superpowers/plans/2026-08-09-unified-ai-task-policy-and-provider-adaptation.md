# AI 任务策略与 Provider 适配统一实施计划

> **面向 AI 代理的工作者：** 实施时严格使用 TDD；测试必须串行运行。每完成一个可独立回滚的功能即提交，不启动桌面程序或自行截图。

**目标：** 在现有统一 AI 请求主干和可插拔 Provider 架构上，补齐任务级上下文预算、Provider 能力翻译、JSON Schema 降级以及九类非实时任务迁移。

**架构：** `AiTaskSpec` 继续定义业务请求，公共策略层解析任务、模型和用户配置，Provider Adapter 只翻译协议差异。上下文选择由各 TaskSpec 决定，公共层只提供预算工具；所有结构化响应继续经过公共恢复解析和业务解释器。

**技术栈：** TypeScript、Electron、Zustand、Vitest、Provider Manifest、现有 AI request lifecycle。

**设计依据：** [AI 任务策略与 Provider 适配统一设计](../specs/2026-08-09-unified-ai-task-policy-and-provider-adaptation-design.md)

---

## 变更边界

主要修改区域：

- `src/lib/ai/types.ts`：扩展通用资源策略和任务配置类型。
- `src/shared/auth/types.ts`：扩展模型级上下文和结构化输出能力。
- `src/shared/providers/types.ts`、`src/shared/providers/manifests/*`：扩展 Provider 默认能力。
- `src/lib/ai/providers/providerCapabilityPlanner.ts`：统一能力解析和旧字段兼容。
- `src/lib/ai/context/`：提供无业务语义的 token 预算工具。
- `src/preload/ai/request/`：解析当前 Provider、模型和任务的最终执行策略。
- `src/lib/ai/providers/*`：把通用策略翻译成各 Provider 请求格式。
- `src/lib/ai/taskSpecs/*`：分别定义任务 Schema 和任务自己的上下文选择规则。
- `src/renderer/store/settings/*`、`src/renderer/features/settings/*`：持久化并展示任务预算设置。

明确不修改：

- 实时 `interview-answer` 的流式、并发和首 token 主路径。
- control-plane 的 reserve、authorize、report、settle、cancel 语义。
- 复盘、评分和计划的业务结果结构与现有 UI。

---

### 任务 1：扩展 Provider 与模型能力契约

**文件：**

- 修改：`src/shared/providers/types.ts`
- 修改：`src/shared/providers/manifests/*Manifest.ts`
- 修改：`src/shared/auth/types.ts`
- 修改：`src/preload/auth/authProviderCatalogParser.ts`
- 修改：`src/lib/ai/providers/providerCapabilityPlanner.ts`
- 测试：`src/shared/providers/__test__/manifest-contract.test.ts`
- 测试：`src/lib/ai/providers/__test__/providerCapabilityPlanner.test.ts`
- 测试：`src/preload/auth/__test__/authProviderCatalog.test.ts`

- [ ] **红测：能力计划兼容旧 Provider 声明**

  增加测试证明：已有 `prefersJsonObjectResponse: true` 且没有新字段时解析为
  `json_object`；没有任何声明时解析为 `prompt_only`；模型能力可以覆盖 Provider 默认值。

- [ ] **运行目标测试并确认因新能力缺失而失败**

  ```bash
  pnpm vitest --run src/shared/providers/__test__/manifest-contract.test.ts src/lib/ai/providers/__test__/providerCapabilityPlanner.test.ts src/preload/auth/__test__/authProviderCatalog.test.ts --maxWorkers=1 --no-file-parallelism
  ```

- [ ] **最小实现能力字段、Catalog 解析和 CapabilityPlan 合并**

  所有新增公共字段及参数必须有中文注释。能力缺失采用保守默认值，不按 Provider ID
  在公共层硬编码行为。

- [ ] **串行运行目标测试至绿色并提交**

  提交信息：`feat(ai): 扩展Provider结构化输出能力`

---

### 任务 2：建立任务资源配置和最终策略解析

**文件：**

- 修改：`src/lib/ai/types.ts`
- 修改：`src/renderer/store/settings/settingsStoreDefaults.ts`
- 修改：`src/renderer/store/settings/settingsStoreDefaults.migration.ts`
- 修改：`src/renderer/store/settings/settingsStorePersist.ts`
- 修改：`src/renderer/store/settings/settingsStore.types.ts`
- 修改：`src/renderer/store/settings/actions/aiSettingsActions.ts`
- 创建：`src/preload/ai/request/aiTaskExecutionPolicyResolver.ts`
- 测试：`src/renderer/store/settings/__test__/aiTaskResourceConfig.test.ts`
- 测试：`src/preload/ai/request/__test__/aiTaskExecutionPolicyResolver.test.ts`

- [ ] **红测：自动、自定义和非法预算的解析行为**

  覆盖当前 Provider、任务模型覆盖、模型窗口、输出预留、旧设置迁移和未知模型能力。
  `interview-answer` 不读取后台任务自定义预算。

- [ ] **运行目标测试并确认失败原因是策略尚不存在**

  ```bash
  pnpm vitest --run src/renderer/store/settings/__test__/aiTaskResourceConfig.test.ts src/preload/ai/request/__test__/aiTaskExecutionPolicyResolver.test.ts --maxWorkers=1 --no-file-parallelism
  ```

- [ ] **最小实现并接入现有设置快照**

  复用 `aiTaskModelConfig` 的任务枚举和持久化模式；资源配置按 Provider、模型和任务解析，
  旧设置缺失时等价于 `自动`。不得创建第二套 Provider 路由。

- [ ] **串行运行目标测试至绿色并提交**

  提交信息：`feat(ai): 增加任务资源策略解析`

---

### 任务 3：提供公共预算工具和 TaskSpec 选择边界

**文件：**

- 创建：`src/lib/ai/context/aiContextBudget.ts`
- 创建：`src/lib/ai/context/aiTaskContextPolicy.ts`
- 修改：`src/lib/ai/taskSpecs/AiTaskSpec.ts`
- 修改：`src/renderer/application/flows/ai/executeAiTask.ts`
- 测试：`src/lib/ai/context/__test__/aiContextBudget.test.ts`
- 测试：`src/renderer/application/flows/ai/__test__/executeAiTask.test.ts`

- [ ] **红测：公共层只按任务提供的排序选择完整条目**

  覆盖 token 估算、相同预算的确定性结果、原子条目不被截断、任务排序不同得到不同结果、
  核心输入超出预算时返回稳定错误。

- [ ] **运行目标测试并确认失败**

  ```bash
  pnpm vitest --run src/lib/ai/context/__test__/aiContextBudget.test.ts src/renderer/application/flows/ai/__test__/executeAiTask.test.ts --maxWorkers=1 --no-file-parallelism
  ```

- [ ] **最小实现公共工具和可选 TaskSpec 上下文策略钩子**

  公共层不得出现“简历优先”“聚合优先”等业务规则，不得直接截断序列化后的 JSON。
  所有关键结构和回调参数必须有中文注释。

- [ ] **串行运行目标测试至绿色并提交**

  提交信息：`feat(ai): 增加任务上下文预算工具`

---

### 任务 4：统一 Schema 能力协商、Prompt fallback 和 Adapter 翻译

**文件：**

- 创建：`src/lib/ai/structuredOutput/renderJsonSchemaInstruction.ts`
- 修改：`src/lib/ai/aiRequestEnvelope.ts`
- 修改：`src/lib/ai/providers/ollama/ollamaChatRequest.ts`
- 修改：`src/lib/ai/providers/openai-compatible/openAiCompatibleRunner.request.ts`
- 修改：`src/lib/ai/providers/dashscope/buildDashScopeRequest.ts`
- 修改：`src/lib/ai/providers/AnthropicProvider.ts`
- 修改：相关 Provider 请求类型文件
- 测试：`src/lib/ai/structuredOutput/__test__/renderJsonSchemaInstruction.test.ts`
- 测试：现有 Ollama、OpenAI-compatible、DashScope、Anthropic Provider 请求测试

- [ ] **红测：三级结构化输出模式和兼容降级**

  证明 `json_schema` 发送原生 Schema，`json_object` 发送 JSON 模式并注入公共结构说明，
  `prompt_only` 只注入结构说明；不支持的 Provider 不收到伪参数。

- [ ] **运行各 Provider 目标测试并确认失败**

  ```bash
  pnpm vitest --run src/lib/ai/structuredOutput/__test__/renderJsonSchemaInstruction.test.ts src/lib/ai/providers/ollama/__test__/ollamaChatRequest.test.ts src/lib/ai/providers/__test__/openai-compatible/openAiCompatibleRunner.request.test.ts src/lib/ai/providers/dashscope/__tests__/buildDashScopeRequest.test.ts src/lib/ai/providers/__test__/AnthropicProvider.test.ts --maxWorkers=1 --no-file-parallelism
  ```

- [ ] **最小实现公共 Schema 指令和薄 Adapter 翻译**

  Schema-to-Prompt 逻辑只能存在一份。Provider 明确拒绝结构化参数时最多协议级降级一次；
  模型已生成但内容不完整时不得自动再次调用 AI。

- [ ] **串行运行目标测试至绿色并提交**

  提交信息：`feat(ai): 统一Schema适配与降级`

---

### 任务 5：以单卡复盘完成端到端基线

**文件：**

- 修改：`src/lib/ai/taskSpecs/replayReviewTaskSpecs.ts`
- 修改：`src/renderer/application/domain/replay/review/ReplayReviewAiExecutor.ts`
- 测试：`src/lib/ai/__test__/replayReviewTaskSpecs.test.ts`
- 测试：`src/renderer/application/domain/replay/review/__test__/ReplayReviewAiExecutor.test.ts`
- 测试：`src/lib/ai/structuredOutput/__test__/structuredOutputAdoption.test.ts`

- [ ] **红测：单卡 Schema、预算与弱模型恢复协同工作**

  TaskSpec 必须自行声明单卡输入保留规则。测试完整返回、字段缺失、畸形嵌套、
  Provider 降级和预算不足，不改变现有完整度含义。

- [ ] **运行目标测试确认红灯后完成最小迁移**

- [ ] **验证单卡请求 debug 可解释最终预算和 Schema 模式**

  Debug 只记录数量、模式和原因，不记录完整问题、回答或 Prompt。

- [ ] **串行运行目标测试至绿色并提交**

  提交信息：`feat(review): 接入单卡AI任务策略`

---

### 任务 6：迁移整轮复盘、评分、提取、计划与题目生成

**文件：**

- 修改：`src/lib/ai/taskSpecs/replayReviewTaskSpecs.ts`
- 修改：`src/lib/ai/taskSpecs/interviewerReviewTaskSpecs.ts`
- 修改：`src/lib/ai/taskSpecs/interviewContextTaskSpecs.ts`
- 修改：`src/lib/ai/taskSpecs/reviewPlanTaskSpecs.ts`
- 修改：`src/lib/ai/extraction/ResumeExtractionService.ts`
- 修改：`src/lib/ai/extraction/JobDescriptionExtractionService.ts`
- 修改：相关任务执行器和既有测试

- [ ] **按业务模块逐组红测和迁移**

  顺序固定为：整轮复盘 → 单卡评分 → 整轮评分 → 简历/JD 提取 → 复习计划 → 首题/换题。
  每组 TaskSpec 独立定义自己的输入选择规则和完整 Schema，不共享业务优先级名单。

- [ ] **删除两处任务级 `contextWindowTokens: 8192`**

  删除前先以失败测试锁定最终策略来自 Provider、模型和任务设置，而不是 TaskSpec 常量。

- [ ] **每迁移一个业务模块即串行运行其目标测试并提交**

  提交按模块拆分，禁止把九类任务堆在一个提交中。

- [ ] **增加任务矩阵守门测试**

  证明九类非实时回答任务都有 Schema、资源策略入口和稳定错误码，实时回答没有被迁移。

---

### 任务 7：在现有设置高级区域增加任务预算配置

**文件：**

- 修改：`src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/CapabilityProviderCardBase.tsx`
- 修改：`src/renderer/features/settings/ui/SettingsPage/types/SettingsProviderSection.types.ts`
- 修改：`src/renderer/features/settings/ui/SettingsPage/text/providerSectionText.ts`
- 修改：`src/renderer/features/settings/hooks/core/orchestrator/useSettingScreenState.core.ts`
- 修改：相关设置 ViewModel 映射文件
- 测试：`src/renderer/features/settings/ui/SettingsPage/__test__/SettingsProviderSection.model.test.tsx`
- 修改：`src/renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsProviderSection.stories.tsx`

- [ ] **红测：九类任务显示自动/自定义预算，实时回答不显示该选项**

- [ ] **运行目标测试确认红灯后完成最小 UI 扩展**

  复用现有任务模型覆盖区域，不新建 Provider 专属设置页。所有文案进入现有文本映射，
  不在 JSX 内写死。

- [ ] **串行运行设置测试和 Storybook 测试至绿色并提交**

  提交信息：`feat(settings): 增加AI任务上下文预算设置`

---

### 任务 8：结构守门与完整回归

**文件：**

- 修改：现有结构检查脚本或新增一个专注 AI 任务策略的检查脚本
- 测试：`src/lib/ai/structuredOutput/__test__/structuredOutputAdoption.test.ts`
- 测试：相关 Provider、任务规格、preload、settings 回归测试

- [ ] **增加结构守门**

  禁止 TaskSpec 出现 Provider 参数；禁止新增任务级固定窗口；验证非实时任务 Schema 覆盖。

- [ ] **按范围串行运行测试**

  先运行 Provider 与公共策略测试，再运行任务规格与执行器测试，最后运行设置测试。

- [ ] **运行静态验证**

  ```bash
  pnpm lint
  pnpm lint:structure
  pnpm typecheck
  ```

- [ ] **运行全量测试，保持单 worker、禁止文件并行**

  ```bash
  pnpm test
  ```

- [ ] **整理验收证据并提交守门改动**

  提交信息：`test(ai): 锁定统一任务策略链路`

---

### 附加守门：显式真实 Provider 冒烟验证

- [x] 增加不进入默认测试的 `test:ai-providers-live` 命令。
- [x] 仅验证环境变量显式选择的 BYOK Provider，串行发送最小结构化请求。
- [x] 复用现有 Provider Adapter；统一处理配置校验、超时、取消、脱敏和退出码。
- [x] 缺少显式 Provider 选择时不发起网络请求，云端 Provider 不自动读取应用密钥。

---

## 实施停止点

自动化红绿循环和中间提交不作为用户验收停止点。首次需要用户手测时，必须同时满足：

- 通用策略和 Provider Adapter 已完成。
- 单卡复盘已端到端迁移。
- 设置页可以为当前 Provider、模型和单卡任务选择自动或自定义预算。
- Debug 能显示预算解析、结构化输出等级和降级原因。

届时用户可以在设置页修改单卡复盘预算，再实际生成一次单卡复盘，核对请求 debug。
该成果验收后继续迁移其余任务；最终再以九类任务矩阵和全量测试作为整体验收。

## 2026-08-09 设置体验与诊断修补

- [x] 严格 TDD 修正展开按钮、任务区块与预算文案 i18n。
- [x] 严格 TDD 让自定义模式继承自动解析的三项结果，并支持模型能力未知时手工录入。
- [x] 严格 TDD 将资源配置、最终策略、输入估算、裁剪及 Provider 运行时支持写入现有 AI debug。
- [x] 各独立功能串行验证并分别提交；完成后由用户在设置页与一次实际 AI debug 中验收。

## 2026-08-09 预算安全与提取状态修补

- [x] 红测复现非法预算组合、自动预留误用模型上限及九类任务预算不变量。
- [x] 修复公共预算解析和设置端联合约束，串行验证后独立提交。
- [x] 红测复现岗位/简历流启动同步失败后 loading 不收敛。
- [x] 修复提取状态收敛并补齐任务矩阵测试，串行验证后独立提交。
- [x] 将模型设置与预算改为上下布局，完成相关 UI 回归并提交。
