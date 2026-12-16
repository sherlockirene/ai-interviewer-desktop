# 复习计划按周期排期实现计划

> **面向 AI 代理的工作者：** 本计划按严格 TDD 执行；测试必须单线程顺序运行，每个独立功能完成后提交。

**目标：** 在不改变 FSRS 算法和现有持久化结构的前提下，让计划天数与每日分钟预算决定计划任务，并与 FSRS 到期任务合并进入每日队列。

**架构：** 复用 `ReviewPlanVersion`、阶段评估器、`DailyQueueItem` 和未来负载模型；只增加计划任务原因及确定性候选计算。AI 只提供阶段、卡片归属和成功条件，程序计算日期、容量和队列。

**技术栈：** TypeScript、Vitest、现有 ReviewPlan domain/model/UI mapper。

---

### 任务 1：每日计划任务候选与队列合并

**文件：**
- 修改：`src/shared/review-plan/practiceTypes.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts`
- 修改：`src/renderer/application/domain/reviewPlan/ReviewQueueService.ts`

- [x] 先写红测：验证每日容量按 `dailyMinutes / estimatedMinutes` 截断；只安排当前解锁阶段的计划任务；后续阶段保持锁定；计划任务与 FSRS 到期卡合并为一个队列项并保留两个原因。
- [x] 单线程运行该测试，确认失败原因是缺少计划任务候选/原因码。
- [x] 最小实现候选选择、排序、去重和原因码映射。
- [x] 单线程运行该测试确认通过。

### 任务 2：周期预测与调整行为

**文件：**
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanFutureLoadService.test.ts`
- 测试：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanAdjustmentIntegration.test.ts`
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanFutureLoadService.ts`
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanAdjustmentService.ts`（仅在红测证明需要时）

- [x] 先写红测：覆盖 7/15/30 天的计划任务容量、阶段阻塞、周期不足、调整天数后历史 Attempt 与 FSRS `dueAt` 不变。
- [x] 单线程确认红灯。
- [x] 复用同一候选计算生成未来负载，不创建第二套日期算法。
- [x] 单线程确认绿灯。

### 任务 3：诊断和总览来源展示

**文件：**
- 测试：`src/renderer/features/reviewPlan/model/__test__/reviewPlanOverviewMapper.test.ts`
- 测试：`src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverview.test.tsx`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts`
- 修改：现有队列/未来负载展示文案文件（仅按测试需要）

- [x] 先写红测：显示计划周期、计划任务与 FSRS 到期的来源说明、周期不足提示。
- [x] 单线程确认红灯。
- [x] 复用已有 `scheduleWindow`、队列原因和诊断模型补齐映射。
- [x] 单线程确认绿灯。

### 任务 4：完整验证与提交

- [x] 依次单线程运行定向测试、类型检查、lint、结构检查。
- [x] 审查 `git diff --check` 和变更边界。
- [x] 按独立功能提交，不并行运行测试。
