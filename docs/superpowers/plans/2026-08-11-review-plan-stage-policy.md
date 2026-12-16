# 复习计划阶段策略与生成兜底实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 `superpowers:subagent-driven-development`（推荐）或 `superpowers:executing-plans`（本仓库中文别名为 `superpowers-zh:executing-plans`）逐任务执行本计划。步骤使用复选框（`- [ ]`）语法跟踪进度；所有测试必须串行运行，禁止并行测试。

> **执行状态：阶段策略基线及本计划新增的 review-plan-generation 兜底、重生成、严格策略读取和总览提示均已实施；任务 8–15 已完成。** 任务 15 仅完成定向串行回归，本轮未运行全量测试。

> **真实验收返修状态：任务 15 已实现。** 以下记录配置错误分类、通知、重试和诊断保留的实现及验证证据。

**目标：** 在保留既有阶段策略基线的前提下，补齐 review-plan-generation 的新计划 AI 硬失败系统兜底、已有计划合并保护、Job 级 regenerate 幂等、严格 policyJson 错误传播和 active bundle 非阻塞提示；不破坏旧计划、FSRS、单卡复盘和现有 AI 请求基础设施。

**架构：** 程序先根据计划预算生成阶段骨架和可执行策略，AI 只补充阶段语义；新计划 AI 请求/解析硬失败时由纯 helper 生成确定性 system fallback，再复用 normalize、validate 和原子 commit。Artifact/DB/策略读取/commit 异常继续失败；已有 active bundle 在 regenerate 期间保持可复习，旧计划缺少策略时继续走 legacy 逻辑。

**技术栈：** TypeScript、Vitest、现有 ReviewPlan Domain、统一 AI TaskSpec/结构化解析、现有 FSRS 调度器和 LangGraph 计划生成编排。

---

## 本轮执行约束

- 以下路径均相对于 `ai-interviewer/.worktrees/replay-review`；每个任务只修改列出的文件。
- 只有没有 active bundle 的初次新计划 AI provider/timeout/parse 硬失败才允许生成 fallback；已有 bundle 的 regenerate 即使原 Job destination 为 `new_plan` 也必须失败并保留当前版本。Artifact 保存、数据库读写、policyJson 读取和 `commitPlanVersion` 失败不得降级成功。
- 没有 active bundle 的初次新计划一次修复后仍为 `blocked` 时，必须走显式 `create_fallback_plan` Graph 分支；fallback 自身 validate/save/DB/commit 失败后只能失败，不能循环兜底。Graph 通用 catch 必须在标记失败后继续传播系统异常。
- fallback Job 必须是 `succeeded + resultMode='system_fallback' + warningCode='review_plan_ai_generation_fallback'`，版本 `createdBy='system'`；正常成功是 `ai_generated/ai`。
- fallback 复用 skeleton、normalize、validate、commit，保留所有 confirmed cards，`newCardIntents=[]`；已有计划硬失败不自动合并。
- regenerate 只允许 Job 级同进程 in-flight Promise 锁；重复调用只生成/提交一次。成功提交新不可变版本，失败保留当前 fallback 和练习/FSRS 进度。
- active bundle 优先于 explicit/queued/generating/failed Job；Job 只显示非阻塞提示。没有 bundle 的新计划才显示生成阻塞态。
- 所有 Vitest 命令必须包含 `--maxWorkers=1 --minWorkers=1 --no-file-parallelism`；测试按任务串行，最终最多运行一次 full test。
- 每个任务的提交示例均使用中文 Conventional Commit；执行者不得把示例命令当作已执行证据。

## 文件与职责锁定

### 新建

- `src/shared/review-plan/stagePolicyTypes.ts`：阶段模板、策略、掌握度指标和骨架共享类型。
- `src/renderer/application/domain/reviewPlan/ReviewPlanStagePolicyCompiler.ts`：根据计划配置生成阶段骨架和程序策略。
- `src/renderer/application/domain/reviewPlan/ReviewPlanMasteryAggregator.ts`：根据练习、单卡复盘和 FSRS 日志计算整体指标。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStagePolicyCompiler.test.ts`：阶段骨架和策略测试。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanMasteryAggregator.test.ts`：掌握度、风险卡和间隔回忆测试。
- `src/lib/ai/taskSpecs/__test__/reviewPlanTaskSpecs.test.ts`：计划骨架输入和语义输出契约测试。

### 修改

- `src/shared/review-plan/planTypes.ts`：为持久化阶段增加可选程序策略，保留旧字段兼容。
- `src/shared/review-plan/types.ts`：导出新增共享类型。
- `src/shared/review-plan/progressTypes.ts`：补充整体阶段指标和策略结果类型。
- `src/lib/ai/taskSpecs/reviewPlanTaskSpecs.ts`：将阶段骨架作为输入，取消 AI 唯一卡片分配和执行规则职责。
- `src/renderer/application/domain/reviewPlan/normalizeReviewPlanProposal.ts`：只恢复语义提案，过滤无效重点 ID，不把 AI 规则编译为执行规则。
- `src/shared/review-plan/completeness.ts`：按新契约校验阶段语义和全部用户卡片，不再要求 AI 唯一分配全部证据。
- `src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`：生成骨架、编译策略、持久化所有确认卡片一次，并兼容旧版本。
- `src/renderer/application/domain/reviewPlan/ReviewPlanStageEvaluator.ts`：新计划按策略评估全部卡片，旧计划保留阶段卡片评估。
- `src/renderer/application/domain/reviewPlan/reviewPlanProgressAggregation.ts`：消费新的整体指标和策略结果。
- `src/renderer/application/domain/reviewPlan/ReviewQueueService.ts`：重点卡只影响排序，FSRS 到期卡跨阶段回队。
- `src/renderer/application/domain/reviewPlan/ReviewPlanFutureLoadService.ts`：按新阶段策略解释未来负载，避免把重点卡当成唯一阶段卡。
- `src/renderer/application/domain/reviewPlan/ReviewPlanDiagnosisSnapshotBuilder.ts`：向诊断 AI 提供紧凑的程序指标和阻塞卡事实。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts`：计划创建、缺失分配和策略持久化测试。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStageEvaluator.test.ts`：新旧阶段评估分支测试。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanProgressAggregation.test.ts`：整体阶段指标映射测试。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts`：新阶段、重点卡、到期卡合并测试。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts`：创建到完成的完整生命周期测试。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanDiagnosisSnapshotBuilder.test.ts`：诊断输入最小化和失败兜底测试。

### 本轮 review-plan-generation 兜底与生命周期修补

以下路径是本轮新增或精确修改范围；不扩展到 diagnosis、adjustment、card-review：

#### 新建

- `src/renderer/application/domain/reviewPlan/reviewPlanGenerationFallback.ts`：纯函数创建确定性 fallback proposal 和结果元数据，不负责识别或捕获异常。
- `src/renderer/application/domain/reviewPlan/__test__/reviewPlanGenerationFallback.test.ts`：fallback helper 的确定性和全部确认卡保留测试。
- `src/shared/review-plan/reviewPlanPolicyParser.ts`：纯函数读取 policyJson、区分 legacy/invalid/unsupported，并定义稳定错误类型。
- `src/shared/review-plan/__test__/reviewPlanPolicyParser.test.ts`：空值、malformed、shape invalid、未知版本和合法策略测试。
- `src/renderer/features/reviewPlan/model/reviewPlanGenerationDisplay.ts`：纯函数选择 active bundle 与 Job notice 的展示优先级和警告文案。

#### 修改

