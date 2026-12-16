# AI 核心服务、任务规格与适配器重构计划（TDD 强约束）

> 日期：2026-03-21  
> 范围：`src/lib/ai`、`src/preload/ai`、`src/renderer/application/flows/ai`、`src/renderer/application/domain/interview`、`src/renderer/application/domain/replay/ai`  
> 目标：把现有 AI 调用链收敛成“核心执行稳定、任务场景可插拔”的架构，确保不同 AI 场景不会互相污染 prompt、结果契约、通知、计费与 telemetry。

---

## 1. 背景与问题定义

当前代码已经具备这些基础能力：

1. `AiRequestManager` 已支持按 `scopeKey` 的并发与取消隔离。
2. `AiTokenTelemetryStore` 已支持请求级、组级、全局聚合。
3. `AiTaskModelResolver` 已支持任务级模型覆写。
4. `InterviewContextExtractionService` 与 `replayAiService` 已经从 UI/controller 中抽离。

但在 AI 核心调用边界上，仍存在结构性缺口：

1. **请求构造仍是问答中心化。**
   - `src/lib/ai/aiPromptPolicy.ts`
   - `src/lib/ai/aiRequestEnvelope.ts`
   - `src/lib/ai/AiService.ts`
   当前默认把 system prompt、结构化问答格式要求、interview context 注入绑定在一套策略里。
2. **提取请求虽然走 `raw_result`，但仍复用了问答的 prompt 外壳。**
   - 导致简历/岗位提取请求混入“面试助手”的 system prompt 与 `summary/keyPoints/explanation` 格式要求。
3. **结果解释逻辑仍按场景分散。**
   - 问答走 `aiAnswerValidator`
   - 提取分别在 `ResumeExtractionService`、`JobDescriptionExtractionService`、`CombinedContextExtractionService` 解析
   - 没有统一的 result interpreter 边界。
4. **场景 prompt 组装与上下文组装边界不清。**
   - 问答场景在 `aiRequestExecution.ts` 中混合了 memory assembly、interview context 注入、requestMeta 构造
   - 提取场景则把 prompt 写死在 extraction service 内部
5. **详情展示与问答注入仍存在语义漂移风险。**
   - `ResumeInfo.contextPrompt` / `JobDescriptionInfo.contextPrompt` 当前仍可直接信任模型返回值
   - 这会导致详情页展示的结构化信息和后续问答注入的 `promptContext` 不一致。

---

## 2. 本次重构必须达成的结果

### 2.1 核心执行层稳定

1. 核心 AI 执行层只负责：
   - provider/model routing
   - request lifecycle
   - cancel / scope / group
   - telemetry
   - usage settle
   - timeout / stream fallback
2. 核心执行层不再负责场景 prompt 语义。

### 2.2 场景能力可插拔

1. 不同场景通过 `AiTaskSpec` 描述，而不是在核心链里写分支。
2. 至少支持以下任务类型：
   - `interview-answer`
   - `interview-context-resume`
   - `interview-context-job`
3. 每个任务类型都应显式声明：
   - request composer
   - result interpreter
   - response contract
   - context assembly policy
   - model route key

### 2.3 提取与问答彻底解耦

1. 提取请求不得自动注入问答专用 system prompt。
2. 提取请求不得自动注入结构化问答格式要求。
3. 提取成功后，详情展示内容与后续问答注入内容必须同源。

### 2.4 杜绝语义漂移

1. `promptContext` 必须由结构化上下文本地派生，不再直接信任模型返回的自由文本。
2. 通知、错误归一化、token telemetry、usage settle 继续走统一基础设施。
3. 新增 AI 场景时，不得再通过复制 `AiService + prompt policy + parse` 组合实现。

---

## 3. 非目标（本轮不做）

1. 不改 `main / preload / renderer` 三层边界。
2. 不绕过现有 preload 计费链路。
3. 不改已有任务级模型设置 UI 的交互位置。
4. 不改并发、telemetry、scoped cancel 的既有能力语义。
5. 不在本轮引入新的 AI 业务场景，只重构现有问答/提取链路。

---

## 4. 目标架构

## 4.1 四层结构

### 第一层：`AiExecutionCore`

职责：

