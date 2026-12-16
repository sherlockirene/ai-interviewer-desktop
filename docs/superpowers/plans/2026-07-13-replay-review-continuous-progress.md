# 整轮复盘连续进度实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 将“补齐后生成”收敛为服务层连续批处理，使全局遮罩覆盖补齐和整轮生成的完整生命周期。

**架构：** 面试者模式复用已有 `generateSessionReview`，面试官模式新增同职责的批处理服务入口。UI hook 不再直接循环单卡请求，只选择对应服务入口；既有 `reviewStatus` 与 `reviewProgress` 驱动遮罩。

**技术栈：** TypeScript、React hooks、Vitest、既有 InterviewReplayService。

---

### 任务 1：锁定 UI 到服务层的调用边界

**文件：**
- 修改：`src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx`
- 修改：`src/renderer/features/replay/hooks/useInterviewReplayState.ts`

- [x] **步骤 1：编写失败的测试**

```ts
it('delegates completion to one session batch command', async () => {
  result.current.onCompleteMissingSessionReviewCards(['card-1']);
  await waitFor(() => {
    expect(runtimeService.generateSessionReview).toHaveBeenCalledWith('session-1');
  });
  expect(runtimeService.generateCardReview).not.toHaveBeenCalled();
});
```

- [x] **步骤 2：串行运行测试验证失败**

运行：
`pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx`

预期：失败，当前实现直接调用 `generateCardReview`。

- [x] **步骤 3：编写最少实现代码**

```ts
if (interviewMode === 'interviewer') {
  void runtime.service.generateInterviewerSessionReviewWithMissing(sessionId);
  return;
}
void runtime.service.generateSessionReview(sessionId);
```

- [x] **步骤 4：串行运行测试验证通过**

运行同步骤 2 命令，预期通过。

### 任务 2：为面试官模式补齐连续批处理入口

**文件：**
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 修改：`src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts`

- [x] **步骤 1：编写失败的测试**

```ts
await service.generateInterviewerSessionReviewWithMissing('session-1');
expect(service.getViewState().reviewStatus).toBe('ready');
expect(generateInterviewerAssessment).toHaveBeenCalledTimes(1);
expect(generateInterviewerSessionReview).toHaveBeenCalledWith('session-1');
```

- [x] **步骤 2：串行运行测试验证失败**

运行：
`pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts`

预期：失败，服务入口尚不存在。

- [x] **步骤 3：编写最少实现代码**

```ts
this.state.setViewState({ reviewStatus: 'generating', reviewProgress });
for (const card of missingCards) {
  if (this.reviewCancelRequested) return;
  await this.generateInterviewerAssessment(sessionId, card.cardId);
  this.state.setViewState({ reviewProgress: nextProgress });
}
if (!this.reviewCancelRequested) {
  await this.generateInterviewerSessionReview(sessionId);
}
```

- [x] **步骤 4：串行运行测试验证通过**

运行同步骤 2 命令，预期通过。

### 任务 3：回归验证与提交

**文件：**
- 修改：`docs/superpowers/specs/2026-07-13-replay-review-continuous-progress-design.md`
- 修改：`docs/superpowers/plans/2026-07-13-replay-review-continuous-progress.md`

- [x] **步骤 1：运行类型检查**

运行：`pnpm typecheck`

预期：通过。

- [x] **步骤 2：运行完整串行测试**

运行：`pnpm test`

预期：除已知基线失败外，新增与受影响测试通过。

- [x] **步骤 3：提交改动**

```bash
git add src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts \
  src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts \
  src/renderer/features/replay/hooks/useInterviewReplayState.ts \
  src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.review.test.tsx \
  docs/superpowers/specs/2026-07-13-replay-review-continuous-progress-design.md \
  docs/superpowers/plans/2026-07-13-replay-review-continuous-progress.md
git commit -m "fix(replay): 连续展示整轮生成进度"
```
