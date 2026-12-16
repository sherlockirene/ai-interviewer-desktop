# 复习入口、建议节奏与状态展示实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 `superpowers:executing-plans` 逐任务实现此计划。步骤使用复选框（`- [ ]`）跟踪进度；本计划保持里程碑级别，不在文档中重写实现代码。

**目标：** 在不把计划日期变成硬限制的前提下，统一建议卡、现在复习、后续排期、阶段状态、复习入口和七天负载的真实展示。

**架构：** 创建计划时由程序根据卡量、阶段建议窗口和单卡估算时长派生每日建议分钟与首批建议卡日程；重点强化在真实进入时按实际剩余天数重新计算建议量。队列仍是可执行卡片的唯一事实来源，建议日程只是队列上的展示和排序信息；页面展示模型统一消费状态机、队列和负载事实。

**技术栈：** TypeScript、React、Vitest、Storybook、pnpm；测试串行运行。

---

## 文件边界

**新增：**

- `src/renderer/application/domain/reviewPlan/ReviewPlanRecommendationSchedule.ts`：创建阶段和重点强化阶段的确定性建议日程、派生每日分钟。
- `src/renderer/application/domain/reviewPlan/__test__/ReviewPlanRecommendationSchedule.test.ts`：建议日程、提前/按时/延后和负载派生测试。
- `src/renderer/features/reviewPlan/ui/directions/__test__/ReviewDirectionSection.test.tsx`：创建设置只暴露天数与强度，并展示派生投入。
- `src/renderer/features/reviewPlan/ui/practicePage/ReviewTodayRecommendationCompletionDialog.tsx`：完成当日建议卡后的全屏提示。
- `src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewTodayRecommendationCompletionDialog.test.tsx`：提示文案和继续/结束动作测试。

**修改：**

- 创建契约与服务：`src/shared/review-plan/creationDraftTypes.ts`、`src/shared/review-plan/generationTypes.ts`、`src/shared/review-plan/planTypes.ts`、`src/lib/ai/taskSpecs/reviewPlanTaskSpecs.ts`、`src/renderer/application/domain/reviewPlan/normalizeReviewPlanProposal.ts`、`src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`、`src/renderer/application/domain/reviewPlan/ReviewPlanStagePolicyCompiler.ts`、`src/renderer/application/domain/reviewPlan/ReviewPlanStageTimeline.ts`、`src/renderer/features/reviewPlan/ui/directions/PlanTrainingSettings.tsx`。
- 创建排期基础：`src/renderer/application/domain/reviewPlan/ReviewPlanPacingService.ts`、`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanPacingService.test.ts`、`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStageTimeline.test.ts`。
- 队列与会话：`src/renderer/application/domain/reviewPlan/ReviewQueueService.ts`、`ReviewPlanPageQueueService.ts`、`ReviewPracticeSessionService.ts`，以及 `src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts`、`ReviewQueueTrainingPath.test.ts`、`ReviewPlanPageQueueService.test.ts`、`ReviewPracticeSessionService.test.ts`。
- 队列刷新与负载：`src/renderer/application/domain/reviewPlan/PracticeAttemptService.ts`、`reviewPlanProgressAggregation.ts`、`ReviewPlanFutureLoadService.ts`，以及对应测试；覆盖保存后刷新、同日不重复入队和未来 FSRS 保留。
- 状态与展示模型：`src/renderer/application/domain/reviewPlan/ReviewPlanTrainingPath.ts`、`src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts`、`reviewPlanStageDisplayMapper.ts`、`reviewPlanFutureLoadMapper.ts`、`model/display/reviewPlanOverviewDisplayModel.ts`，以及对应 `model/__test__` 文件。
- 页面与组件：`src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx`、`ui/overview/ReviewPlanOverview.tsx`、`ReviewQueuePanel.tsx`、`ReviewPlanStages.tsx`、`ReviewPlanFutureLoad.tsx`、`ReviewPlanActionCenter.tsx`、`src/renderer/pages/ReviewPracticePage.container.tsx`，以及对应 `ui/**/__test__`、`ui/**/__storybooks__` 文件。

## 任务 1：锁定创建时的派生建议日程

