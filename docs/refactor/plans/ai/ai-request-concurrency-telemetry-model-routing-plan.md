# AI 请求并发、Telemetry 与任务模型路由重构计划（TDD 强约束）

> 日期：2026-03-20  
> 范围：`src/preload/ai`、`src/lib/ai`、`src/renderer/application/runtime`、`src/renderer/features/interview`、`src/renderer/features/settings`  
> 目标：把 AI 请求从“全局单活动请求”升级为“按任务管理的并发请求体系”，统一解决并发互不影响、token telemetry 聚合、提取任务隔离、按任务选择模型四类核心问题。

---

## 1. 问题定义

当前代码已经暴露出以下核心缺口：

1. 所有 AI 请求共享单个 `activeController` / `activeRequestContext`，不同请求会互相打断。
2. token telemetry 只有一个全局快照，无法表达并发请求，也无法稳定映射到具体任务或会话。
3. 面试详情中的简历/JD 提取与问答区共用 AI 基础设施，但任务语义不同，未来继续扩展时容易漂移。
4. 简历与 JD 当前虽然是一次点击触发，但正确率与可维护性更适合内部拆成两个独立提取任务。
5. 不同 AI 任务未来需要不同模型策略，但当前没有统一的任务级模型选择入口。

---

## 2. 本次重构必须达成的结果

### 2.1 并发与隔离

1. 不同面试之间的 AI 请求可并发执行，互不取消。
2. 同一面试内，不同任务类型可并发执行，互不污染。
3. 同一面试内，同类型请求是否互斥，由任务定义决定，而不是由全局 runtime 决定。
4. 每个请求的成功、失败、取消、回写归属都必须能追踪到唯一任务。

### 2.2 Token Telemetry

1. 支持单请求 telemetry。
2. 支持同组任务 telemetry 聚合。
3. 支持状态栏展示“当前活跃请求聚合值”。
4. 流式请求支持动态累加输出 token 估算。
5. 任何新 AI 请求接入 request manager 后，自动获得 telemetry 能力。

### 2.3 面试详情提取

1. UI 仍保留一次“提取关键信息”操作。
2. 内部拆成两个独立任务：
   - `interview-context-resume`
   - `interview-context-job`
3. 两个任务可并发执行，但结果必须只回写到发起的 session。
4. 汇总逻辑只在本地完成，不再额外引入第三次 AI 汇总请求。

### 2.4 按任务选择模型

1. 不同 AI 任务可配置不同模型。
2. 模型选择必须走统一 resolver，不允许 feature 自己读 settings 后拼接 provider/model。
3. 第一阶段仅允许在当前 active AI provider/source 下覆写任务模型，不引入任务级 provider/source。
4. 未覆写时，任务模型回退到当前 active provider/source 的默认 active model。

---

## 3. 非目标（本轮不做）

1. 不改 main / preload / renderer 三层边界。
2. 不引入 renderer 直连 provider。
3. 不改变现有 reserve / authorize / settle 计费链路的职责边界。
4. 不做任意数量任务类型的全自由配置 UI。
5. 不做新的 AI 汇总任务来生成 `compactSummary` / `promptContext` / `title`。

---

## 4. 架构目标

### 4.1 单一真相源

请求层唯一真相源应收敛为：

1. `AiRequestManager`
2. `AiTelemetryStore`
3. `AiTaskModelResolver`

禁止以下模式继续扩散：

1. feature 自己维护请求取消逻辑。
2. feature 自己估算 token。
3. feature 自己读取 settings 决定 provider/model。
4. 以“当前唯一活动请求”为隐式前提的全局状态。

### 4.2 任务模型

每个 AI 请求都必须显式声明 `AiTaskSpec`，至少包含：

1. `taskType`
2. `scopeKey`
3. `groupId`
4. `responseContract`
5. `cancelPolicy`
6. `telemetryPolicy`
7. `modelSelectionKey`

### 4.3 并发策略

默认策略：

1. 不同 `scopeKey` 不互斥。
2. 同 `scopeKey` 新请求是否顶替旧请求，由 `cancelPolicy` 决定。
3. `groupId` 只负责聚合 telemetry 和状态，不负责取消逻辑。

---

## 5. 目标任务类型定义