- `src/shared/review-plan/generationTypes.ts`：加入 `resultMode` 与 `warningCode`，兼容旧任务缺失字段。
- `src/shared/review-plan/types.ts`：导出生成结果和策略错误类型。
- `src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`：只在 new-plan AI 请求/解析 hard failure 边界创建 fallback；补齐结果标记、全部 confirmed cards、空 `newCardIntents` 和 Job 级 regenerate 锁。
- `src/renderer/application/domain/reviewPlan/ReviewPlanGraphRunner.ts`：增加一次显式 `create_fallback_plan` 分支和 `fallbackApplied` 防循环；不吞 Artifact/DB/policy/commit 系统异常。
- `src/shared/review-plan/graphTypes.ts`：为 checkpoint 状态增加可选 `fallbackApplied`，保留现有 `operation/baseVersionId/retryCount/validationStatus` 字段。
- `src/main/reviewPlan/reviewPlanStoreCatalog.ts`：改用严格 policy parser，空白仍 legacy，其他错误抛稳定 code。
- `src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx`：active bundle 优先，queued/generating/failed Job 改为非阻塞提示，explicit Job 不覆盖可复习内容。
- `src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts`：映射 fallback warning 和明确失败文案。
- `src/renderer/features/reviewPlan/model/display/reviewPlanOverviewDisplayModel.ts`：为 Completeness 展示模型增加可选 fallback warning 元数据。
- `src/renderer/features/reviewPlan/ui/directions/ReviewPlanGenerationOverlay.tsx`：仅负责无 bundle 时的生成中/系统失败阻塞状态，不展示 active bundle 的 fallback warning。
- `src/renderer/features/reviewPlan/ui/overview/ReviewPlanCompleteness.tsx`：active bundle 上展示 fallback warningCode 和重新生成入口；不承担无 bundle 遮罩。
- `src/renderer/features/reviewPlan/hooks/useReviewPlanWorkspaceLoad.ts`：原样承接 policy invalid/unsupported 错误码。

#### 测试修改

- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts`：new-plan fallback、merge 保留旧版本、regenerate 幂等、不可变版本和真实 coverage/due_completion 摘要。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanGraphRunner.test.ts`：repair exhausted 走一次显式 fallback 分支、fallbackApplied 防循环、系统异常重新抛出。
- `src/main/reviewPlan/__test__/ReviewPlanStore.test.ts`：policyJson 读取错误传播和空值 legacy。
- `src/renderer/features/reviewPlan/model/__test__/reviewPlanOverviewMapper.test.ts`：fallback warning 与失败文案。
- `src/renderer/features/reviewPlan/ui/directions/__test__/ReviewPlanGenerationOverlay.test.tsx`：无 bundle 生成中/系统失败阻塞提示。
- `src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx`：active bundle 上 fallback warning、queued/failed 非阻塞提示。
- `src/renderer/features/reviewPlan/ui/overview/__storybooks__/reviewPlanOverviewStateFixtures.ts`：fallback warning 状态 fixture。
- `src/renderer/pages/__test__/ReviewPlanPage.container.test.tsx`：active bundle 与显式 queued/failed Job 共存时仍可复习，Job 只显示非阻塞提示。

## File Size and Split Recommendation

`ReviewPlanService.ts` 和 `ReviewPlanOverview.container.tsx` 本批只做局部接线，不进行大规模拆分，也不移动 diagnosis、adjustment、card-review 逻辑。允许的新增边界只有两个小型纯 helper：

- `reviewPlanGenerationFallback.ts`：只负责确定性 proposal 和结果元数据，不执行 AI 异常分类、Artifact/DB/commit IO。
- `reviewPlanGenerationDisplay.ts`：只负责 active bundle 与 Job notice 的优先级和文案映射，不启动请求、不改业务状态。
- `reviewPlanPolicyParser.ts`：只负责 policyJson 的 legacy/invalid/unsupported 解析，不执行数据库 IO。

后续任何 Service/Overview 拆分必须先获得新的范围批准；本批不得借机扩展模块边界。

---

### 任务 1：建立阶段策略类型和确定性编译器

**文件：**

- 创建：`src/shared/review-plan/stagePolicyTypes.ts`
- 修改：`src/shared/review-plan/planTypes.ts`
- 修改：`src/shared/review-plan/types.ts`
- 修改：`src/shared/review-plan/progressTypes.ts`
- 创建：`src/renderer/application/domain/reviewPlan/ReviewPlanStagePolicyCompiler.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStagePolicyCompiler.test.ts`

- [x] **步骤 1：编写失败测试**

覆盖：

- `baseline` 始终存在；
- 首次练习天数使用 `ceil(cardCount / floor(dailyMinutes / 4))`；
- 剩余时间不足时不生成后续模板；
- 新计划默认策略范围为 `all_cards`；
- 标准策略阈值固定且不读取 AI 结果；
- 旧阶段没有策略时返回 `legacy` 分支。

核心输入输出保持如下边界：

```ts
/** 编译阶段骨架和策略所需的用户配置。 */
interface CompileStagePolicyInput {
  /** 用户选择的卡片数量。 */
  cardCount: number;
  /** 计划持续自然日数。 */
  durationDays: number;
  /** 每日练习预算，单位分钟。 */
  dailyMinutes: number;
  /** 当前 FSRS 强度配置，仅作为输入记录。 */
  intensity: 'light' | 'standard' | 'intensive';
}
```

- [x] **步骤 2：运行目标测试确认失败**

运行：

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStagePolicyCompiler.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：因编译器和类型尚未实现而失败。

- [x] **步骤 3：实现最小类型和编译器**

实现固定模板和 `stage-policy-v1` 策略；阶段策略必须包含中文注释，且不能读取 AI 提案。

- [x] **步骤 4：运行目标测试确认通过**

运行同一步骤 2 命令，预期全部通过。

- [x] **步骤 5：提交独立功能**

```bash
git add src/shared/review-plan/stagePolicyTypes.ts src/shared/review-plan/planTypes.ts src/shared/review-plan/types.ts src/shared/review-plan/progressTypes.ts src/renderer/application/domain/reviewPlan/ReviewPlanStagePolicyCompiler.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStagePolicyCompiler.test.ts
git commit -m "feat(review-plan): 增加阶段策略编译器"
```

### 任务 2：实现整体掌握度和间隔回忆聚合

**文件：**

- 创建：`src/renderer/application/domain/reviewPlan/ReviewPlanMasteryAggregator.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanMasteryAggregator.test.ts`
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanStageEvaluator.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStageEvaluator.test.ts`

- [x] **步骤 1：编写失败测试**

覆盖：

- 空回答和放弃记录不计入覆盖；
- 自评映射为 `again=20、hard=50、good=75、easy=90`；
- AI 分数和自评同时存在时按 60/40 聚合；
- 只有一种来源时可以计算但标记低置信度；
- `weakCardRate` 按掌握度低于 60 计算；
- FSRS 日志存在到期后再次复习时计入间隔回忆；
- 新计划按全部卡片评估；旧计划继续按 `stageId` 评估；
- 阶段条件必须全部满足，不能只满足练习次数就解锁。

- [x] **步骤 2：串行运行目标测试确认失败**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanMasteryAggregator.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStageEvaluator.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：新聚合指标和新计划分支断言失败。

- [x] **步骤 3：实现聚合器和阶段评估分支**

新增纯函数聚合器；阶段评估器仅消费聚合结果，不调用 AI。新阶段使用 `policy.scope='all_cards'`，没有策略的旧阶段保留原逻辑。

- [x] **步骤 4：串行运行目标测试确认通过**

运行步骤 2 命令，预期全部通过。

- [x] **步骤 5：提交独立功能**

```bash
git add src/renderer/application/domain/reviewPlan/ReviewPlanMasteryAggregator.ts src/renderer/application/domain/reviewPlan/ReviewPlanStageEvaluator.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanMasteryAggregator.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStageEvaluator.test.ts
git commit -m "feat(review-plan): 按整体掌握度推进阶段"
```

### 任务 3：调整计划 AI 契约和归一化

**文件：**

- 修改：`src/lib/ai/taskSpecs/reviewPlanTaskSpecs.ts`
- 创建：`src/lib/ai/taskSpecs/__test__/reviewPlanTaskSpecs.test.ts`
- 修改：`src/renderer/application/domain/reviewPlan/normalizeReviewPlanProposal.ts`
- 修改：`src/shared/review-plan/completeness.ts`
- 测试：`src/shared/review-plan/__test__/completeness.test.ts`

- [x] **步骤 1：编写失败测试**

断言：

- AI 请求输入包含程序阶段骨架；
- AI 输出阶段数量必须与骨架一致；
- 重复或未知重点 ID 被过滤并记录警告；
- `relatedEvidenceIds` 不再要求覆盖全部证据且不再要求唯一归属；
- AI 的 `successCriteria` 不影响程序策略完整度；
- 语义字段缺失时仍能进入程序默认策略；
- 新完整度校验要求全部用户确认卡片存在，而不是要求 AI `cardAssignments` 完整。

- [x] **步骤 2：串行运行目标测试确认失败**

```bash
pnpm exec vitest run src/lib/ai/taskSpecs/__test__/reviewPlanTaskSpecs.test.ts src/shared/review-plan/__test__/completeness.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