- [ ] 先在 recommendation schedule、creation service、AI 输入归一化和方向设置测试中写红测：默认 7 天/标准强度；卡片数量边界 15/16、40/41、80/81、120/121 的推荐天数；用户确认后可修改推荐天数；按 5:4:1 分配阶段窗口（7 天为 4/2/1，10 天为 5/4/1，3 天为 1/1/1）；7 天/30 张的基线日程为 8、8、7、7 张并派生约 32、32、28、28 分钟；三阶段日程、余数、本地自然日和重新加载结果稳定；旧版本已有 `dailyMinutes` 可读取但不再作为创建输入或 AI 覆盖值。
- [ ] 串行运行 `pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanRecommendationSchedule.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/domain/reviewPlan/__test__/normalizeReviewPlanProposal.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanPacingService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanStageTimeline.test.ts src/lib/ai/__test__/reviewPlanTaskSpecs.test.ts src/renderer/features/reviewPlan/ui/directions/__test__/ReviewDirectionSection.test.tsx --maxWorkers=1 --no-file-parallelism`，确认新增断言因当前仍允许手填每日分钟或缺少建议日程而失败。
- [ ] 最小实现推荐天数、5:4:1 阶段窗口、分配余数和派生日程；新建界面移除可编辑每日分钟，改为展示程序计算值；保留持久化字段用于旧计划兼容，且 AI 返回的旧 `suggestedDailyMinutes` 不能覆盖程序结果。强度继续沿用现有 FSRS 语义，不额外改变阶段条件。
- [ ] 重跑上述测试至绿色，提交 `feat(schedule): 派生计划建议负载`。

## 任务 2：统一建议卡与可执行队列

- [ ] 先写红测覆盖：基线 30 张全部进入现在队列但只有当天建议子集标记；建议卡优先；正式到期、阶段补强、高优先级和未来排期来源分别显示稳定且不同颜色的标签；阶段补强与未来 FSRS 同卡合并且不出现在后续排期；纯未来卡保留准确时间；同卡多来源只保留一个队列项；考试阶段不把考试卡伪装成普通队列。
- [ ] 串行运行 `pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewQueueTrainingPath.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanPageQueueService.test.ts --maxWorkers=1 --no-file-parallelism`，记录当前队列缺少建议日程、重复或排序不一致的失败。
- [ ] 最小实现队列展示所需的建议关系和稳定排序，不改变正式 FSRS 时间；让后续排期继续展示未到期卡。
- [ ] 绿色验证后提交 `feat(queue): 区分建议卡与可提前卡`。

## 任务 3：冻结复习轮次并补齐阶段负载

- [ ] 先写红测覆盖：状态机完整经过基线→重点强化→模拟考试→通关，以及考试失败→重点强化→再次考试；阶段日期不直接解锁；最近两次“重来”判定、考试结果重置/保留和失败卡范围；开始会话时冻结建议卡集合和顺序；保存后刷新不重新引入当日已完成卡；完成建议卡后触发一次提示条件；正式和强化模式的“重来”各自只在本轮队尾追加一次，巩固练习不改 FSRS；重点强化在阶段一提前、按时、延后完成时，按实际剩余天数分别计算建议量；七天负载同步更新且不丢 FSRS 后续卡。
- [ ] 串行运行 `pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPracticeSessionService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanTrainingPath.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanTrainingPath.stateMachine.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanPageQueueService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanFutureLoadService.test.ts src/renderer/application/domain/reviewPlan/__test__/reviewPlanProgressAggregation.test.ts src/renderer/application/domain/reviewPlan/__test__/PracticeAttemptService.test.ts --maxWorkers=1 --no-file-parallelism`，确认当前会话进度扩张、阶段切换、考试回退、保存后刷新和负载事实的失败断言。
- [ ] 最小实现会话快照、保存后刷新边界、队尾补练、重点强化建议日程重算和负载事实聚合；阶段通关仍只由现有状态机条件决定，建议日程不直接解锁阶段。
- [ ] 绿色验证后提交 `feat(session): 冻结建议复习轮次`。

## 任务 4：统一主入口与完成提示

