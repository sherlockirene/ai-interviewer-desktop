# 多计划复习生命周期契约实现计划

> **面向 AI 代理的工作者：** 按严格 TDD 在当前 worktree 内联执行；测试必须串行运行，完成后交付测试矩阵。

**目标：** 用纵向契约测试和多对多不变量锁定计划生成、共享卡复习、FSRS、阶段进度、队列、七天负载和总览的一致性。

**架构：** 使用真实领域服务组成生命周期测试夹具，只替换 AI、时钟和持久化边界。卡片记忆全局共享，计划进度按版本创建时间消费共享 Attempt；今日队列和未来负载使用同一排期事实。

**技术栈：** TypeScript、Vitest、Electron SQLite 持久化、现有 FSRS 与复习计划领域服务。

---

### 任务 1：纵向生命周期红测

**文件：**
- 创建：`src/renderer/application/domain/reviewPlan/__test__/reviewPlanLifecycleScenario.ts`
- 创建：`src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts`

- [x] 构造 20 张卡、多个重叠计划、固定时钟和可读失败诊断。
- [x] 串联计划提交、进度聚合、今日队列、未来负载和总览映射。
- [x] 运行单文件测试，确认共享进度、来源说明和今日/未来去重出现预期红测。

运行：
`pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/reviewPlan/__test__/ReviewPlanLifecycleContract.test.ts`

预期：失败断言分别指出计划时间边界、来源计划和重复预测尚未实现。

### 任务 2：共享学习事实与计划时间边界

**文件：**
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanProgressAggregation.ts`
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanStageEvaluator.ts`
- 测试：对应 sibling `__test__`

- [x] 先用单元红测锁定：版本创建前 Attempt 不计入，创建后共享 Attempt 同步推进相关计划。
- [x] 最小修改进度输入筛选和阶段计算，不改变 Attempt 的入口计划审计字段。
- [x] 运行单元测试与生命周期测试转绿。

### 任务 3：队列、未来负载与来源说明一致性

**文件：**
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanFutureLoadService.ts`
- 修改：`src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts`
- 修改：`src/renderer/features/reviewPlan/model/display/reviewPlanOverviewDisplayModel.ts`
- 修改：相关总览组件与 sibling `__test__`

- [x] 先用红测锁定：今日卡不得再次预测到明天，计划期限外不得首次引入，超载不得静默删除。
- [x] 为共享到期卡生成来源计划名称和超期时长；后续阶段到期时不再显示为完全锁定。
- [x] 重新运行生命周期测试，确保完成一次正式复习后多个计划和唯一 FSRS 同步变化。

### 任务 4：生成状态、矩阵与持久化回归

**文件：**
- 修改：`src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`
- 扩展：`ReviewPlanLifecycleContract.test.ts`
- 测试：现有主进程复习计划持久化测试

- [x] 先用红测锁定重新生成清空旧缺口、定向修复保留上一版候选。
- [x] 添加固定种子多对多矩阵，覆盖 10–20 张卡、2–5 计划及 active/paused/completed。
- [x] 添加临时 SQLite 重开验证，确保关系、Attempt、FSRS 和队列恢复一致。
- [x] 串行运行复习计划整域测试、typecheck、lint、结构检查与 diff 检查。
- [x] 输出测试矩阵：场景、输入关系、预期变化、已锁定不变量。