1. 接收标准化 `AiTaskExecutionRequest`
2. 调用 provider
3. 处理 stream / fallback / timeout
4. 注册 request manager 与 telemetry
5. 处理 usage settle

建议复用并收口到：

1. `src/preload/ai/request/aiGenerateAnswerExecution.ts`
2. `src/preload/ai/request/aiGenerateAnswerProviderCall.ts`
3. `src/preload/ai/request/aiRequestManager.ts`
4. `src/preload/ai/request/aiTokenTelemetryStore.ts`

### 第二层：`AiTaskSpec`

职责：

1. 定义任务的输入输出契约
2. 定义 request composer
3. 定义 result interpreter
4. 声明 response contract 与 model route key

建议每个任务规格至少包含：

1. `taskType`
2. `responseContract`
3. `composeRequest`
4. `interpretResult`
5. `buildRequestMeta`
6. `buildContextPolicy`

### 第三层：`Scene Service`

职责：

1. 接收业务对象
2. 组装 task input
3. 调用 task executor
4. 将解释后的结果回写到业务层

映射到现有代码：

1. `src/renderer/application/domain/interview/InterviewContextExtractionService.ts`
2. `src/renderer/application/domain/replay/ai/replayAiService.ts`

### 第四层：UI / Controller

职责：

1. 只发送 intent
2. 只消费 ViewState
3. 不处理 prompt、provider、结果解释

---

## 5. 目标模块划分

## 5.1 保留并复用的现有模块

以下模块保留，不重写，只调整边界：

1. `src/preload/ai/request/aiRequestManager.ts`
2. `src/preload/ai/request/aiTaskModelResolver.ts`
3. `src/preload/ai/request/aiTokenTelemetryStore.ts`
4. `src/renderer/application/flows/ai/aiNotificationBridge.ts`
5. `src/renderer/application/flows/ai/aiErrorNormalizer.ts`

## 5.2 需要新建或显式收口的模块

建议新增：

1. `src/lib/ai/taskSpecs/AiTaskSpec.ts`
2. `src/lib/ai/taskSpecs/interviewAnswerTaskSpec.ts`
3. `src/lib/ai/taskSpecs/interviewContextResumeTaskSpec.ts`
4. `src/lib/ai/taskSpecs/interviewContextJobTaskSpec.ts`
5. `src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts`
6. `src/lib/ai/requestComposers/composeRawExtractionRequest.ts`
7. `src/lib/ai/resultInterpreters/interpretStructuredAnswerResult.ts`
8. `src/lib/ai/resultInterpreters/interpretResumeExtractionResult.ts`
9. `src/lib/ai/resultInterpreters/interpretJobExtractionResult.ts`
10. `src/lib/ai/taskExecution/executeAiTask.ts`

## 5.3 需要被削薄的现有模块

1. `src/lib/ai/AiService.ts`
   - 保留 provider 调用与 streaming fallback
   - 不再承担场景级 prompt 语义
2. `src/lib/ai/aiPromptPolicy.ts`
   - 不再作为所有任务统一 prompt policy
   - 改成问答专用 composer 的内部实现，或只保留共享小块
3. `src/lib/ai/aiRequestEnvelope.ts`
   - 改成纯 envelope builder，不再隐含“结构化问答格式要求”
4. `src/renderer/application/flows/ai/aiRequestExecution.ts`
   - 保留问答场景的上下文组装
   - 不再承担通用 prompt policy 默认值

---

## 6. 当前代码与目标方案的差距

### 6.1 已符合的部分

1. request manager 已独立
2. telemetry store 已独立
3. model resolver 已独立
4. renderer 已有 application service 边界

### 6.2 尚未符合的核心缺口

1. `AiService` 仍通过 `createAiRequestEnvelope` 隐式绑定统一 prompt policy。
2. `raw_result` 只是结果契约分支，不是独立场景 request composer。
3. 提取 service 仍各自维护 prompt 与解析逻辑。
4. `promptContext` 仍可能直接来自模型返回，而不是由结构化字段唯一派生。
5. 问答上下文组装没有显式 task spec，只是 `executeAiRequest(...)` 内部流程。

---

## 7. TDD 分阶段实施计划

## Phase A：锁定现状问题（只写红测）

目标：先把当前架构缺口锁成不可回归的失败测试。

### A1. 请求构造红测

