# 复盘与评分链路完善实施计划

> **面向 AI 代理的工作者：** 必需子技能：使用
> `superpowers-zh:test-driven-development` 串行执行每个任务，并在完成前使用
> `superpowers-zh:verification-before-completion`。

**目标：** 完善单卡复盘、单卡评分、整轮复盘和整轮评分的契约语义、失败降级、数据来源表达与代码边界。

**架构：** 保持共享 AI 请求、结构化解析和 debug 链路不变；AI 只产出评分判断与语义解释，客户端负责确定性计算和跨题聚合。旧契约仅在读取边界兼容，新版 UI 只消费明确的 v2 生产契约。

**技术栈：** TypeScript、React、Vitest、Storybook、现有 ECharts Primitives。

---

### 任务 1：完整度与合法空值语义

**主要文件：**
- `src/renderer/application/domain/replay/scoring/reviewScoring.ts`
- `src/renderer/application/domain/replay/review/candidateSessionReviewAggregation.ts`
- `src/renderer/application/domain/replay/interviewerReview/interviewerSessionReviewAggregation.ts`
- `src/lib/ai/taskSpecs/replayReviewTaskSpecs.ts`
- `src/lib/ai/taskSpecs/interviewerReviewTaskSpecs.ts`
- 对应 sibling `__test__` 测试

- [x] 先添加证据完整度、高分无需改进、无重复缺口、无风险和谨慎建议的失败测试。
- [x] 串行运行定向测试并确认按预期失败。
- [x] 增加最小契约语义并修正完整度计算及 Prompt。
- [x] 串行运行定向测试并确认通过。

**停止点：** 四类合法完整、部分缺失和明确无发现结果均有自动化证据。

### 任务 2：整轮评分降级和状态演化

**主要文件：**
- `src/renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2.ts`
- `src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewUseCase.ts`
- `src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewService.ts`
- `src/renderer/features/interview/ui/reviewInsights/InterviewerSessionReviewInsight.tsx`
- 对应 sibling `__test__` 与 `__storybooks__`

- [x] 先添加 AI 失败仍保留确定性报告、stale 沿用 Ready 布局的失败测试。
- [x] 串行运行定向测试并确认按预期失败。
- [x] 对齐整轮复盘的 `narrativeStatus/narrativeError` 降级策略。
- [x] 串行运行定向测试并确认通过。

**停止点：** Ready、partial、AI error、stale 共用同一生产报告结构。

### 任务 3：Prompt、数据消费与来源表达闭环

**主要文件：**
- `src/lib/ai/taskSpecs/interviewerReviewTaskSpecs.ts`
- `src/renderer/domain/display/adapters/mapReplayReviewToDisplayModel.ts`
- `src/renderer/domain/display/adapters/mapInterviewerReviewToDisplayModel.ts`
- `src/renderer/features/interview/ui/reviewInsights/` 下四类报告组件
- 对应 sibling `__test__` 与 `__storybooks__`

- [x] 先添加整轮评分完整示例、单卡复盘字段消费、上下文自适应来源和字段内缺失提示的失败测试。
- [x] 串行运行定向测试并确认按预期失败。
- [x] 补齐 Prompt 示例、生产视图模型和紧凑来源图例。
- [x] 串行运行定向测试并确认通过。

**停止点：** 用户能区分 AI 评价、本地计算和跨题聚合，Prompt 必需字段均被消费。

### 任务 4：兼容边界和文件职责整理

**主要文件：**
- `src/lib/ai/resultInterpreters/`
- `src/lib/ai/taskSpecs/`
- `src/renderer/domain/display/adapters/`
- `src/renderer/features/interview/ui/reviewInsights/`

- [x] 先添加公共导出和生产代码不依赖 `__storybooks__` 的结构测试。
- [x] 串行运行结构测试并确认按预期失败。
- [x] 将 Storybook 类型反向依赖改为领域依赖，并把新版/旧版职责拆到专用文件后由原入口重导出。
- [x] 串行运行受影响测试、类型检查和 lint。

**停止点：** 公共调用入口不变，新版契约与 legacy 兼容路径边界清楚。
