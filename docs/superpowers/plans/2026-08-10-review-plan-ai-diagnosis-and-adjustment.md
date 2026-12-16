# 复习计划 AI 诊断与动态调整实现计划

> **面向 AI 代理的工作者：** 按任务顺序在当前 `replay-review` worktree 内执行。严格 TDD，测试只允许串行运行；每完成一个独立功能立即提交。未经用户要求，不启动程序、不截图。

**目标：** 在不改变 FSRS 和既有确定性诊断的前提下，接入有证据、可预算、可恢复的计划级 AI 诊断，并在用户验收后继续接入受控的动态计划调整。

**架构：** 业务事实先由客户端确定性聚合，再通过独立 TaskSpec 生成 AI 诊断；调整使用第二个 TaskSpec 产生候选补丁。LangGraph 只编排持久化 ID、校验、版本提交和用户中断，SQLite 继续作为唯一真相源。

**技术栈：** TypeScript、Vitest、现有 AiTaskSpec/Provider Adapter/结构化解析、LangGraph JS、Electron IPC、SQLite、React/Storybook。

**设计依据：** [复习计划 AI 诊断与动态调整设计](../specs/2026-08-10-review-plan-ai-diagnosis-and-adjustment-design.md)

## 当前执行状态（2026-08-12）

任务 1–8 已在当前分支完成并通过对应串行测试；本轮审计补丁统一了共享卡练习证据选择、诊断 checkpoint 身份校验、阶段策略与 AI 建议的职责边界，并收窄了调整任务的引用类型。最终验证记录：`pnpm typecheck`、`pnpm lint`、`pnpm lint:structure` 通过；`pnpm test` 串行通过 946 个测试文件（3 个跳过）、6256 条断言（7 条跳过）。

---

## 执行约束

- 所有关键数据结构及参数添加中文注释。
- 所有测试使用 `--maxWorkers=1 --no-file-parallelism`，禁止并行运行多个测试命令。
- 每个功能先写红测并确认失败；红测无法复现时停止实现并重新分析。
- 不向现有 500 行以上文件增加业务逻辑：
  - 不扩写 `reviewPlanTaskSpecs.ts`，新任务使用独立文件；
  - 不扩写 `ReviewPlanService.ts`，诊断和调整使用独立服务；
  - 不把诊断控制逻辑写入 `ReviewPlanOverview.container.tsx`，提取独立 hook/controller；
  - 不扩写 `ReplayReviewAiExecutor.ts`，建立计划级专用 AI 执行器。
- 任务 1–8 必须连续执行；中途只进行自动化验证和独立提交，不请求用户验收。
- 全部功能、完整回归和结构守门通过后，才提供一次统一手动验收清单。

## 任务 1：锁定诊断契约与 AI 任务注册

**文件：**

- 创建：`src/shared/review-plan/aiDiagnosisTypes.ts`
- 修改：`src/shared/review-plan/types.ts`
- 修改：`src/shared/review-plan/persistenceTypes.ts`
- 修改：`src/shared/review-plan/graphTypes.ts`
- 修改：`src/lib/ai/types.ts`
- 修改：`src/lib/ai/taskTypes.ts`
- 修改：`src/renderer/store/settings/settingsStoreDefaults.ts`
- 修改：`src/renderer/store/settings/settingsStoreDefaults.migration.ts`
- 修改：`src/renderer/store/settings/settingsStorePersist.ts`
- 测试：`src/shared/review-plan/__test__/aiDiagnosisTypes.test.ts`
- 测试：`src/lib/ai/__test__/taskTypes.test.ts`
- 测试：`src/renderer/store/settings/__test__/aiTaskModelConfig.test.ts`
- 测试：`src/renderer/store/settings/__test__/aiTaskResourceConfig.test.ts`
- 测试：`src/preload/ai/request/__test__/aiTaskExecutionPolicyResolver.test.ts`

- [x] 红测锁定诊断输入、短证据引用、输出完整/部分/失败状态，以及新增
  `review-plan-diagnosis`、`review-plan-adjustment` 两类任务不影响实时回答。
- [x] 最小实现公共契约和任务注册；不增加任何业务聚合或 Provider 分支。
- [x] 串行运行共享契约与 AI 策略测试至绿色。
- [x] 提交：`feat(review-plan): 增加计划AI诊断契约`

## 任务 2：构建预算化诊断快照

**文件：**

- 创建：`src/renderer/application/domain/reviewPlan/ReviewPlanDiagnosisSnapshotBuilder.ts`
- 创建：`src/renderer/application/domain/reviewPlan/reviewPlanDiagnosisEvidenceSelector.ts`
- 测试：对应 sibling `__test__`