- [x] **步骤 3：修改 prompt、Schema 和归一化**

prompt 只要求 AI 补充阶段语义；程序骨架、模板和策略以受信输入传入。保留旧字段解析能力，但明确 `successCriteria` 仅用于产物追溯。

- [x] **步骤 4：串行运行目标测试确认通过**

运行步骤 2 命令，预期全部通过。

- [x] **步骤 5：提交独立功能**

```bash
git add src/lib/ai/taskSpecs/reviewPlanTaskSpecs.ts src/lib/ai/taskSpecs/__test__/reviewPlanTaskSpecs.test.ts src/renderer/application/domain/reviewPlan/normalizeReviewPlanProposal.ts src/shared/review-plan/completeness.ts src/shared/review-plan/__test__/completeness.test.ts
git commit -m "refactor(review-plan): 分离阶段语义与执行规则"
```

### 任务 4：编译并持久化新计划，兼容旧版本

**文件：**

- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts`

- [x] **步骤 1：编写失败测试**

覆盖：

- 计划生成前先创建阶段骨架；
- AI 缺少 `cardAssignments` 时，用户确认的所有卡片仍各持久化一次；
- AI 重复重点卡不会生成重复计划卡；
- 新阶段保存 `stagePolicy`；
- 旧计划读取时没有策略仍可完成原有生命周期；
- 新计划的 `stageId` 只作为重点阶段提示，不限制整体阶段评估；
- 计划生成失败时不破坏已有版本。

- [x] **步骤 2：串行运行目标测试确认失败**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

- [x] **步骤 3：实现服务编译和兼容分支**

在 `persistValidatedPlan` 前编译策略；以用户确认卡片为持久化真相，AI assignment 只提供优先级和重点阶段提示；保留旧版本的无策略读取路径。

- [x] **步骤 4：串行运行目标测试确认通过**

运行步骤 2 命令，预期全部通过。

- [x] **步骤 5：提交独立功能**

```bash
git add src/renderer/application/domain/reviewPlan/ReviewPlanService.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts
git commit -m "feat(review-plan): 编译并持久化阶段策略"
```

### 任务 5：接入队列、未来负载和总览聚合

**文件：**

- 修改：`src/renderer/application/domain/reviewPlan/ReviewQueueService.ts`
- 修改：`src/renderer/application/domain/reviewPlan/reviewPlanProgressAggregation.ts`
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanFutureLoadService.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanProgressAggregation.test.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanFutureLoadService.test.ts`

- [x] **步骤 1：编写失败测试**

覆盖：

- 新计划未练习卡按计划预算进入当前阶段队列；
- AI 重点卡只提升排序，不强制重复所有卡；
- 任何阶段的 FSRS 到期卡都能回队；
- 阶段切换不重置记忆状态和到期时间；
- 总览显示整体覆盖度、掌握度、弱卡比例和当前阶段；
- 未来负载区分“首次排期”和“FSRS 到期”；
- 旧计划队列结果保持不变。

- [x] **步骤 2：串行运行目标测试确认失败**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanProgressAggregation.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanFutureLoadService.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

- [x] **步骤 3：实现新策略分支**

新计划按全部计划卡片评估；队列将当前阶段重点、未练习卡和跨阶段 FSRS 到期卡合并并去重。旧版本维持原阶段卡片筛选。

- [x] **步骤 4：串行运行目标测试确认通过**

运行步骤 2 命令，预期全部通过。

- [x] **步骤 5：提交独立功能**

```bash
git add src/renderer/application/domain/reviewPlan/ReviewQueueService.ts src/renderer/application/domain/reviewPlan/reviewPlanProgressAggregation.ts src/renderer/application/domain/reviewPlan/ReviewPlanFutureLoadService.ts src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanProgressAggregation.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanFutureLoadService.test.ts
git commit -m "feat(review-plan): 合并阶段与FSRS队列"
```

### 任务 6：完善 AI 诊断输入边界

**文件：**

- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanDiagnosisSnapshotBuilder.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanDiagnosisSnapshotBuilder.test.ts`
- 修改：现有复习计划诊断 TaskSpec（仅在输入字段缺失时调整）
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanAiDiagnosisService.test.ts`

- [x] **步骤 1：编写失败测试**

断言诊断输入只包含：

- 当前阶段模板和目标；
- 程序计算的覆盖度、掌握度、弱卡比例和间隔回忆覆盖度；
- 有限数量的阻塞卡事实；
- 必要的单卡复盘摘要。

断言诊断输出只能更新解释、重点建议和调整提案，不能改变程序阶段状态。

- [x] **步骤 2：串行运行目标测试确认失败**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanDiagnosisSnapshotBuilder.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanAiDiagnosisService.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

- [x] **步骤 3：实现最小诊断输入调整**

复用现有紧凑快照和统一 AI 请求链路；不新增每次练习自动调用 AI 的路径。

- [x] **步骤 4：串行运行目标测试确认通过**

运行步骤 2 命令，预期全部通过。

- [x] **步骤 5：提交独立功能**

```bash
git add src/renderer/application/domain/reviewPlan/ReviewPlanDiagnosisSnapshotBuilder.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanDiagnosisSnapshotBuilder.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanAiDiagnosisService.test.ts
git commit -m "fix(review-plan): 收紧阶段诊断输入边界"
```

### 任务 7：阶段策略基线验证记录（已完成，不纳入本轮执行）

**文件：**

- 验证：所有本计划修改文件和新增测试。

- [x] **步骤 1：串行运行复习计划领域测试**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__ --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：复习计划领域测试全部通过。

- [x] **步骤 2：运行类型、lint 和结构检查**

```bash
pnpm run typecheck
pnpm run lint
pnpm run lint:structure
git diff --check
```

- [x] **步骤 3：检查工作树并提交验证结果**

```bash
git status --short
git log --oneline -8
```

基线记录提交示例（本轮不重复执行）：

```bash
git commit -m "chore(review-plan): 记录阶段策略基线验证"
```

## 本轮新增任务：review-plan-generation 兜底与生命周期

### 任务 8：建立生成结果契约和确定性 fallback helper

**文件：**

- 创建：`src/renderer/application/domain/reviewPlan/reviewPlanGenerationFallback.ts`
- 创建：`src/renderer/application/domain/reviewPlan/__test__/reviewPlanGenerationFallback.test.ts`
- 修改：`src/shared/review-plan/generationTypes.ts`
- 修改：`src/shared/review-plan/types.ts`

- [x] **步骤 1：先写红测，锁定纯 helper 的结果边界**

测试必须断言同一输入每次产生相同的标题、目标、阶段顺序和说明；fallback 保留全部 confirmed card，`newCardIntents` 恒为空数组，不执行 IO。异常分类不属于该 helper，由 Service 的单次 AI await 边界负责。

