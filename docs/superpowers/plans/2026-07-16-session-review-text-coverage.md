# 整轮复盘文本覆盖率实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:test-driven-development 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法跟踪进度。

**目标：** 整轮复盘/评分前检查全部持久化卡片的问题与回答文本，恢复被用户删除的已有音频转写，并在确认框准确展示文本与单卡结果缺口。

**架构：** 音频协调器负责从 ready 转写恢复空文本或转写 pending 音频；覆盖率领域函数统一计算文本和结果缺口；应用服务读取全部卡片，Hook 负责异步决策，UI 只展示决策数据。

**技术栈：** TypeScript、React、Vitest、i18next、现有 Replay Facade 与绑定音频领域服务。

---

### 任务 1：恢复已删除的音频文本

**文件：**
- 修改：`src/renderer/application/domain/replay/audio/BoundAudioTranscriptionService.ts`
- 修改：`src/renderer/application/domain/replay/core/audio/ReplayBoundAudioTranscriptionCoordinator.ts`
- 测试：`src/renderer/application/domain/replay/core/audio/__test__/ReplayBoundAudioTranscriptionCoordinator.test.ts`

- [ ] 编写失败测试：问题或回答为空且音频转写已 ready 时，不调用 provider，直接聚合 ready 文本写回。
- [ ] 串行运行协调器测试并确认断言失败。
- [ ] 暴露受控的 ready 文本恢复入口，并在缺失文本检查中区分 ready 与 pending 音频。
- [ ] 串行运行协调器测试确认通过。

### 任务 2：统一文本与单卡结果覆盖率

**文件：**
- 修改：`src/renderer/application/domain/replay/sessionReviewCoverage/sessionReviewCoverage.ts`
- 测试：`src/renderer/application/domain/replay/sessionReviewCoverage/__test__/sessionReviewCoverage.test.ts`

- [ ] 编写失败测试：分别统计缺问题、缺回答、有音频支持和无音频支持的字段数，并把文本缺口纳入确认决策。
- [ ] 串行运行覆盖率测试并确认断言失败。
- [ ] 添加带中文注释的文本覆盖率结构和纯函数实现。
- [ ] 串行运行覆盖率测试确认通过。

### 任务 3：基于全部持久化卡片生成确认决策

**文件：**
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 修改：`src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- 修改：`src/renderer/features/interview/ui/InterviewReplayDetail.tsx`
- 测试：`src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts`
- 测试：`src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx`
- 测试：`src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx`

- [ ] 编写失败测试：分页外卡片文本缺口进入服务决策，Hook 仅在需要时打开确认框，否则直接生成。
- [ ] 串行运行相关测试并确认断言失败。
- [ ] 服务读取 `listFullCardsForExport`，Hook 异步请求决策，详情页移除本地覆盖率推断。
- [ ] 串行运行相关测试确认通过。

### 任务 4：确认框展示文本统计

**文件：**
- 修改：`src/renderer/features/replay/model/replayConfirmationDialog.ts`
- 修改：`src/renderer/features/interview/ui/replayReview/ReplayConfirmationDialog.tsx`
- 修改：`src/renderer/features/interview/ui/replayReview/replayReviewText.ts`
- 修改：`src/locales/zh-CN/interview.json`
- 修改：`src/locales/en/interview.json`
- 修改：`src/renderer/features/interview/ui/replayReview/__storybooks__/ReplayConfirmationDialog.stories.tsx`
- 测试：`src/renderer/features/interview/ui/replayReview/__test__/ReplayConfirmationDialog.test.tsx`

- [ ] 编写失败测试：确认框显示缺问题、缺回答、有音频和无音频四项统计。
- [ ] 串行运行确认框测试并确认断言失败。
- [ ] 扩展对话框状态和国际化文案，使用稳定的原生工具布局展示统计。
- [ ] 串行运行确认框测试确认通过。

### 任务 5：完整验证

- [ ] 串行运行所有受影响测试文件。
- [ ] 运行 `pnpm typecheck`、国际化键检查、Biome 和 `git diff --check`。
- [ ] 检查 Storybook 状态数据覆盖混合缺口，但不启动 Storybook。