- [x] 红测覆盖六类确定性触发、用户主动诊断、跨计划/旧版本时间边界、短编号稳定性和输入完整度。
- [x] 红测证明预算不足只舍弃低优先级完整条目，直接证据与核心摘要优先保留，最终 JSON 不被截断。
- [x] 红测证明快照不包含音频、完整原始回答、完整参考答案、简历和岗位。
- [x] 最小实现快照构建与任务专属证据排序，复用现有公共 token 预算工具。
- [x] 串行运行快照选择测试至绿色。
- [x] 提交：`feat(review-plan): 聚合计划AI诊断证据`

## 任务 3：实现诊断 TaskSpec 与专用执行器

**文件：**

- 创建：`src/lib/ai/taskSpecs/reviewPlanDiagnosisTaskSpec.ts`
- 创建：`src/renderer/application/domain/reviewPlan/ReviewPlanAiExecutor.ts`
- 测试：`src/lib/ai/__test__/reviewPlanDiagnosisTaskSpec.test.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanAiExecutor.test.ts`
- 修改：`src/lib/ai/structuredOutput/__test__/structuredOutputAdoption.test.ts`

- [x] 红测锁定简明 Prompt、完整 JSON Schema、短编号引用校验、弱模型部分恢复和最低可用结构。
- [x] 红测覆盖 `json_schema → json_object → prompt_only`，并证明任务预算真实进入统一 AI 请求。
- [x] 最小实现 TaskSpec 和计划级 AI 执行器，复用现有请求生命周期、解析、debug、计费与通知。
- [x] 串行运行 TaskSpec、执行器和结构化输出测试至绿色。
- [x] 提交：`feat(review-plan): 接入计划AI诊断请求`

## 任务 4：持久化诊断并接入 evaluate Graph

**文件：**