- [ ] 先写展示模型和容器红测，覆盖：有建议卡、只剩可提前卡、现在队列为空、只有未来排期、考试已解锁、考试中断、考试通过后不可重考、通关后、计划生成中；每种状态只有一个正确主入口，并断言主入口实际传出的卡片集合（正式队列、全部考试卡或全部巩固卡）。
- [ ] 为建议卡完成提示写 UI 红测：提示“今日建议已完成”，明确这是建议练习完成而非阶段通关；继续复习从冻结队列剩余位置继续，结束返回总览。
- [ ] 为专注复习页写 UI 红测：AI 复盘未完成时保存/下一张按钮禁用并提示等待；复盘完成后恢复操作；中途退出后继续使用原会话，不重新开始。
- [ ] 最小实现 `nextAction` 与队列状态的统一映射、提示弹框和按钮禁用/恢复；空队列进入一轮巩固，不修改 FSRS。
- [ ] 保留已有真实取消生成和取消后重试行为，补一条总览回归断言，确保新增主入口状态不会重新启用已隐藏的“调整计划”入口。
- [ ] 串行运行 `pnpm exec vitest run src/renderer/features/reviewPlan/model/__test__/reviewPlanOverviewMapper.test.ts src/renderer/features/reviewPlan/__test__/ReviewPlanOverviewResume.test.ts src/renderer/pages/__test__/ReviewPracticePage.container.test.ts src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverview.test.tsx src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewTodayRecommendationCompletionDialog.test.tsx --maxWorkers=1 --no-file-parallelism`，绿色后提交 `feat(overview): 对齐复习入口状态`。

## 任务 5：阶段卡片、后续排期与七天负载视觉验收

- [ ] 先补 overview mapper、stage display mapper、future-load mapper 的红测：基线建议/可提前、重点强化提前/延后、考试、失败回退、通关、未来 FSRS 保留、来源标签颜色与卡片去重均与领域事实一致；阶段拆解同时存在已完成和未完成条件时，完成数/总数、当前值/目标值和下一关门槛必须对应真实事实，不显示独立“通关”终点。
- [ ] 更新 overview Story fixtures/stories，至少覆盖基线首日、建议完成后仍有可提前卡、重点强化按时/提前/延后、考试已解锁、考试失败、通关后巩固、空现在队列但有后续排期、复习中断。
- [ ] 更新 overview Story fixtures/stories，至少覆盖基线首日、建议完成后仍有可提前卡、重点强化按时/提前/延后、阶段条件混合完成、考试已解锁、考试失败、通关后巩固、空现在队列但有后续排期、复习中断和长期练习记录。
- [ ] 最小调整 `ReviewQueuePanel`、`ReviewPlanStages`、`ReviewPlanFutureLoad` 和总览文案；阶段日期只展示建议窗口，锁定阶段不显示虚假的完成进度，练习记录保留所有历史圆点。
- [ ] 串行运行 `pnpm exec vitest run src/renderer/features/reviewPlan/model/__test__/reviewPlanOverviewMapper.test.ts src/renderer/features/reviewPlan/model/__test__/reviewPlanStageDisplayMapper.test.ts src/renderer/features/reviewPlan/model/__test__/reviewPlanStageDisplayMapper.trainingPath.test.ts src/renderer/features/reviewPlan/model/__test__/reviewPlanFutureLoadMapper.test.ts src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverview.test.tsx src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx --maxWorkers=1 --no-file-parallelism`，再运行 `pnpm storybook:build`，提交 `feat(review-ux): 完善状态与负载展示`。

## 最终验证

- [ ] 串行运行 reviewPlan domain、model、overview、practice page 的完整相关测试集；所有状态转换和展示断言通过。
- [ ] 运行 `pnpm lint`、`pnpm typecheck`、`pnpm storybook:build` 和 `git diff --check`。
- [ ] 核对创建输入只暴露天数/强度，派生每日分钟、建议卡、后续排期、阶段动作和主按钮在同一份 fixture 中一致；确认没有新增“等待日期才能复习”的路径。

## 红测覆盖边界

- 任务 1 证明“创建参数 → 阶段窗口 → 每日建议负载”的确定性和旧数据兼容。
- 任务 2 证明“多来源 → 单卡队列 → 标签/排序/后续排期”的唯一事实关系。
- 任务 3 证明阶段状态机、考试回退、会话冻结、重来补练和保存刷新不会互相污染。
- 任务 4 证明每种真实状态只有一个入口，入口卡片集合正确，等待 AI 复盘时不会出现无反应按钮。
- 任务 5 证明阶段条件、来源颜色、历史记录和七天负载在视觉模型中不丢失、不虚构。

## 规格覆盖自检

- 派生每日分钟与首批日程：任务 1。
- 基线全部可复习、建议卡标签、来源合并、后续排期保留：任务 2。
- 提前/按时/延后、队列冻结、重来补练、阶段负载：任务 3。
- 建议完成提示、继续/退出、空队列巩固、按钮状态：任务 4。
- 阶段卡片、七天负载、Story 状态与页面断言：任务 5。
- 不改变 FSRS 算法、阶段通关条件和考试规则：任务 3、任务 4 的范围约束。
