# 复习计划阶段隔离生命周期测试实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 `superpowers:executing-plans` 逐任务实现此计划。步骤使用复选框（`- [ ]`）跟踪进度；测试必须单线程顺序运行。

**目标：** 用确定性领域测试锁定计划生成、阶段顺序解锁、阶段条件隔离、FSRS 回流和每日队列合并的完整业务生命周期。

**架构：** 复用现有计划版本、阶段评估器、队列服务、练习服务和 FSRS 调度器；新增固定时间与三阶段测试场景，不新增数据结构，不新增 AI 请求，不修改 UI。

**技术栈：** TypeScript、Vitest、现有 reviewPlan domain 服务与 shared 类型。

---

### 任务 1：三阶段生命周期红测与固定场景

**文件：**
- 修改：`src/renderer/application/domain/reviewPlan/__test__/reviewPlanLifecycleScenario.ts`
- 修改：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts`
- 修改：`src/shared/review-plan/progress.ts`

- [x] **步骤 1：编写失败测试**

  增加固定三阶段场景：阶段 1 卡片 `A`、阶段 2 卡片 `B`、阶段 3 卡片 `C`；阶段 1 使用一次有效完成，阶段 2 使用两次 `good` 连续评分，阶段 3 使用独立的 `card_coverage`。断言首日只出现阶段 1 新卡，阶段 1 完成后只解锁阶段 2，阶段 2 两次完成后才解锁阶段 3，阶段 2 的回答不能满足阶段 3。

- [x] **步骤 2：单线程运行红测**

  运行：

  ```bash
  pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts --maxWorkers=1 --minWorkers=1
  ```

  预期：新增阶段隔离断言失败，失败信息必须指向阶段状态、阶段证据范围或队列解锁行为。

- [x] **步骤 3：最小实现**

  只修复红测实际暴露的领域逻辑；本任务将共享进度计算器中的主阶段顺序门控作为最小实现，不改变 shared 数据结构和 UI 调用协议。所有新增参数和关键结构添加中文注释。

- [x] **步骤 4：单线程确认绿测**

  重跑同一命令，确认三阶段生命周期和阶段隔离断言全部通过。

- [x] **步骤 5：提交**

  ```bash
  git add src/renderer/application/domain/reviewPlan/__test__/reviewPlanLifecycleScenario.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts src/shared/review-plan/progress.ts
  git commit -m "test(review-plan): 锁定阶段隔离生命周期"
  ```

### 任务 2：异常状态、FSRS 回流与计划生成边界

**文件：**
- 修改：`src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts`
- 修改：`src/renderer/application/domain/reviewPlan/__test__/PracticeAttemptService.test.ts`
- 修改：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts`
- 修改：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts`

- [x] **步骤 1：编写失败测试**

  增加以下负向断言：生成任务处于 `queued/generating/failed` 时不产生可执行新卡队列；失败重试沿用原输入；放弃、无文本无音频和版本创建前记录不推进新版本阶段；有效强化复习可以计入所属阶段但不更新正式 FSRS；阶段 3 active 后阶段 2 的 FSRS 到期卡可以回流但不改变阶段 3 计数；跨计划同卡仍只保留一个队列项。

- [x] **步骤 2：单线程运行红测**

  运行：

  ```bash
  pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts src/renderer/application/domain/reviewPlan/__test__/PracticeAttemptService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts --maxWorkers=1 --minWorkers=1
  ```

  预期：只出现尚未满足的生命周期不变量失败。

- [x] **步骤 3：最小实现**

  仅修复实际红灯的业务边界；不新增 AI 请求，不改变 FSRS 算法，不复制队列或阶段计算逻辑。

- [x] **步骤 4：单线程确认绿测**

  重跑上述命令，确认异常状态不会污染阶段、FSRS 或队列。

- [x] **步骤 5：提交**

  ```bash
  git add src/renderer/application/domain/reviewPlan/__test__/ReviewQueueService.test.ts src/renderer/application/domain/reviewPlan/__test__/PracticeAttemptService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanService.test.ts src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts src/renderer/application/domain/reviewPlan/ReviewQueueService.ts src/renderer/application/domain/reviewPlan/PracticeAttemptService.ts src/renderer/application/domain/reviewPlan/ReviewPlanService.ts
  git commit -m "test(review-plan): 覆盖计划异常生命周期"
  ```

### 任务 3：全量领域回归与质量检查

**文件：**
- 无新增业务文件；只审查任务 1、2 的变更。

- [x] **步骤 1：顺序运行 reviewPlan 领域测试**

  ```bash
  pnpm exec vitest run src/renderer/application/domain/reviewPlan/__test__ --maxWorkers=1 --minWorkers=1
  ```

- [x] **步骤 2：顺序运行全量测试**

  ```bash
  pnpm test -- --maxWorkers=1 --minWorkers=1
  ```

- [x] **步骤 3：运行静态检查**

  ```bash
  pnpm run typecheck
  pnpm run lint
  pnpm run lint:structure
  git diff --check
  ```

- [x] **步骤 4：审查变更边界并提交剩余修补**

  确认没有 UI、Provider、AI prompt 或 shared schema 的无关变更；如任务 1/2 已分别提交，则只提交必要的最终测试修补。
