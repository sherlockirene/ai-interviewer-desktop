# 整轮复盘分阶段重试与进度弹框实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:test-driven-development 按任务内联执行；本次用户已明确要求直接执行。

**目标：** 将确认后的多阶段箭头进度弹框落入生产代码，并确保失败重试从失败阶段继续执行后续阶段。

**架构：** 复用现有 `SessionReviewProgressPhase` 作为唯一阶段标识。UI 将失败阶段传到 replay hook，hook 按面试模式委托现有服务；面试者 runner 与面试官 session service 根据起始阶段跳过已完成阶段，并继续串行推进。生产 Storybook 直接渲染真实组件，临时概念文件在完成后删除。

**技术栈：** TypeScript、React、Vitest、Storybook、Tailwind CSS、Electron renderer application services。

---

## 文件职责

- 修改 `src/renderer/application/domain/replay/review/ReviewBatchRunner.ts`：支持从指定阶段执行。
- 修改 `src/renderer/application/domain/replay/core/review/ReplaySessionReviewWorkflow.ts`：面试者模式传递起始阶段并发布正确进度。
- 修改 `src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewService.ts`：面试官模式按起始阶段跳过前序步骤。
- 修改 replay coordinator、facade 与 hook：贯通带阶段的重试命令。
- 修改 `InterviewReplayDetail.tsx`：将失败时保留的阶段传给重试回调。
- 修改 `SessionReviewProgressOverlay.tsx`、文案、样式和生产 Storybook：落地确认视觉。
- 删除两个 `*Concept.stories.tsx` 临时视觉原型，避免重复架构。

### 任务 1：锁定阶段续跑领域行为

**测试：**
- `src/renderer/application/domain/replay/review/__test__/ReviewBatchRunner.test.ts`
- `src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewService.test.ts`

- [ ] **步骤 1：编写失败测试**

```ts
await runner.runSessionReview({
  sessionId: 'session-1',
  startPhase: 'reviewing_cards',
  audioCards,
  cards,
});
expect(completeMissingText).not.toHaveBeenCalled();
expect(generateCardReview).toHaveBeenCalled();
expect(generateSessionReview).toHaveBeenCalled();
```

```ts
await service.generateWithMissing({
  sessionId: 'session-1',
  startPhase: 'generating_session',
});
expect(completeMissingText).not.toHaveBeenCalled();
expect(generateAssessment).not.toHaveBeenCalled();
expect(reviewSession).toHaveBeenCalled();
```

- [ ] **步骤 2：串行运行测试并确认断言失败**

```bash
pnpm vitest --run \
  src/renderer/application/domain/replay/review/__test__/ReviewBatchRunner.test.ts \
  src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewService.test.ts \
  --maxWorkers=1 --no-file-parallelism
```

- [ ] **步骤 3：实现最小阶段跳过逻辑**

```ts
if (startPhase === 'transcribing_audio') await completeAudio();
if (startPhase !== 'generating_session') await completeCards();
await generateSession();
```

- [ ] **步骤 4：重新运行同一命令确认通过**

### 任务 2：贯通 UI 到应用服务的阶段重试参数

**测试：**
- `src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx`
- `src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx`
- replay service 现有 review 测试。

- [ ] **步骤 1：编写失败测试**

```ts
result.current.onRetrySessionReview('reviewing_cards');
expect(runtimeService.generateSessionReview).toHaveBeenCalledWith(
  'session-1',
  'reviewing_cards'
);
```

```ts
retryButton.click();
expect(onRetrySessionReview).toHaveBeenCalledWith('reviewing_cards');
```

- [ ] **步骤 2：串行运行相关测试确认失败**

- [ ] **步骤 3：扩展 hook、facade、coordinator 和 workflow 的阶段参数**

```ts
onRetrySessionReview: (phase: SessionReviewProgressPhase) => void;
```

- [ ] **步骤 4：串行运行相关测试确认通过**

### 任务 3：落地确认后的生产视觉

**测试：**
- `src/renderer/features/interview/ui/replayReview/__test__/SessionReviewProgressOverlay.test.tsx`
- `src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx`

- [ ] **步骤 1：先把原型视觉契约写成失败断言**

```ts
expect(overlay.querySelectorAll('[data-session-review-stage]')).toHaveLength(3);
expect(overlay.querySelector('[data-session-review-stage-active]')).toHaveTextContent(
  'Card review'
);
expect(overlay.querySelector('[data-session-review-current-progress]')).toBeTruthy();
```

- [ ] **步骤 2：运行 UI 测试确认旧视觉失败**

- [ ] **步骤 3：在现有组件中实现石墨中性色、阶段箭头、克制语义色和状态动效**

- [ ] **步骤 4：生产 Storybook 补齐音频、逐卡、汇总、成功和分阶段失败状态**

- [ ] **步骤 5：删除临时概念 Storybook 文件并保持生产组件唯一**

### 任务 4：验证

- [ ] **步骤 1：串行运行所有触达测试**
- [ ] **步骤 2：运行 `pnpm typecheck`**
- [ ] **步骤 3：运行 Biome、i18n key 与 `git diff --check`**
- [ ] **步骤 4：检查工作树，确认没有修改无关文件**