第一阶段仅支持以下任务类型：

1. `interview-answer`
2. `interview-context-resume`
3. `interview-context-job`

后续扩展预留：

1. `interview-summary`
2. `session-title`
3. `memory-write`

---

## 6. 设置页目标展示方案

### 6.1 第一阶段 UI

设置页不新增独立分组，而是在当前 active AI provider 卡片内增加高级折叠区：`按任务覆写模型`

包含 3 个任务：

1. `实时回答`
2. `简历提取`
3. `岗位提取`

每项仅支持：

1. `跟随默认`
2. `自定义模型`

### 6.2 展示原则

1. 先支持少量关键任务类型，不做无限扩展 UI。
2. 仅 active provider 卡片展示该高级区，避免新增第二套 provider/source 心智。
3. 每项必须明确显示当前回退状态。
4. 文案必须让用户知道：不配置时会回退到当前默认模型。

### 6.3 数据模型

设置层新增任务级配置映射，例如：

1. `aiTaskModelConfig.interview-answer`
2. `aiTaskModelConfig.interview-context-resume`
3. `aiTaskModelConfig.interview-context-job`

每项只存模型覆写：

1. `null` 表示跟随当前 active provider/source 的默认模型
2. `string` 表示当前 active provider/source 下的任务专用模型

---

## 7. TDD 分阶段实施计划

## Phase A：建立失败回归矩阵（只写红测）

目标：先把本轮要解决的并发、telemetry、任务模型选择全部锁成失败测试。

### A1. 并发基础红测

新增测试：

1. 不同 `scopeKey` 的两个请求同时开始，后发请求不得 cancel 先发请求。
2. 同 `scopeKey` 请求若策略为 `supersede`，后发请求必须取消前一个。
3. 同一面试下两个不同问题请求并发时，结果必须写回各自问题/card。
4. A 面试提取中切到 B 面试再提取，A 不得被标记为失败，B 也不得污染 A。

### A2. Telemetry 红测

新增测试：

1. 单请求启动时生成独立 telemetry。
2. 同组两个请求启动后，组聚合值应为子请求之和。
3. 流式 delta 到来时，`actualOutputTokens` 动态增长。
4. 请求完成后，provider usage 能覆盖估算值。
5. 状态栏读取的是“当前活跃请求聚合视图”，不是最后一次单快照。

### A3. 提取任务红测

新增测试：

1. 点击一次提取时，内部发起两个任务：resume/job。
2. resume 提取 prompt 不能包含 JD 原文。
3. job 提取 prompt 不能包含 resume 原文。
4. 任一侧成功后只更新该侧，直到两侧完成再写 session 汇总字段。
5. 两侧都成功后，`compactSummary` / `promptContext` / `title` 本地汇总正确。

### A4. 任务模型选择红测

新增测试：

1. `interview-answer` 可解析到专用模型。
2. `interview-context-resume` / `interview-context-job` 可解析到专用模型。
3. 未配置任务模型时，正确回退到默认 active provider/model。
4. settings 变更后 resolver 输出与任务类型一一对应。

验收：

1. 所有新增测试在当前代码下失败。
2. 失败原因必须准确命中目标问题，不允许“假红”。

---

## Phase B：引入 AiRequestManager（最小并发骨架）

目标：替换现有全局单活动请求模型，但先不改业务功能。

### B1. 新建请求管理核心

新增模块：

1. `AiRequestManager`
2. `AiRequestRegistry`
3. `AiRequestScopePolicy`

职责：

1. 生成 `requestId`
2. 注册请求生命周期
3. 按 `scopeKey` 决定是否取消旧请求
4. 暴露请求快照订阅接口

### B2. 接管 preload runtime 当前全局状态

重构目标：

1. 删除“单个 active request 覆盖所有请求”的隐含前提。
2. 让问答请求先接入 manager，但行为仍保持兼容。

验收：

1. Phase A 并发基础相关测试转绿。
2. 问答现有集成测试不回归。

提交建议：

1. `refactor(ai-runtime): 引入请求管理器并替换全局单请求状态`

---

## Phase C：抽象 AiTelemetryStore（请求级 + 组级 + 全局聚合）

目标：把 token telemetry 从“单全局快照”升级为通用能力。

