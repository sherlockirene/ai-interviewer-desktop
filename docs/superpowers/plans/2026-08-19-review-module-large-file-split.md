# 复习模块大文件拆分实施计划

> **面向 AI 代理的工作者：** 必须先得到用户确认；确认后按任务顺序执行，每个任务遵循 TDD 红灯→绿灯→重构，并在阶段边界提交。

**目标：** 在不改变复习状态机、队列口径、考试结算和公开导入路径的前提下，拆分复习模块中的超大文件。

**架构：** 以领域规则、页面编排、展示映射和纯 UI 子组件为边界拆分。原文件保留稳定导出或转发层，调用方不因文件移动而改变行为。

**技术栈：** TypeScript、React、Vitest、Biome、pnpm。

---

## 拆分范围与职责

- `src/renderer/application/domain/reviewPlan/ReviewPlanTrainingPath.ts`
  - 拆出训练路径阶段/门槛评估与考试结算；原文件保留公共类型和兼容导出。
- `src/renderer/application/domain/reviewPlan/ReviewQueueService.ts`
  - 拆出候选卡合并、来源原因和排序；原文件保留队列生成入口。
- `src/renderer/application/domain/reviewPlan/ReviewPlanService.ts`
  - 拆出生成任务生命周期编排；原服务继续承载对外 API、幂等和取消边界。
- `src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx`
  - 拆出加载快照、复习会话动作和生成/调整动作；容器保留页面状态组装与渲染入口。
- `src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts`
  - 拆出队列卡片映射、下一步行动映射和排期文案；总映射函数保持原签名。
- `src/renderer/features/reviewPlan/ui/overview/ReviewQueuePanel.tsx`
  - 拆出队列卡片与队列分组展示；面板保留入口按钮和整体布局。
- `src/renderer/features/reviewPlan/model/display/reviewPlanOverviewDisplayModel.ts`
  - 按头部/阶段、队列/活动、排期/行动、诊断/调整拆分类型；原路径保留转发导出。

## 执行顺序

### 任务 1：锁定公共边界

- [ ] 为训练路径、队列生成、总览映射和考试入口补充/确认 characterization tests。
- [ ] 记录每个原文件必须保留的导出和现有测试命令。
- [ ] 不修改任何业务判断；先运行相关测试确认基线。

### 任务 2：拆分领域层

- [ ] 先拆 `ReviewPlanTrainingPath`，确保阶段推进、失败回退、全卡考试和历史考试结算测试保持通过。
- [ ] 再拆 `ReviewQueueService`，确保同卡合并、FSRS 到期、阶段补强、现在/后续排期和来源原因测试保持通过。
- [ ] 拆 `ReviewPlanService` 的生成工作流，保留创建、重试、重新生成、取消和迟到结果防护测试。

### 任务 3：拆分总览与 UI

- [ ] 拆总览容器的加载与复习动作，保持恢复会话、继续/重新开始、考试入口和巩固入口测试通过。
- [ ] 拆 mapper 的队列与行动映射，保持阶段条件、按钮状态、FSRS 排期和来源文案测试通过。
- [ ] 拆队列卡片/分组组件，保持唯一入口、队列布局、来源标签颜色和空状态测试通过。
- [ ] 拆展示模型类型并保留原路径转发，避免全局导入改名。

### 任务 4：收口验证

- [ ] 逐任务运行定向 Vitest，确认每次移动没有行为差异。
- [ ] 运行复习模块套件、`pnpm lint`、`pnpm typecheck`、`pnpm storybook:build` 和 `git diff --check`。
- [ ] 汇总仍保留的兼容分支和环境限制，再提交拆分结果。

## 明确不做

- 不调整三阶段判定、考试通过规则、FSRS 调度或队列优先级。
- 不新增用户入口、不改文案、不改变 Story 的业务状态。
- 不删除仍被测试或兼容调用方使用的 `confirmDirection`、调整预留回调及旧数据兼容分支。
