# 复习计划训练路径关卡化实现计划

> **面向执行者：** 在 `codex/replay-review` worktree 内按 TDD 内联执行；
> 每完成一个阶段就更新本文复选框和红绿验证记录。

**目标：** 原位改造现有“训练路径”的完整 `Ready` Story，确认三关正常态的
整页视觉，不提前实现领域状态机。

**方案：** 保留 `ReviewPlanOverview` 和现有展示模型边界，以 Story 专用 fixture
表达“基线完成、强化进行中、考试锁定”。精简 `ReviewPlanStages`，使阶段区只承担
关卡路径、当前目标、通关条件、进度和下一关门槛。

**技术栈：** React、TypeScript、Tailwind CSS、Storybook、Vitest。

设计基线：
[2026-08-12-review-plan-training-path-gates-design.md](../specs/2026-08-12-review-plan-training-path-gates-design.md)

---

## 文件范围

- 修改 `src/renderer/features/reviewPlan/ui/overview/ReviewPlanStages.tsx`：
  精简并重排现有训练路径。
- 修改 `src/renderer/features/reviewPlan/ui/overview/__storybooks__/reviewPlanOverviewStateFixtures.ts`：
  增加正常态 Story 专用三关展示数据，不改变正式领域契约。
- 修改 `src/renderer/features/reviewPlan/ui/overview/__storybooks__/ReviewPlanOverview.stories.tsx`：
  让 `Ready` 使用上述完整页面 fixture。
- 修改 `src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverview.test.tsx`：
  锁定正常态信息边界与三关语义。

明确不改：展示模型类型、容器、领域、Facade、main/preload、持久化、考试逻辑。

## 执行清单

### 1. 建立基线

- [ ] 确认 worktree 仅含本计划提交，没有未提交的 Quest Story 残留。
- [ ] 运行当前 overview 定向测试并记录通过数：
  `pnpm exec vitest run src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverview.test.tsx src/renderer/features/reviewPlan/ui/overview/__test__/ReviewPlanOverviewStates.test.tsx --maxWorkers=1 --minWorkers=1 --no-file-parallelism`

### 2. TDD 红灯

- [ ] 先把正常态断言改为三关路径：基线摸底已完成、重点强化当前、模拟考试锁定、
  三项强化条件和统一解锁门槛。
- [ ] 增加反向断言：训练路径内部不再出现阶段卡片、卡片标题、卡数、今日安排、
  未来负载或操作入口。
- [ ] 运行同一定向测试，确认因旧训练路径仍存在而失败，并记录准确失败原因。

### 3. TDD 绿灯

- [ ] 增加 Story 专用正常态 fixture，只复用现有 `ReviewPlanStageDisplayModel`
  字段，不新增 Quest 类型或业务计算。
- [ ] 原位精简 `ReviewPlanStages`：保留三关摘要和当前阶段拆解；删除卡片归属、
  重点标签、卡数及重复说明；以路径终点展示“通关”。
- [ ] 让 `Ready` 显式使用新 fixture，其他 Story 保持原有范围。
- [ ] 运行红灯阶段的定向测试，确认全部转绿；再运行 overview 目录测试排除回归：
  `pnpm exec vitest run src/renderer/features/reviewPlan/ui/overview/__test__ --maxWorkers=1 --minWorkers=1 --no-file-parallelism`

### 4. Story 视觉验收

- [ ] 启动 Storybook，打开
  `Renderer/ReviewPlan/Overview/ReviewPlanOverview/Ready`。
- [ ] 在完整页面核对信息层级、无重复内容、无横向溢出和明显布局跳动；保留截图
  或验收观察记录。
- [ ] 如视觉需要微调，只调整现有组件样式，并保持定向测试为绿。

### 5. 完成验证与提交

- [ ] 运行 `pnpm run lint`。
- [ ] 运行 `pnpm run typecheck`。
- [ ] 运行 `pnpm run storybook:build`。
- [ ] 复查 `git diff --check`、实际 diff 和本设计的范围清单。
- [ ] 在交付说明中写明红灯失败、绿灯通过、视觉观察和命令结果。
- [ ] 仅提交本计划列出的 UI、Story、fixture 和测试。

## 完成标准

- `Ready` 完整页清晰展示三关状态机和“通关”终点。
- 当前阶段拆解只包含目标、三项通关条件、进度与考试解锁门槛。
- 页面没有积分、限时题、固定题数或新的 Quest 模块。
- 未触碰正式领域和 IO 层；定向测试、lint、typecheck、Storybook 构建均有新鲜
  通过证据。

## File Size and Split Recommendation

`ReviewPlanStages.tsx` 当前 309 行，处于 split evaluation zone。本次会删除卡片归属
等非目标职责，预计文件明显缩短；若完成后仍超过 300 行，再按“关卡路径摘要”和
“当前关卡条件”拆成两个私有展示组件，由 `ReviewPlanStages` 作为唯一公共入口。