```ts
it('按 skeleton 生成确定性 proposal 并保留全部确认卡', () => {
  const first = createSystemFallbackProposal(input);
  const second = createSystemFallbackProposal(input);
  expect(second).toEqual(first);
  expect(first.newCardIntents).toEqual([]);
  expect(first.cardAssignments).toHaveLength(input.confirmedCards.length);
});
```

- [x] **步骤 2：串行运行 helper 红测**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/reviewPlanGenerationFallback.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：因结果类型和 fallback builder 尚未实现而失败。

- [x] **步骤 3：实现最小共享类型和纯 helper**

```ts
interface SystemFallbackProposalInput {
  direction: Pick<
    ReviewPlanCreationDirection,
    'title' | 'reason' | 'expectedOutcome' | 'focusDimensions'
  >;
  stageSkeleton: [
    ReviewPlanStageSkeleton,
    ...ReviewPlanStageSkeleton[],
  ];
  confirmedCards: Array<
    Pick<ConfirmDirectionCardInput, 'priority' | 'reviewFocus'>
  >;
  goal?: string;
  durationDays: number;
  dailyMinutes: number;
}

export type ReviewPlanGenerationResultMode =
  | 'ai_generated'
  | 'system_fallback';
export type ReviewPlanGenerationWarningCode =
  | 'review_plan_ai_generation_fallback';

const FALLBACK_STAGE_TITLES: Record<
  ReviewPlanStageTemplate,
  string
> = {
  baseline: '建立基线',
  stabilize: '稳定掌握',
  transfer: '迁移验证',
};

export const createSystemFallbackProposal = (
  input: SystemFallbackProposalInput
): ReviewPlanProposal => {
  const evidenceIds = input.confirmedCards.map((_, index) => `Q${index + 1}`);
  const firstStageOrder = input.stageSkeleton[0].order;
  const focusAreas =
    input.direction.focusDimensions.length > 0
      ? [...input.direction.focusDimensions]
      : ['已确认训练方向'];
  return {
    title: `${input.direction.title}复习计划`,
    goal: input.goal || input.direction.expectedOutcome,
    rationale:
      input.direction.reason ||
      'AI 生成不可用，已根据程序阶段骨架创建可执行复习计划。',
    suggestedDurationDays: input.durationDays,
    suggestedDailyMinutes: input.dailyMinutes,
    stages: input.stageSkeleton.map((stage, index) => ({
      order: stage.order,
      title: FALLBACK_STAGE_TITLES[stage.template],
      objective: stage.policySummary,
      focusAreas: [...focusAreas],
      relatedEvidenceIds: index === 0 ? evidenceIds : [],
      successCriteria: [],
    })),
    cardAssignments: input.confirmedCards.map((card, index) => ({
      evidenceId: `Q${index + 1}`,
      stageOrder: firstStageOrder,
      priority: card.priority,
      reason: card.reviewFocus || '纳入已确认训练方向',
    })),
    newCardIntents: [],
    successCriteria: [],
  };
};
```

`SystemFallbackProposalInput` 的 `goal` 来自用户 override（缺失时使用方向预期结果），`durationDays/dailyMinutes` 必须是 Service 已归一化的正整数；`stageSkeleton` 必须来自程序编译结果且至少包含首阶段；`confirmedCards` 只携带用户确认的真实卡片优先级和复习重点。`ReviewPlanCreationDirection`、`ReviewPlanStageSkeleton`、`ReviewPlanStageTemplate` 和 `ConfirmDirectionCardInput` 分别复用现有共享/Service 类型，不重新发明字段。

helper 不声明或捕获额外的 typed error；旧 Job 读取时 `resultMode` 允许缺失，新写入的成功 Job 必须显式填入。Service 只在初次 new-plan 的 `await deps.generateProposal(...)` catch 中把 rejection 视作 AI 请求/解析失败，其他 IO 不进入该 catch。

- [x] **步骤 4：重新运行 helper 绿测**

运行步骤 2 的同一命令，预期全部通过；`git diff --check` 不应报告空白错误。

- [x] **步骤 5：提交契约和 helper**

```bash
git add src/renderer/application/domain/reviewPlan/reviewPlanGenerationFallback.ts src/renderer/application/domain/reviewPlan/__test__/reviewPlanGenerationFallback.test.ts src/shared/review-plan/generationTypes.ts src/shared/review-plan/types.ts
git commit -m "feat(review-plan): 增加生成兜底结果契约"
```

### 任务 9：在 Service/Graph 接入新计划 fallback 并保护系统错误

**文件：**

- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanGraphRunner.ts`
- 修改：`src/shared/review-plan/graphTypes.ts`
- 修改：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts`
- 修改：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanGraphRunner.test.ts`

- [x] **步骤 1：写红测覆盖全部成功/失败分支**

至少新增以下断言：

1. 没有 active bundle 的初次 `new_plan` 在 `await deps.generateProposal(...)` reject 时生成 `succeeded + resultMode='system_fallback' + warningCode`，版本 `createdBy='system'`，所有 confirmed cards 存在，`newCardIntents=[]`。
   request rejection 和 parse rejection 各有一个独立用例，均只能覆盖这一个 await。
2. 正常 AI 成功生成 `succeeded + resultMode='ai_generated'`，版本 `createdBy='ai'`。
3. fallback proposal 之后的 Artifact 保存、数据库读写、validate 或 commit 抛错时，completion reject，Job 为 failed，绝不报告 fallback succeeded；已有 fallback bundle 的 regenerate rejection 同样为 failed，不再自动创建第二个 fallback。
4. `existing_plan` AI hard failure 只标记 Job failed，旧 `version.id`、cards、练习和 FSRS 事实完全不变。
5. AI 输出经一次 repair 仍 `blocked` 时，Graph 显式进入 `create_fallback_plan`，设置 `fallbackApplied=true` 后重新 validate/commit；fallback 自身 blocked 或持久化失败时只进入 `mark_generation_failed`，不循环。
6. Graph runner 的系统异常在 `markGenerationFailed` 后继续 reject；测试不能只检查返回 `validationStatus='blocked'`。

```ts
deps.generateProposal.mockRejectedValueOnce(new Error('provider_parse_failed'));
const result = await service.confirmDirection(newPlanInput);
expect(result?.version.createdBy).toBe('system');
expect(await facade.getGenerationJob(jobId)).toMatchObject({
  status: 'succeeded',
  resultMode: 'system_fallback',
  warningCode: 'review_plan_ai_generation_fallback',
});
```

- [x] **步骤 2：串行运行 Service/Graph 红测**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanGraphRunner.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：当前实现会把初次 AI rejection 直接标成 failed、repair exhausted 直接失败且没有 fallbackApplied 分支，且没有 resultMode/createdBy 区分，因此断言失败。

- [x] **步骤 3：按唯一 catch 边界实现**

`ReviewPlanService` 只包围初次、无 active bundle 任务的 `deps.generateProposal` await；不引入未存在的 typed error：

```ts
let proposal: ReviewPlanProposal;
let resultMode: ReviewPlanGenerationResultMode = 'ai_generated';
let warningCode: ReviewPlanGenerationWarningCode | undefined;
let fallbackApplied = false;
try {
  proposal = await deps.generateProposal(taskInput);
} catch (error) {
  if (operation !== 'initialize' || existing || baseVersionId !== undefined) {
    throw error;
  }
  proposal = createSystemFallbackProposal(fallbackInput);
  resultMode = 'system_fallback';
  warningCode = 'review_plan_ai_generation_fallback';
  fallbackApplied = true;
}
```

其余 `normalizeReviewPlanProposal`、Artifact `save`、policy 读取、`validateArtifact`、`commitPlanVersion` 不在该 catch 内。commit 完成后才把 Job 写为 succeeded，并使用对应 `resultMode` 与 `warningCode`；版本 `createdBy` 与 resultMode 同步。`persistValidatedPlan(state)` 以 `state.fallbackApplied === true` 决定 `system_fallback/system`，因此初次 request/parse fallback 和 repair-exhausted fallback 使用同一终态标记。`ReviewPlanGraphRunner` 的 `generate_plan` 返回 `{ proposalArtifactId, fallbackApplied }`；一次 repair 仍 blocked 时，只有 `initialize + baseVersionId===undefined + fallbackApplied!==true` 才走 `create_fallback_plan` 节点。节点调用 `createAndPersistFallbackArtifact`，写入 `fallbackApplied=true` 后回到 validate；fallback validate/save/commit 失败只能走 `mark_generation_failed`。Graph invoke catch 标记失败和 checkpoint 后重新抛出原系统异常。

Graph 状态类型必须在 `src/shared/review-plan/graphTypes.ts` 增加：

```ts
export interface ReviewPlanGraphState {
  // 既有字段保持不变
  fallbackApplied?: boolean;
}