### C1. 新建 telemetry 基础设施

新增模块：

1. `AiRequestTelemetryTracker`
2. `AiTelemetryStore`
3. `AiTelemetrySelectors`

职责：

1. 维护单请求 telemetry
2. 维护 group 聚合 telemetry
3. 维护当前活跃请求聚合 telemetry
4. 复用现有流式 delta token 估算逻辑

### C2. 接入 preload runtime

要求：

1. 每次请求在 manager 注册时，同时初始化 telemetry tracker。
2. delta / usage / done / error / cancel 都更新同一 tracker。
3. renderer 不再直接依赖“唯一 token snapshot”。

### C3. 状态栏接入

要求：

1. 状态栏展示“活跃请求聚合值”。
2. 未来新任务无须改状态栏逻辑，只需接入 manager。

验收：

1. Phase A telemetry 测试转绿。
2. 现有状态栏 token 文案测试更新并通过。

提交建议：

1. `refactor(ai-runtime): 抽象请求级 token telemetry 聚合`

---

## Phase D：引入 AiTaskModelResolver（任务级模型选择）

目标：统一任务到 provider/model 的解析，不让 feature 自己决定。

### D1. 新建 resolver

新增模块：

1. `AiTaskModelResolver`
2. `AiTaskModelConfigMapper`

职责：

1. 输入 `taskType`
2. 读取 settings 中任务模型配置
3. 输出最终 provider/model/source 决议
4. 处理回退链

### D2. settings 数据模型与持久化

要求：

1. 新增 `aiTaskModelConfig`
2. migration 兼容旧默认模型配置
3. 不破坏当前 provider 设置逻辑

### D3. runtime 接入

要求：

1. 任何通过 request manager 发起的任务，都用 resolver 决定 provider/model。
2. replay/live 两条 runtime 都共享同一 resolver。

验收：

1. Phase A 任务模型选择测试转绿。
2. 现有 provider 选择与验证相关测试不回归。

提交建议：

1. `refactor(ai-runtime): 接入任务级模型解析与回退链`

---

## Phase E：重构面试详情提取为 grouped parallel extraction

目标：一次点击，内部两个独立任务，并发执行，安全汇总。

### E1. 提取任务拆分

从 combined-only 改为：

1. `interview-context-resume`
2. `interview-context-job`

两侧各有自己的 prompt、自己的 `scopeKey`、自己的 request telemetry。

### E2. 引入 group 协调器

新增模块：

1. `InterviewContextExtractionGroupController`

职责：

1. 创建 `groupId`
2. 并发启动两个提取任务
3. 等待两侧结果
4. 汇总本地 session metadata
5. 局部失败时只标记对应侧，不污染另一侧

### E3. 回写与 session 归属

要求：

1. 任何提取结果都必须按 `sessionId` 回写。
2. 切换面试仅切视图，不取消其他 session 的请求。
3. A/B 两个 session 同时提取必须互不影响。

验收：

1. Phase A 提取任务测试转绿。
2. 现有 session 持久化与切换测试不回归。

提交建议：

1. `refactor(interview-context): 拆分简历岗位并发提取与分组汇总`

---

## Phase F：让问答请求支持同面试并发且互不污染

目标：把“提取可并发”的能力推广到问答链。

### F1. 问答任务 scope 定义

建议：

1. 以 `cardId` 或 `questionRequestId` 生成独立 `scopeKey`
2. 同一问题重试才 supersede 旧请求
3. 不同问题不互相 cancel

### F2. 回写边界

要求：

1. 每个问题请求只更新自己的 card/answer state
2. 不再用“当前唯一 aiState”承接所有结果
3. 失败、取消、完成状态按请求归属

验收：

1. 同面试多个问题并发测试转绿。
2. replay/live 两条链都可证明结果不串写。

提交建议：

1. `refactor(interview-ai): 支持同面试多问题并发回写`

---

## Phase G：设置页接入任务模型策略 UI

目标：把任务级模型选择以克制、可维护的方式暴露出来。

### G1. UI 落点

在当前 active AI provider 卡片内增加高级折叠区：

1. `按任务覆写模型`

首批展示 3 个任务：

1. `实时回答`
2. `简历提取`
3. `岗位提取`

### G2. 交互要求