新增测试：

1. `interview-context-resume` 走 `raw_result` 时，最终 system message 不得包含 `summary/keyPoints/explanation` 格式要求。
2. `interview-context-job` 同上。
3. 提取任务在未显式提供 system prompt 时，不得回退到全局 interview assistant system prompt。
4. `interview-answer` 仍应保留现有 structured answer system prompt 行为。

### A2. 结果解释红测

新增测试：

1. resume 提取结果应由专用 interpreter 消费，而不是依赖 `AiAnswer` 结构。
2. job 提取结果同上。
3. structured answer 仍必须经过 `summary/keyPoints/explanation` 校验。

### A3. 语义一致性红测

新增测试：

1. 提取成功后，`ResumeInfo.contextPrompt` 必须由 `extractedInfo` 派生，不得直接采用模型返回的 `contextPrompt`。
2. `JobDescriptionInfo.contextPrompt` 同上。
3. session 级 `promptContext` 必须包含 resume 与 job 两侧本地派生结果。
4. 后续问答请求注入的 Interview Context 必须与详情页结构化上下文一致。

验收：

1. 新增测试在当前代码下失败。
2. 失败原因必须准确命中 prompt 污染或语义漂移，不允许“假红”。

---

## Phase B：建立 `AiTaskSpec` 与 `executeAiTask`

目标：先把任务规格边界立起来，但不立刻大面积迁移现有场景。

### B1. 新建通用任务规格接口

新增模块：

1. `AiTaskSpec`
2. `AiTaskExecutionRequest`
3. `AiTaskExecutionResult`

要求：

1. core 不感知 resume/job/card 业务对象
2. 只处理标准任务输入输出

### B2. 新建通用执行入口

新增：

1. `executeAiTask`

职责：

1. 根据 task spec 调 request composer
2. 调核心执行层
3. 调 result interpreter
4. 保持现有 request manager / telemetry / settle 逻辑不变

验收：

1. `executeAiTask` 能完整跑通一个最小假任务
2. 现有 request manager / telemetry 测试不回归

提交建议：

1. `refactor(ai-core): 引入任务规格与统一执行入口`

---

## Phase C：迁移问答场景

目标：先迁移 `interview-answer`，因为它是目前最完整的主路径。

### C1. 提炼问答任务规格

新增：

1. `interviewAnswerTaskSpec`
2. `composeStructuredAnswerRequest`
3. `interpretStructuredAnswerResult`

要求：

1. 继续支持 memory / short-term / interview context 组装
2. 保持现有 `structured_answer` 契约
3. 不改变问答通知、token telemetry、cancel、usage 行为

### C2. 收口 `aiRequestExecution.ts`

重构目标：

1. `aiRequestExecution.ts` 只负责问答场景的 context assembly
2. prompt policy 交给 task spec
3. provider/model/stream/telemetry 交给 `executeAiTask`

验收：

1. 问答请求 payload 与现有预期一致
2. 现有 replay 问答并发与 scoped cancel 回归全部通过

提交建议：

1. `refactor(ai-core): 用任务规格重构面试问答链路`

---

## Phase D：迁移简历/岗位提取场景

目标：把提取场景彻底从问答 prompt policy 中剥离。

### D1. 提炼提取任务规格

新增：

1. `interviewContextResumeTaskSpec`
2. `interviewContextJobTaskSpec`
3. `composeRawExtractionRequest`
4. `interpretResumeExtractionResult`
5. `interpretJobExtractionResult`

要求：

1. resume/job 各自独立 prompt
2. 不自动注入全局问答 system prompt
3. 不自动注入问答格式要求
4. 继续复用统一 provider/model/usage/telemetry/request manager

### D2. 收口 extraction services

重构目标：

1. `ResumeExtractionService` / `JobDescriptionExtractionService` 不再各自维护完整 prompt + parse + error 组合
2. 它们要么退化为 interpreter/helper，要么被 task spec 取代
3. `InterviewContextExtractionService` 改为直接调用统一 task executor

验收：

1. 你抓到的提取 payload 不再带 interview assistant system prompt
2. 提取质量相关回归测试通过
3. provider_not_configured / retryable / rate_limited 在提取链仍正确通知

提交建议：

1. `refactor(ai-core): 用任务规格重构提取请求链路`