interface ReviewPlanGraphRunnerDependencies {
  generateAndPersistArtifact: (
    state: ReviewPlanGraphState
  ) => Promise<{ proposalArtifactId: string; fallbackApplied?: boolean }>;
  createAndPersistFallbackArtifact: (
    state: ReviewPlanGraphState
  ) => Promise<string>;
}
```

旧 checkpoint 缺失 `fallbackApplied` 时按 `false` 处理；恢复仍从冻结 Job 输入重放，不增加 DB migration。当前 `graphSchemaVersion` 固定值不因这个可选兼容字段升级。

`ReviewPlanGraphRunner.ts` 顶部的 LangGraph `Annotation.Root` 也必须声明 `fallbackApplied: Annotation<boolean | undefined>`，否则 checkpoint 类型与运行时状态会分叉。

`generate_plan` 节点直接承接 Service 返回值，不再把 fallback 标记丢掉：

```ts
const generated = await deps.generateAndPersistArtifact(state);
return {
  proposalArtifactId: generated.proposalArtifactId,
  fallbackApplied: generated.fallbackApplied,
  validationStatus: 'pending' as const,
};
```

Runner 条件边必须锁定一次 fallback：

```ts
if (state.validationStatus === 'valid') return 'persist_plan_version';
if (state.fallbackApplied) return 'mark_generation_failed';
if (state.retryCount < 1) return 'prepare_repair';
return canFallback(state) ? 'create_fallback_plan' : 'mark_generation_failed';
```

- [x] **步骤 4：串行运行 Service/Graph 绿测**

运行步骤 2 的同一命令，预期 fallback、正常成功、系统错误、existing-plan 保留旧版本、repair-exhausted fallback 和 fallback 自身失败测试全部通过。

- [x] **步骤 5：提交生成边界**

```bash
git add src/renderer/application/domain/reviewPlan/ReviewPlanService.ts src/renderer/application/domain/reviewPlan/ReviewPlanGraphRunner.ts src/shared/review-plan/graphTypes.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanGraphRunner.test.ts
git commit -m "fix(review-plan): 为新计划增加硬失败兜底"
```

### 任务 10：实现 regenerate Job 级幂等和不可变版本保护

**文件：**

- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`
- 修改：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts`

- [x] **步骤 1：写并发和版本生命周期红测**

测试使用同一个 failed/succeeded Job，同时调用两次 `regenerateGenerationJob(jobId)`，让生成器通过可控 Promise 暂停；断言两次返回同一个 completion，`generateProposal` 和 `commitPlanVersion` 各调用一次。另测：

- fallback active bundle 上 regenerate 成功写入新的 `version.id`、递增 `versionNumber` 和正确 `expectedBaseVersionId`，旧 bundle 不变；
- fallback active bundle 上 regenerate 的 AI hard failure 只把 Job 标为 failed，不再创建第二个 fallback，旧 fallback 与进度保持不变；
- regenerate 失败时 active fallback 的 version/cards/stage 与练习/FSRS 事实仍可读取；
- retry/regenerate/restart 的重复调用不会互相把首个成功 Job 改成 failed。

```ts
const first = service.regenerateGenerationJob(job.id);
const second = service.regenerateGenerationJob(job.id);
expect((await first).completion).toBe((await second).completion);
await Promise.all([(await first).completion, (await second).completion]);
expect(deps.generateProposal).toHaveBeenCalledTimes(1);
expect(facade.commitPlanVersion).toHaveBeenCalledTimes(1);
```

- [x] **步骤 2：串行运行并发红测**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：当前 regenerate 没有 Job 级 in-flight guard，重复调用会产生两个 requestId/执行链，断言失败。

- [x] **步骤 3：增加最小 Job 级锁并保持旧 bundle**

新增 `inFlightRestarts`（Job id → `Promise<ReviewPlanGenerationHandle>`）作为 restart 入口的运行时 Map；`retryGenerationJob` 和 `regenerateGenerationJob` 在第一次 `await getGenerationJob` 之前先检查并登记 Promise，将“读取→写 queued→启动 execute”整体放入同一个 Job 级 Promise，已存在 Promise 直接返回。`inFlightGenerations` 继续保护已启动的执行链。锁只保证同一 Renderer 进程，不能声称跨进程分布式幂等。

```ts
public regenerateGenerationJob(jobId: string): Promise<ReviewPlanGenerationHandle> {
  const inFlight = this.inFlightRestarts.get(jobId);
  if (inFlight) return inFlight;
  const restart = this.restartGenerationJobOnce(jobId, false);
  this.inFlightRestarts.set(jobId, restart);
  void restart.then(
    () => this.inFlightRestarts.delete(jobId),
    () => this.inFlightRestarts.delete(jobId)
  );
  return restart;
}

const completion = this.executeDirectionConfirmation(input, retryJob);
return {
  planId: previous.planId,
  jobId: previous.id,
  completion: this.trackGeneration(previous.id, completion),
};
```

成功 commit 的 `expectedBaseVersionId` 必须来自启动前 active bundle；失败不调用 `updatePlanStatus('generation_failed')` 覆盖已有版本。

- [x] **步骤 4：串行运行并发绿测**

运行步骤 2 的同一命令，预期只生成/提交一次，成功新版本不可变，失败保留 fallback 和进度。

- [x] **步骤 5：提交 regenerate 约束**

```bash
git add src/renderer/application/domain/reviewPlan/ReviewPlanService.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts
git commit -m "fix(review-plan): 保证重生成任务级幂等"
```

### 任务 11：严格解析 policyJson 并传播稳定错误

**文件：**

- 创建：`src/shared/review-plan/reviewPlanPolicyParser.ts`
- 创建：`src/shared/review-plan/__test__/reviewPlanPolicyParser.test.ts`
- 修改：`src/shared/review-plan/types.ts`
- 修改：`src/main/reviewPlan/reviewPlanStoreCatalog.ts`
- 修改：`src/main/reviewPlan/__test__/ReviewPlanStore.test.ts`

- [x] **步骤 1：写 parser 和 Store 红测**

使用同一 `PolicyReadContext` 断言：`NULL`/空白返回 `undefined`；malformed JSON 与已知版本 shape/range 非法抛 `review_plan_policy_invalid`；可解析但 `policyVersion='stage-policy-v2'` 抛 `review_plan_policy_version_unsupported`；合法 `stage-policy-v1` 返回策略。Store 读取坏列时必须 reject 相同错误码，不得返回 legacy。

- [x] **步骤 2：串行运行 parser/Store 红测**

```bash
pnpm exec vitest run src/shared/review-plan/__test__/reviewPlanPolicyParser.test.ts src/main/reviewPlan/__test__/ReviewPlanStore.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：现有 `parseStagePolicy` 会把 malformed、shape invalid 和未知版本全部静默成 undefined，因此 invalid/unsupported 断言失败。

- [x] **步骤 3：实现无静默降级的纯 parser**

