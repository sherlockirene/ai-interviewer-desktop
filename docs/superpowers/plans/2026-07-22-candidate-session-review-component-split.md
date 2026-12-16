# 整轮复盘组件拆分实施计划

> **面向 AI 代理的工作者：** 在当前 worktree 内联执行，严格使用红—绿—重构；测试必须串行。

**目标：** 拆分整轮复盘巨型组件，不改变用户可见行为。

**架构：** 公开组件仅保留状态门控和区块组装；报告概览、逐题、维度和复习计划按业务区块拆分，共享展示工具不进入领域层。

**技术栈：** React、TypeScript、Vitest、ECharts。

---

### 任务 1：建立结构红测

**文件：**
- 创建：`src/renderer/features/interview/ui/reviewInsights/__test__/CandidateSessionReviewInsight.structure.test.ts`

- [x] 断言公开入口不超过 300 行，且组装四个业务区块。
- [x] 串行运行结构测试，确认当前 1156 行实现因超限失败。

### 任务 2：拆分共享展示基础与报告区块

**文件：**
- 创建：`candidateSessionReviewPresentation.tsx`
- 创建：`CandidateSessionReviewOverview.tsx`
- 创建：`CandidateSessionQuestionReport.tsx`
- 创建：`CandidateSessionDimensionReport.tsx`
- 创建：`CandidateSessionStudyPlan.tsx`
- 修改：`CandidateSessionReviewInsight.tsx`

- [x] 先移动无状态的展示映射、格式化函数与图表容器。
- [x] 按设计边界逐区块提取 JSX 和局部派生数据，所有关键参数保留中文注释。
- [x] 入口只传递生产报告、当前 ID 和选择回调，不增加业务状态。
- [x] 串行运行结构测试和整轮复盘行为测试，确认转绿。

### 任务 3：完整回归

- [x] 串行运行整轮复盘、整轮评分、图表 Primitive 和 Story 测试。
- [x] 运行 `pnpm typecheck`、`pnpm lint`、Biome 检查与 `git diff --check`。
- [x] 核对 Storybook 入口未变，留给用户视觉验收，不私自启动程序。