- 创建：`src/renderer/application/domain/reviewPlan/ReviewPlanAiDiagnosisService.ts`
- 创建：`src/renderer/application/domain/reviewPlan/graph/ReviewPlanEvaluationGraph.ts`
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanEvaluationCoordinator.ts`
- 修改：`src/renderer/application/runtime/bootstrap/reviewPlanRuntime.ts`
- 修改：`src/shared/review-plan/ipc.ts`
- 修改：`src/main/reviewPlan/ReviewPlanStore.ts`
- 修改：`src/main/reviewPlan/registerReviewPlanIpc.ts`
- 修改：`src/preload/reviewPlan/reviewPlanAPI.ts`
- 修改：`src/renderer/facade/domain/ReviewPlanFacade.ts`
- 修改：`src/renderer/facade/preload/PreloadReviewPlanFacade.ts`
- 测试：上述 Application、Graph、Main Store、IPC、Preload 和 Facade 的 sibling `__test__`

- [x] 红测覆盖风险触发、稳定推进不调用 AI、一天一次自动冷却、用户手动绕过冷却、相同指纹复用和并发去重。
- [x] 红测覆盖 `pending/ready/partial/failed`、Artifact 先落库再关联 Evaluation、节点重放幂等和跨关闭恢复。
- [x] 最小实现 evaluate Graph；Graph State 只保存业务 ID、状态、指纹和版本号。
- [x] 串行运行评估、Graph、持久化和边界测试至绿色。
- [x] 提交：`feat(review-plan): 编排计划AI诊断流程`

## 任务 5：把真实 AI 洞察接入当前诊断

**文件：**

- 创建：`src/renderer/features/reviewPlan/hooks/useReviewPlanDiagnosisController.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanDiagnosisDisplayMapper.ts`
- 最小接线：`src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/overview/ReviewPlanDiagnoses.tsx`
- 修改：对应 sibling `__test__` 与 `__storybooks__` fixtures/stories

- [x] 红测锁定确定性诊断与 AI 洞察并存、来源标识、置信度、证据卡片、完整度提示、失败重试和无布局替换。
- [x] 提取诊断控制逻辑，容器只读取 ViewState 并传递回调，不直接调用 AI 或持有领域状态。
- [x] 串行运行诊断模型、UI、Storybook 和容器测试至绿色。
- [x] 提交：`feat(review-plan): 展示计划AI诊断洞察`

### 阶段一自动化完成条件

完成以下自动化覆盖后直接继续任务 6，不停下来请求用户验收：

1. 风险计划在总览生成真实 AI 洞察；
2. 确定性诊断、AI 来源、证据卡片和数据完整度可区分；
3. 更换弱模型、返回部分结果或请求失败时，原有总览和复习功能仍可用；
4. 相同输入不会重复请求；
5. 此阶段不会自动修改计划。

任务 5 的提交必须保留上述可观测行为，供最终统一手动验收复用。

## 任务 6：实现调整候选补丁与变更分级

**文件：**

- 创建：`src/shared/review-plan/adjustmentTypes.ts`
- 创建：`src/lib/ai/taskSpecs/reviewPlanAdjustmentTaskSpec.ts`
- 创建：`src/renderer/application/domain/reviewPlan/ReviewPlanAdjustmentValidator.ts`
- 创建：`src/renderer/application/domain/reviewPlan/ReviewPlanChangeClassifier.ts`
- 扩展：`src/renderer/application/domain/reviewPlan/ReviewPlanAiExecutor.ts`
- 测试：对应 sibling `__test__`

- [x] 红测覆盖合法引用、少量优先级/卡片移动、三天三卡补救阶段、新卡意图、非法删除和机械缺口补齐。
- [x] 红测锁定小调整、重大调整和版本冲突分级；不完整诊断不得生成或应用补丁。
- [x] 最小实现调整 TaskSpec、校验器和分级器；AI 输出不得直接写业务数据。
- [x] 串行运行调整契约、TaskSpec、校验和分级测试至绿色。
- [x] 提交：`feat(review-plan): 生成受控计划调整补丁`

## 任务 7：接入 adjust Graph、版本事务和确认 UI

**文件：**

- 创建：`src/renderer/application/domain/reviewPlan/ReviewPlanAdjustmentService.ts`
- 创建：`src/renderer/application/domain/reviewPlan/graph/ReviewPlanAdjustmentGraph.ts`
- 修改：`src/shared/review-plan/ipc.ts`
- 修改：`src/main/reviewPlan/ReviewPlanStore.ts`
- 修改：`src/main/reviewPlan/registerReviewPlanIpc.ts`
- 修改：`src/preload/reviewPlan/reviewPlanAPI.ts`
- 修改：`src/renderer/facade/domain/ReviewPlanFacade.ts`
- 修改：`src/renderer/facade/preload/PreloadReviewPlanFacade.ts`
- 修改：`src/renderer/features/reviewPlan/ui/adjustment/` 现有组件接线
- 修改：对应 sibling `__test__` 与 `__storybooks__`

- [x] 红测覆盖小调整自动创建新版本、重大调整中断、批准、拒绝、冲突、关闭恢复和节点重放。
- [x] 红测证明旧版本、卡片、Attempt、音频、复盘和 FSRS 状态永不被补丁删除或覆盖。
- [x] 最小实现 adjust Graph 和事务提交；外部副作用全部使用稳定幂等键。
- [x] 接入已确认的调整 UI，不增加新的页面结构。
- [x] 串行运行 Graph、Store、IPC、版本和 UI 测试至绿色。
- [x] 提交：`feat(review-plan): 完成计划动态调整闭环`

### 阶段二自动化完成条件

完成以下自动化覆盖后直接继续任务 8，不停下来请求用户验收：

1. 从 AI 诊断发起调整；
2. 小调整生成新版本并展示变化摘要；
3. 重大调整等待确认，关闭并重新进入后仍可继续批准或拒绝；
4. 基础版本变化时明确冲突而不覆盖新计划；
5. AI 失败或用户拒绝后，原计划继续正常复习。

## 任务 8：完整回归与结构守门

- [x] 增加守门测试：计划 AI 任务必须声明 Schema、资源策略入口和任务专属上下文选择；禁止固定模型窗口和 Provider 分支。
- [x] 按模块依次串行运行共享契约、AI、评估、Graph、持久化、UI 和 Storybook 测试。
- [x] 串行运行 `pnpm typecheck`、`pnpm lint:structure` 和 `pnpm test`。
- [x] 检查日志脱敏、Graph State、文件尺寸、中文注释和生产代码不依赖 Story fixture。
- [x] 按独立守门功能提交：`test(review-plan): 锁定AI诊断调整闭环`

### 最终统一手动验收

任务 1–8 全部完成且验证通过后，只停止一次，并向用户提供：

- 实际程序中的诊断与调整入口；
- 完整正常路径、部分结果、失败重试、重大调整确认和跨关闭恢复步骤；
- 每条路径的预期 AI 请求次数、页面状态和版本变化；
- 可用于核对输入预算、Schema 模式、证据数量、指纹和错误码的 debug 检查点。

## 完成标准

- AI 诊断只消费现有真相源生成的预算化快照；
- 确定性诊断、FSRS、队列和练习保存不依赖 AI 成功；
- 诊断和调整拥有独立 TaskSpec、Schema、持久化产物和状态；
- 所有计划变化通过新版本生效，重大变化必须确认；
- 自动化矩阵覆盖完整、部分、失败、冷却、并发、恢复、冲突和弱模型降级；
- 任务 1–8 连续完成后，由用户一次性完成统一手动验收。