```ts
if (value == null || (typeof value === 'string' && value.trim() === '')) return undefined;
if (typeof value !== 'string') throw invalid(context);
let parsed: unknown;
try { parsed = JSON.parse(value); } catch { throw invalid(context); }
if (!isRecord(parsed)) throw invalid(context);
if (typeof parsed.policyVersion !== 'string') throw invalid(context);
if (parsed.policyVersion !== 'stage-policy-v1') throw unsupported(context);
if (!isReviewPlanStagePolicy(parsed)) throw invalid(context);
return parsed;
```

错误对象只保留 `code` 与 plan/version/stage context，不携带原始 JSON。Store catalog 直接调用 parser；Service 不把 `ReviewPlanPolicyReadError` 识别成 AI hard failure。

- [x] **步骤 4：串行运行 parser/Store 绿测**

运行步骤 2 的同一命令，预期五类 parser 输入和 Store 错误传播全部通过。

- [x] **步骤 5：提交策略读取边界**

```bash
git add src/shared/review-plan/reviewPlanPolicyParser.ts src/shared/review-plan/__test__/reviewPlanPolicyParser.test.ts src/shared/review-plan/types.ts src/main/reviewPlan/reviewPlanStoreCatalog.ts src/main/reviewPlan/__test__/ReviewPlanStore.test.ts
git commit -m "fix(review-plan): 严格承接阶段策略读取错误"
```

### 任务 12：修复摘要 coverage/due_completion 和总览非阻塞优先级

**文件：**

- 创建：`src/renderer/features/reviewPlan/model/reviewPlanGenerationDisplay.ts`
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`
- 修改：`src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/display/reviewPlanOverviewDisplayModel.ts`
- 修改：`src/renderer/features/reviewPlan/ui/overview/ReviewPlanCompleteness.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/directions/ReviewPlanGenerationOverlay.tsx`
- 修改：`src/renderer/features/reviewPlan/model/__test__/reviewPlanOverviewMapper.test.ts`
- 修改：`src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/overview/__storybooks__/reviewPlanOverviewStateFixtures.ts`
- 修改：`src/renderer/features/reviewPlan/ui/directions/__test__/ReviewPlanGenerationOverlay.test.tsx`
- 修改：`src/renderer/pages/__test__/ReviewPlanPage.container.test.tsx`
- 修改：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts`

- [x] **步骤 1：写 UI/摘要红测**

测试必须覆盖：baseline 卡片数大于 10 时摘要为真实 80% coverage，10 张及以下为 100%；transfer 摘要明确“到期卡完成率 100%，无到期卡视为满足”；active bundle + explicit queued/generating/failed Job 仍渲染 bundle 和进度，Job 只显示非阻塞 notice；`ReviewPlanCompleteness.tsx` 在 active bundle 的完整度区域显示 fallback warningCode 对应文案；无 bundle 时 Overlay 只显示生成中或系统失败。

```ts
expect(createStagePolicySummary(baselineWith11Cards)).toContain('有效覆盖率至少 80%');
expect(createStagePolicySummary(transferStage)).toContain('到期卡完成率达到 100%');
expect(resolveReviewPlanGenerationDisplay({ bundle, job: queuedJob })).toMatchObject({
  primary: 'bundle',
  notice: 'generation_queued',
});
expect(renderCompleteness({ resultMode: 'system_fallback' }).textContent)
  .toContain('AI 生成失败，已创建系统兜底计划');
```

展示模型和组件的最小字段边界：

```ts
type AvailableReviewPlanCompleteness = Extract<
  ReviewPlanCompletenessDisplayModel,
  { status: 'available' }
>;
type ReviewPlanCompletenessWithWarning = AvailableReviewPlanCompleteness & {
  resultMode?: 'ai_generated' | 'system_fallback';
  warningCode?: 'review_plan_ai_generation_fallback';
};

const warning =
  completeness.resultMode === 'system_fallback'
    ? 'AI 生成失败，已创建系统兜底计划；可重新生成计划。'
    : undefined;
```

- [x] **步骤 2：串行运行 UI/摘要红测**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/features/reviewPlan/model/__test__/reviewPlanOverviewMapper.test.ts src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx src/renderer/features/reviewPlan/ui/directions/__test__/ReviewPlanGenerationOverlay.test.tsx src/renderer/pages/__test__/ReviewPlanPage.container.test.tsx --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：当前 baseline 文案硬编码“全卡”、transfer 缺少 due_completion，explicit Job 会覆盖 bundle，且 active bundle 的完整度区域没有 fallback warning。

- [x] **步骤 3：实现纯显示 helper 和最小容器调整**

```ts
const resolveReviewPlanGenerationDisplay = ({ bundle, job }: Input) =>
  bundle
    ? { primary: 'bundle' as const, notice: job ? toNonBlockingNotice(job) : undefined }
    : { primary: 'job' as const, notice: undefined };
```

Service 的摘要使用 `Math.round(policy.minCoverage * 100)`；transfer 追加固定 due_completion 说明。Overview 只在没有 bundle 时使用 Job 作为 primary model；queued/generating/failed 都不再触发全局 blocking overlay。`ReviewPlanCompleteness.tsx` 在 active bundle 的完整度区域显示 fallback warningCode 和重生成入口；Overlay 只负责无 bundle 的生成中或系统失败。Mapper 对 fallback succeeded 与系统失败使用不同中文文案，warningCode 原样可追踪但不显示底层异常。

- [x] **步骤 4：串行运行 UI/摘要绿测**

运行步骤 2 的同一命令，预期覆盖率、due_completion、bundle 优先级、Completeness fallback warning 和无 bundle 系统失败提示全部通过。

- [x] **步骤 5：提交用户可见状态**

```bash
git add src/renderer/application/domain/reviewPlan/ReviewPlanService.ts src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx src/renderer/features/reviewPlan/model/reviewPlanGenerationDisplay.ts src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts src/renderer/features/reviewPlan/model/display/reviewPlanOverviewDisplayModel.ts src/renderer/features/reviewPlan/ui/overview/ReviewPlanCompleteness.tsx src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx src/renderer/features/reviewPlan/ui/overview/__storybooks__/reviewPlanOverviewStateFixtures.ts src/renderer/features/reviewPlan/ui/directions/ReviewPlanGenerationOverlay.tsx src/renderer/features/reviewPlan/model/__test__/reviewPlanOverviewMapper.test.ts src/renderer/features/reviewPlan/ui/directions/__test__/ReviewPlanGenerationOverlay.test.tsx src/renderer/pages/__test__/ReviewPlanPage.container.test.tsx src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts
git commit -m "fix(review-plan): 保留活动版本并提示兜底状态"
```

### 任务 13：承接 policy 错误到工作区并完成交付前扫描

**文件：**

- 修改：`src/renderer/features/reviewPlan/hooks/useReviewPlanWorkspaceLoad.ts`
- 修改：`src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx`

- [x] **步骤 1：写错误承接红测**

让 `facade.getCurrentPlanBundle` 抛 `review_plan_policy_invalid` 或 `review_plan_policy_version_unsupported`，断言状态保留稳定 errorCode，页面显示“策略损坏/版本不受支持，请修复数据或重新载入”，而不是空策略 legacy 或通用成功页面。

- [x] **步骤 2：串行运行错误承接红测**

```bash
pnpm exec vitest run src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx src/renderer/pages/__test__/ReviewPlanPage.container.test.tsx --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

- [x] **步骤 3：实现稳定错误映射**

`ReviewPlanWorkspaceLoadState.error` 扩展为 `'load_failed' | 'review_plan_policy_invalid' | 'review_plan_policy_version_unsupported'`；catch 只映射已知错误码，其他异常仍为 `load_failed`。不捕获并转换成 AI fallback，也不把 policy 错误当成空 bundle。

```ts
const toWorkspaceLoadError = (
  error: unknown
): ReviewPlanWorkspaceLoadState['error'] =>
  error instanceof ReviewPlanPolicyReadError
    ? error.code
    : 'load_failed';