---

## Phase E：收口结构化上下文的唯一真相源

目标：解决“详情展示内容”和“问答注入内容”不一致的问题。

### E1. 派生规则唯一化

要求：

1. `ResumeInfo.contextPrompt` 由 `extractedInfo` 本地派生
2. `JobDescriptionInfo.contextPrompt` 同上
3. session 级 `promptContext` 继续由 `buildPromptContext(...)` 汇总
4. 初次提取时不再直接信任模型返回的 `contextPrompt`

### E2. 摘要派生规则收口

要求：

1. `compactSummary` 优先本地派生
2. 仅在字段极少时允许模型摘要兜底
3. UI 展示与后续注入不得走两套来源

验收：

1. 详情页结构化内容修改后，问答注入文本同步变化
2. 提取成功后，问答注入与详情展示一致

提交建议：

1. `fix(interview-context): 收敛上下文展示与注入唯一真相源`

---

## Phase F：删除旧路径与重复语义

目标：消除未来漂移源。

### F1. 删除或降级旧模块职责

候选：

1. `aiPromptPolicy.ts` 中不再通用的结构化问答拼装逻辑
2. `aiRequestEnvelope.ts` 中依赖隐式问答 policy 的逻辑
3. `ResumeExtractionService` / `JobDescriptionExtractionService` / `CombinedContextExtractionService` 中重复的 prompt/parse/兜底路径

### F2. 清理重复测试

要求：

1. 按任务规格保留测试，不再多处重复验证同一 prompt 拼装语义
2. 错误通知映射仍通过共享测试保证

验收：

1. AI 核心路径只保留一套 request composer + interpreter 扩展机制
2. 新任务类型可以通过新增 task spec 接入，而不用复制 service 组合

提交建议：

1. `refactor(ai-core): 删除旧 prompt 组装与重复结果解析路径`

---

## 8. 测试策略

## 8.1 单元测试

必须新增或调整：

1. `src/lib/ai/__test__/aiRequestEnvelope.test.ts`
2. `src/lib/ai/__test__/AiService.test.ts`
3. `src/lib/ai/__test__/aiPromptPolicy.test.ts`
4. `src/lib/ai/extraction/__test__/ResumeExtractionService.test.ts`
5. `src/lib/ai/extraction/__test__/JobDescriptionExtractionService.test.ts`
6. `src/renderer/application/domain/interview/__test__/InterviewContextExtractionService.test.ts`
7. `src/renderer/application/domain/replay/ai/__test__/replayAiService.test.ts`
8. 新增 task spec / interpreter / composer 对应测试

## 8.2 集成回归

必须保留：

1. 提取请求 payload 不被问答 prompt 污染
2. 问答请求仍可注入 interview context
3. 任务模型路由不回归
4. telemetry / scoped cancel / provider_not_configured 通知不回归

## 8.3 红绿证据要求

每个 phase 都必须记录：

1. 新增失败测试名称
2. 失败原因
3. 最小修复范围
4. 绿测命令：
   - `pnpm typecheck`
   - `pnpm lint`
   - `pnpm test`

---

## 9. 风险与控制

### 风险 1：问答链回归

控制：

1. 先迁移问答任务，再迁移提取任务
2. 每阶段都保留 payload 层断言

### 风险 2：提取结果解释回归

控制：

1. 在迁移前锁定 resume/job 的 raw-result 解析测试
2. 在 interpreter 层保留外壳 JSON 解包回归

### 风险 3：usage settle / telemetry 被破坏

控制：

1. 不动 preload request manager / telemetry store 的核心职责
2. 只在 request composition / result interpretation 层做重构

---

## 10. 完成定义（DoD）

满足以下条件才算本轮完成：

1. 提取请求 payload 不再混入问答专用 system prompt 与格式要求。
2. 问答请求仍保留现有 structured answer 行为。
3. 提取成功后，详情页上下文与问答注入上下文一致。
4. provider/model/usage/telemetry/scoped cancel 行为不回归。
5. 新增 AI 任务场景时，可以通过新增 `AiTaskSpec` 接入，而无需复制完整 service 链。
6. 全部变更都有红测证据，并通过：
   - `pnpm typecheck`
   - `pnpm lint`
   - `pnpm test`