每项支持：

1. `跟随默认模型`
2. `自定义模型`

仅当选择自定义时展示当前 active provider/source 下的模型选择。

### G3. 文案与状态

必须显示：

1. 当前模式
2. 当前生效模型
3. 回退说明（跟随当前 active provider/source 默认模型）

验收：

1. settings UI 行为测试转绿。
2. resolver 集成测试证明 UI 改动会影响运行时任务决议。

提交建议：

1. `feat(settings): 增加任务级 AI 模型策略配置`

---

## Phase H：删除冗余路径并收口文档

目标：灭绝并发、telemetry、模型选择上的双轨实现。

### H1. 删除项

1. 删除旧的全局单请求假设代码。
2. 删除旧的单快照 token telemetry 读写路径。
3. 删除 feature 内部零散的 provider/model 选择分支。
4. 删除与新 manager 语义重复的兼容层。

### H2. 文档收口

更新：

1. request lifecycle
2. task type registry
3. telemetry aggregation policy
4. settings fallback chain

验收：

1. `rg` 检查旧路径只允许保留在 migration 或注释允许位置。
2. 所有阶段测试与全量测试通过。

提交建议：

1. `refactor(ai-runtime): 删除旧请求快照与模型分支冗余`

---

## 8. 文件边界建议

### 8.1 preload 层

建议新增或拆分：

1. `src/preload/ai/request/AiRequestManager.ts`
2. `src/preload/ai/request/AiRequestTelemetryStore.ts`
3. `src/preload/ai/request/AiTaskModelResolver.ts`
4. `src/preload/ai/request/aiGenerateAnswerExecutor.ts`

公共入口保留：

1. `src/preload/ai/aiAPI.ts`
2. `src/preload/ai/aiRuntimeApi.ts`

### 8.2 renderer interview context

建议新增：

1. `InterviewContextExtractionGroupController`
2. `useInterviewContextTaskTelemetry`
3. `interviewContextTaskSpecs.ts`

公共入口保留：

1. `useInterviewContextSessionController`

### 8.3 settings

建议新增：

1. `aiTaskModelSettings.mapper.ts`
2. `AiTaskModelSettingsSection.tsx`

---

## 9. 测试策略（必须遵守）

### 9.1 单元测试

覆盖：

1. request manager scope/cancel 规则
2. telemetry tracker 与 selector
3. model resolver 回退链
4. extraction group 汇总逻辑

### 9.2 集成测试

覆盖：

1. preload aiAPI 并发运行
2. replay detail 多 session 并发提取
3. 同面试多问题并发回答
4. settings 修改后运行时模型决议生效

### 9.3 回归测试

必须保留：

1. 现有问答区结构化回答链
2. 现有计费 reserve / settle / egress
3. 现有面试详情持久化回写

---

## 10. 提交策略

1. 每个 Phase 至少一个独立提交。
2. 禁止跨 Phase 混提。
3. 每个提交都必须附带对应红测到绿测证据。
4. 每个提交前必须执行：
   - `pnpm typecheck`
   - `pnpm lint`
   - `pnpm test`

---

## 11. 风险与控制

### 11.1 主要风险

1. preload 请求编排改动会触达计费链路。
2. 并发后旧 UI 状态模型可能暴露更多隐式全局假设。
3. token telemetry 聚合方式改变后，状态栏展示测试需要整体更新。

### 11.2 控制手段

1. 先接入 request manager，再迁移具体业务。
2. 先让问答链保持兼容，再迁移提取链。
3. 任何业务迁移前必须先补红测。
4. 每个 Phase 都保持工作树可独立回滚。

---

## 12. 完成定义（DoD）

1. 不同面试的 AI 请求可并发，互不影响。
2. 同一面试内多个问题 AI 可并发，结果各自回写，不互相覆盖。
3. 面试详情提取一次点击内部拆成两个任务，resume/JD 互不串语义。
4. token telemetry 支持请求级、组级、全局活跃聚合，流式动态累加可见。
5. 不同 AI 任务可配置不同模型，设置页与运行时决议一致。
6. reserve / egress / settle 计费链路保持稳定。
7. 删除旧的单请求与单 telemetry 快照冗余路径。
8. 文档、测试、实现三者一致。