```

- [x] **步骤 4：串行运行错误承接绿测**

运行步骤 2 的同一命令，预期两个 policy 错误码在 hook、container 和页面状态中保持一致。

- [x] **步骤 5：提交错误承接**

```bash
git add src/renderer/features/reviewPlan/hooks/useReviewPlanWorkspaceLoad.ts src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx
git commit -m "fix(review-plan): 保留策略读取错误语义"
```

### 任务 14：串行回归、最多一次全量测试和文档扫描

**文件：**

- 验证：本轮任务 8–13 列出的全部实现与测试文件。
- 验证：`docs/superpowers/specs/2026-08-11-review-plan-stage-policy-design.md`。
- 验证：`docs/superpowers/plans/2026-08-11-review-plan-stage-policy.md`。

- [x] **步骤 1：串行运行本轮定向领域测试**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/reviewPlanGenerationFallback.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanGraphRunner.test.ts src/shared/review-plan/__test__/reviewPlanPolicyParser.test.ts src/main/reviewPlan/__test__/ReviewPlanStore.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

- [x] **步骤 2：串行运行本轮 UI 定向测试**

```bash
pnpm exec vitest run src/renderer/features/reviewPlan/model/__test__/reviewPlanOverviewMapper.test.ts src/renderer/features/reviewPlan/ui/directions/__test__/ReviewPlanGenerationOverlay.test.tsx src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx src/renderer/pages/__test__/ReviewPlanPage.container.test.tsx src/renderer/pages/__test__/ReviewPlanWorkspace.container.test.tsx --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

- [x] **步骤 3：运行类型、lint、结构和文档占位符扫描**

```bash
pnpm run typecheck
pnpm run lint
pnpm run lint:structure
git diff --check
```

实际结果：`pnpm run typecheck` 通过；`pnpm run lint` 通过（2086 files checked）；`pnpm run lint:structure` 通过；`git diff --check` 无输出。两份文档中的执行状态、错误码、验证命令和结果均已改为具体表述。

- [x] **步骤 4：最终最多运行一次 full test**

只有定向测试、类型、lint 和结构检查都完成后才允许运行一次：

```bash
pnpm exec vitest run --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

本步骤是本计划唯一的 full test；不再追加第二次全量测试。

实际结果：唯一一次全量串行 Vitest 通过（948 个文件通过、3 个跳过；6292 个测试通过、7 个跳过；exit 0）。

- [x] **步骤 5：记录证据并提交计划范围内变更**

```bash
git status --short
git diff --stat -- docs/superpowers/specs/2026-08-11-review-plan-stage-policy-design.md docs/superpowers/plans/2026-08-11-review-plan-stage-policy.md
git commit -m "docs(review-plan): 固化生成兜底实施计划"
```

提交前只确认本计划列出的业务文件与两份文档发生变化；本轮文档编辑本身不运行这些测试，也不宣称任何测试已通过。

本轮实现提交已完成；本次文档收口按委派要求不在子任务中执行 commit，由父 Agent 审阅后统一提交文档变更。

### 本轮任务 8–14 验证证据（2026-08-12）

- 定向领域：5 个文件、69 个测试通过。
- 定向 UI/页面：5 个文件、71 个测试通过。
- `pnpm run typecheck`：通过。
- `pnpm run lint`：通过，检查 2086 个文件。
- `pnpm run lint:structure`：通过。
- 唯一一次全量串行命令 `pnpm exec vitest run --maxWorkers=1 --minWorkers=1 --no-file-parallelism`：948 个文件通过、3 个跳过；6292 个测试通过、7 个跳过；exit 0。
- 测试输出中的既有非阻塞 stderr 噪声包括 i18n missing keys、React act/flushSync 提示以及 canvas/ECharts 环境提示；本轮不宣称这些噪声由本改动引入，也不宣称已修复。

### 历史基线证据（任务 8–14 实施前）

- 阶段策略基线任务 1–7 的既有证据：复习计划领域测试 33 个测试文件通过、171 个测试通过；全量测试 938 个测试文件通过、3 个跳过，6180 个测试通过、7 个跳过。
- 基线证据还记录了 `pnpm run typecheck`、`pnpm run lint`、`pnpm run lint:structure` 和 `git diff --check` 的通过结果。

### 任务 15（已实现）：真实验收返修——Provider/模型配置错误不创建 fallback

**目标：** 依据实际执行阶段和结构化错误码区分 selection/configuration failure 与真正的 provider request/parse failure；前者失败并通知设置，后者保持任务 8–14 的 system fallback 语义。首次确认和 regenerate 必须共用同一分类、通知和冻结输入 retry 路径；不增加登录前置判断，不做 UI 静态 settings 预检。

**文件：**

- 创建：`src/shared/review-plan/reviewPlanGenerationErrorPolicy.ts`（无 IO 的纯 predicate，供 Service 与 preload runtime 共用）。
- 创建：`src/shared/review-plan/__test__/reviewPlanGenerationErrorPolicy.test.ts`。
- 修改：`src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts`（selection 阶段向上层保留非敏感 `phase` 与结构化错误码，不再丢失阶段）。
- 修改：`src/preload/ai/request/__test__/aiGenerateAnswerExecutionFailureHandling.test.ts`。
- 修改：`src/preload/ai/request/__test__/aiGenerateAnswerSelection.test.ts`（本地 Provider 无登录前置阻断的执行选择回归）。
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`（注入现有 NotificationCenter；配置错误 Job failed、不创建 fallback、发送通知并保留冻结输入）。
- 修改：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts`。
- 修改：`src/renderer/application/runtime/bootstrap/reviewPlanRuntime.ts`（把 `getNotificationRuntime().center` 注入 Service）。
- 修改：`src/renderer/application/domain/replay/review/ReplayReviewAiExecutor.ts`（debug 错误保留结构化 `code/reason/phase`）。
- 修改：`src/renderer/application/domain/replay/review/__test__/ReplayReviewAiExecutor.test.ts`。
- 验证既有通知契约：`src/renderer/application/domain/notification/__test__/notificationMappings.test.ts`（不改变既有 `open_settings` 映射）。

#### 任务 15 TDD 红→绿证据

- 红证据：共享 policy 模块缺失；selection 错误上抛时缺少 `phase`；Service 将 selection 配置错误误判为 fallback 且没有通知；debug 错误序列化丢失 `code/reason/phase` 结构字段并降格为 `[object Object]`。
- 绿证据：任务 15 定向串行回归覆盖 6 个文件、109 个测试，全部通过；`pnpm run typecheck` 通过；`git diff --check` 无输出。
- 范围说明：本轮未运行全量测试，不对全量测试作通过声明。

- [x] **步骤 1：先写共享 predicate 与 runtime 阶段红测**

测试必须只接受结构化错误，不读取 settings，也不从模糊 message 推断：

```ts
expect(
  isReviewPlanProviderConfigurationError({
    code: 'provider_not_configured',
    phase: 'selection',
  })
).toBe(true);
expect(
  isReviewPlanProviderConfigurationError({
    code: 'provider_source_not_selected',
    phase: 'selection',
  })
).toBe(true);
expect(
  isReviewPlanProviderConfigurationError({
    code: 'provider_not_configured',
    phase: 'provider_call',
  })
).toBe(false);
expect(
  isReviewPlanProviderConfigurationError({
    code: 'provider_not_configured',
    message: 'provider_not_configured',
  })
).toBe(false);
```

`aiGenerateAnswerExecutionFailureHandling.test.ts` 另断言 selection 阶段上抛的结构化错误仍包含 `code` 和 `phase: 'selection'`；provider_call 仍保留原 provider-call 阶段。红测已验证 selection wrapper 被拆掉时 predicate 会失败。

- [x] **步骤 2：串行运行步骤 1 红测**

```bash
pnpm exec vitest run src/shared/review-plan/__test__/reviewPlanGenerationErrorPolicy.test.ts src/preload/ai/request/__test__/aiGenerateAnswerExecutionFailureHandling.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

