# 双模式正确性闭环实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用
> superpowers:executing-plans 在当前会话逐任务实现本计划。步骤使用复选框跟踪。

**目标：** 补齐面试官模式下一题确认、独立重试和评分异步回写的正确性边界，避免重复建卡与旧回答评分覆盖新回答。

**架构：** 保留 `InterviewReplayService` 作为公开门面，把下一题确认防重入和评分输入版本校验下沉到可单测的领域逻辑。下一题重新生成复用现有 AI 执行器，但只更新 `nextQuestionDraft`，不改动已成功的 `interviewerAssessment`。

**技术栈：** TypeScript、React、Vitest、Electron renderer application domain。

---

## 文件结构

- 修改 `src/renderer/application/domain/replay/interviewerReview/types.ts`
  - 为评分 metadata 增加输入指纹，支持异步结果守门。
- 修改 `src/renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata.ts`
  - 统一 generating/stale/输入指纹读写。
- 修改 `src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts`
  - AI 返回后校验候选人回答是否仍为请求时版本。
  - 增加只重新生成下一题、不覆盖评分的入口。
- 修改 `src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
  - 注入最新卡片读取器。
  - 增加确认 draft 防重入和独立重试门面。
- 修改 `src/renderer/features/replay/actions/replayOverlayActions.ts`
  - 将重新生成动作路由到独立下一题入口。
- 修改 `src/renderer/features/replay/hooks/useInterviewReplayState.ts`
  - 对确认下一题动作增加 UI/action 层防重入。
- 修改相邻 `__test__` 测试文件，覆盖所有新增行为。

### 任务 1：评分输入版本守门

- [x] 先在 `CandidateAssessmentUseCase.test.ts` 增加测试：评分期间候选人回答变化时，旧 AI 结果不得写成 ready。
- [x] 运行该测试，确认因缺少最新卡片校验而失败。
- [x] 为 assessment 输入增加稳定 hash，并向 use case 注入 `getCard`。
- [x] AI 返回后重新读取卡片；hash 不一致时丢弃迟到结果。
- [x] 运行相邻测试确认转绿。

### 任务 2：下一题独立重试

- [x] 先增加测试：已有 ready assessment、下一题 error 时，重试成功只更新 draft。
- [x] 增加测试：重试失败时保留原 ready assessment/result。
- [x] 运行测试，确认当前完整评分重跑行为导致失败。
- [x] 在 `CandidateAssessmentUseCase` 增加 `regenerateNextQuestion`，只消费 AI 返回的 nextQuestion。
- [x] 在 `InterviewReplayService` 暴露 `regenerateNextQuestionDraft`，action 改调新入口。
- [x] 运行 use case、service、action 测试确认转绿。

### 任务 3：下一题确认幂等与防重入

- [x] 先增加并发测试：对同一 ready draft 并发确认两次只能创建一张卡。
- [x] 运行测试，确认当前实现创建两张卡。
- [x] 在 service 中按 `sessionId/sourceCardId` 设置确认锁，并用 `finally` 释放。
- [x] 在 hook pending action guard 中纳入 `CONFIRM_NEXT_QUESTION_DRAFT`。
- [x] 运行 service、action、hook 测试确认转绿。

### 任务 4：删除与状态失效边界

- [x] 先增加测试：删除评分生成中的卡后，迟到结果不得恢复该卡状态。
- [x] 先增加测试：候选人回答更新后，ready session interviewer review 必须失效。
- [x] 运行测试确认失败。
- [x] 为异步评分写回增加卡片存在性校验；更新回答时清除整轮评价。
- [x] 运行相邻回归测试确认转绿。

### 任务 5：验证与收尾

- [x] 运行双模式、capture draft、interviewer review、audio binding 目标测试。
- [x] 运行 `pnpm run typecheck`。
- [x] 运行带路径的 `pnpm exec biome lint <touched-files>`。
- [x] 检查 `git diff --check` 和 worktree diff。
- [x] 记录每个任务的 red → green 命令与结果。

## 验证记录

- 目标回归：19 个测试文件、113 个测试通过。
- 类型检查：`pnpm run typecheck` 退出码 0。
- 改动文件 lint：Biome 检查 5 个 TS/TSX 文件，退出码 0。
- 全量测试首次运行发现 `ai-concurrent-display-issues.test.tsx` 在 jsdom
  销毁后遗留 React scheduler 任务；单独复跑稳定复现。按 TDD 将该文件的
  afterEach 改为先统一 cleanup、再清测试全局 Map 后，单文件 14/14 通过。
- 全量测试复跑：741 个文件通过、2 个跳过；4799 个测试通过、5 个跳过；
  `pnpm test` 退出码 0。