实际红证据：新增 predicate 测试因 policy 模块缺失而失败，selection 阶段测试因现有 handler 丢失 `phase` 而失败。

- [x] **步骤 3：写 Service、通知、冻结输入和本地 Provider 红测**

在 `ReviewPlanService.test.ts` 覆盖以下互斥分支：

1. 初次 `new_plan` 的 `{ code: 'provider_not_configured', phase: 'selection' }` 与 `{ code: 'provider_source_not_selected', phase: 'selection' }`：`generateProposal` 只调用一次，`commitPlanVersion` 调用为 0，Job 为 `failed` 且 `errorCode` 保留稳定码，计划无 active bundle；`notificationCenter.notify` 收到现有 `open_settings` 通知。
2. `regenerateGenerationJob` 在 active fallback 上收到同一 selection 错误：不创建第二个版本，旧 cards/stages/practiceFacts/fsrsFacts 不变；通知仍通过同一边界发出一次，Job 输入字段与 retry 前冻结快照一致。
3. 配置修复后对同一失败 Job 调用 `retryGenerationJob`：不重新选择方向或卡片，mock provider 成功时提交 `ai_generated/createdBy='ai'`；provider_call 阶段的 `provider_not_configured` 与 parse rejection 仍分别覆盖既有 fallback 红测。
4. 没有登录状态但选择本地 Ollama 时，selection/runtime 不增加 auth gate，实际 `generateProposal` 可继续执行；`permission_denied + auth_required` 不匹配配置错误 predicate。

通知断言使用现有 NotificationCenter/`emitAiNotification` 映射，不新增 UI 预检或新的通知 action。`notificationMappings.test.ts` 只作为既有 `provider_not_configured`、`provider_source_not_selected` → `open_settings` 契约的串行回归验证。

- [x] **步骤 4：串行运行步骤 3 红测**

```bash
pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/preload/ai/request/__test__/aiGenerateAnswerSelection.test.ts src/renderer/application/domain/notification/__test__/notificationMappings.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

实际红证据：selection 配置错误被转换成 system fallback，Service 的“无 commit + failed Job + open_settings”断言失败；本地 Provider 选择回归未因新增 auth 检查而失败。

- [x] **步骤 5：写 debug 结构化错误红测**

在 `ReplayReviewAiExecutor.test.ts` 让 `generateAnswerResult` reject：

```ts
const error = {
  name: 'Error',
  message: 'provider_not_configured',
  code: 'provider_not_configured',
  reason: 'missing_model',
  phase: 'selection',
};
// debug payload.error 保留 code/reason/phase，不能变成 message: '[object Object]'
expect(debugPayload?.error).toMatchObject({
  name: 'Error',
  message: 'provider_not_configured',
  code: 'provider_not_configured',
  reason: 'missing_model',
  phase: 'selection',
});
```

- [x] **步骤 6：串行运行步骤 5 红测**

```bash
pnpm exec vitest run src/renderer/application/domain/replay/review/__test__/ReplayReviewAiExecutor.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

实际红证据：当前 `toDebugError` 只保留 `name/message`，结构化字段断言失败；debug 测试不读取或输出密钥、完整 prompt、原始业务正文。

- [x] **步骤 7：实现最小错误分类、通知和重试边界**

共享 predicate 只读取结构化 stage wrapper 或 `{ code, phase }`：

```ts
export const isReviewPlanProviderConfigurationError = (
  error: unknown
): error is {
  code: 'provider_not_configured' | 'provider_source_not_selected';
  phase: 'selection';
} => {
  const value = unwrapRuntimeStageError(error); // 仅解包已有结构化 wrapper
  return (
    value.phase === 'selection' &&
    (value.code === 'provider_not_configured' ||
      value.code === 'provider_source_not_selected')
  );
};
```

preload selection failure 向上层传播时保留 `phase: 'selection'` 与原 `AppError.code/reason`；provider_call/parse 错误不得被改写成 selection。Service 在唯一 `generateProposal` catch 中先做 predicate：

```ts
try {
  generatedProposal = await deps.generateProposal(taskInput);
} catch (error) {
  if (isReviewPlanProviderConfigurationError(error)) {
    generationErrorCode = error.code;
    emitAiNotification(
      deps.notificationCenter,
      error,
      undefined,
      'replay'
    );
    throw error; // Graph markGenerationFailed；绝不创建 fallback
  }
  if (!canCreateInitialFallback(state, operation, existing)) throw error;
  generatedProposal = createSystemFallbackProposal(fallbackInput);
  fallbackApplied = true;
}
```

`markGenerationFailed` 使用 `generationErrorCode ?? 'review_plan_incomplete'` 写 Job；失败 Job 原样保留冻结输入。`reviewPlanRuntime.ts` 只注入 `getNotificationRuntime().center`，不在 UI 或点击 handler 中读取 settings。现有 NotificationCenter 的 dedupe/持久 TTL 和 `open_settings` action 直接复用，因此首次确认与 regenerate 共用同一通知边界。

`ReplayReviewAiExecutor.toDebugError` 只在错误为结构化 record 时拷贝 `name/message/code/reason/phase`，仍去除未知字段；禁止把整个 error 直接 `String(error)`。

- [x] **步骤 8：串行运行全部返修绿测**

```bash
pnpm exec vitest run src/shared/review-plan/__test__/reviewPlanGenerationErrorPolicy.test.ts src/preload/ai/request/__test__/aiGenerateAnswerExecutionFailureHandling.test.ts src/preload/ai/request/__test__/aiGenerateAnswerSelection.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/domain/replay/review/__test__/ReplayReviewAiExecutor.test.ts src/renderer/application/domain/notification/__test__/notificationMappings.test.ts --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

实际绿证据：全部返修红测转绿；selection 配置错误没有 artifact/version，Job 为 failed 并有 `open_settings` 通知；provider_call/parse 硬失败仍按任务 8–14 创建 fallback；本地 Provider 无登录前置阻断；debug payload 保留结构化错误字段。定向回归共 6 个文件、109 个测试通过。

- [x] **步骤 9：文档与范围自检**

```bash
rg -n "TODO|待定|占位|尚未实现|所有 rejection|任意 rejection" docs/superpowers/specs/2026-08-11-review-plan-stage-policy-design.md docs/superpowers/plans/2026-08-11-review-plan-stage-policy.md
git diff --check
```

实际结果：扫描未发现未定义的 TODO/待定占位；第 14 节旧 fallback 边界与第 19 节 selection exception 保持一致；`git diff --check` 无输出。本步骤只检查文档，不运行实现测试。

- [x] **步骤 10：提交返修实现与文档**

```bash
git add src/shared/review-plan/reviewPlanGenerationErrorPolicy.ts src/shared/review-plan/__test__/reviewPlanGenerationErrorPolicy.test.ts src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts src/preload/ai/request/__test__/aiGenerateAnswerExecutionFailureHandling.test.ts src/preload/ai/request/__test__/aiGenerateAnswerSelection.test.ts src/renderer/application/domain/reviewPlan/ReviewPlanService.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/runtime/bootstrap/reviewPlanRuntime.ts src/renderer/application/domain/replay/review/ReplayReviewAiExecutor.ts src/renderer/application/domain/replay/review/__test__/ReplayReviewAiExecutor.test.ts
git commit -m "fix(review-plan): 配置错误不创建系统兜底"
```

本任务的业务实现已先行提交；本次文档收口只提交两份文档，提交信息为 `docs(review-plan): 记录配置错误返修证据`。上述实现命令不是本次文档收口的执行证据，不 amend 或 push。
