# 双音频审查问题修复实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 防止候选人回答写错卡片，支持未绑定本地音频恢复绑定，并让面试官评分显式使用简历与 JD 上下文。

**架构：** 草稿提交以 `CaptureDraft.targetCardId` 作为不可变持久化目标；未绑定音频继续保存在 session metadata，并通过显式 action 重新绑定到用户选择的卡片；评分用例从 session interview context 提取已规范化的简历和 JD 摘要后传给现有 AI task spec。

**技术栈：** TypeScript、React、Vitest、Electron replay metadata。

---

### 任务 1：固定 CaptureDraft 的目标卡

**文件：**
- 修改：`src/renderer/features/replay/actions/actionExecutors.ts`
- 测试：`src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts`

- [x] **步骤 1：编写失败的测试**

```ts
it('keeps an interviewer draft when its original target card is no longer active', async () => {
  const result = await executeReplaySubmitCaptureDraft({
    mode: 'interviewer', activeCardId: 'card-2', draft: createAnswerDraft(),
    replayService, sessionId: 'session-1', setActiveCardId: vi.fn(), setCaptureDraft,
  });
  expect(result).toEqual({ kind: 'target_card_mismatch', draft: createAnswerDraft() });
  expect(replayService.updateCandidateAnswer).not.toHaveBeenCalled();
});
```

- [x] **步骤 2：运行测试验证失败**

运行：`pnpm vitest --run src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts`

预期：FAIL，因为当前实现会把回答写到 `card-2`。

- [x] **步骤 3：编写最少实现代码**

```ts
const cardId = input.draft.targetCardId;
if (!cardId || cardId !== input.activeCardId) {
  return { kind: 'target_card_mismatch', draft: input.draft };
}
```

- [x] **步骤 4：运行测试验证通过**

运行：`pnpm vitest --run src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts`

预期：PASS。

### 任务 2：恢复绑定未归属的 local 音频

**文件：**
- 修改：`src/renderer/application/domain/replay/audioBindings.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 修改：`src/renderer/application/types/InterviewApplicationTypes.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayActions.ts`
- 修改：`src/renderer/features/interview/ui/replayReview/ReplayCardAudioEvidence.tsx`
- 测试：`src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts`
- 测试：`src/renderer/features/replay/actions/__test__/replayOverlayActions.localAudioBinding.test.ts`

- [x] **步骤 1：编写失败的测试**

```ts
it('moves an unbound local segment to the requested card and removes the unbound record', async () => {
  await service.rebindUnboundAudioSegment({ sessionId: 'session-1', cardId: 'card-1', segmentId: 'local-segment-1' });
  expect(facade.updateCard).toHaveBeenCalledWith('session-1', 'card-1', expect.anything());
  expect(facade.updateSession).toHaveBeenCalledWith('session-1', expect.objectContaining({ metadata: { unboundAudioSegments: [] } }));
});
```

- [x] **步骤 2：运行测试验证失败**

运行：`pnpm vitest --run src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts`

预期：FAIL，因为 `rebindUnboundAudioSegment` 尚不存在。

- [x] **步骤 3：编写最少实现代码**

```ts
const segment = readUnboundAudioSegments(session.metadata).find(item => item.segmentId === input.segmentId);
if (!segment) return { kind: 'missing_unbound_segment' };
await this.updateCard(input.sessionId, input.cardId, { metadata: mergeAudioBinding(card.metadata, resolveAudioBindingSlot(segment.semanticRole), segment) });
await this.updateSession(input.sessionId, { metadata: removeUnboundAudioSegment(session.metadata, input.segmentId) });
```

- [x] **步骤 4：运行测试验证通过**

运行：`pnpm vitest --run src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.localAudioBinding.test.ts`

预期：PASS。

### 任务 3：评分显式携带简历与 JD

**文件：**
- 修改：`src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts`
- 测试：`src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts`

- [x] **步骤 1：编写失败的测试**

```ts
expect(aiExecutor.assessCandidateAnswer).toHaveBeenCalledWith(expect.objectContaining({
  resumeSummary: '3 年前端经验',
  jobSummary: 'React 工程师',
}));
```

- [x] **步骤 2：运行测试验证失败**

运行：`pnpm vitest --run src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts`

预期：FAIL，因为 use case 未读取 session interview context。

- [x] **步骤 3：编写最少实现代码**

```ts
const context = readInterviewerContext(input.session.metadata);
await this.deps.aiExecutor.assessCandidateAnswer({ ..., resumeSummary: context.resumeSummary, jobSummary: context.jobSummary });
```

- [x] **步骤 4：运行测试验证通过**

运行：`pnpm vitest --run src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts`

预期：PASS。

### 任务 4：全量验证

**文件：**
- 验证：本计划涉及的测试、`pnpm lint`、`pnpm typecheck`

- [x] **步骤 1：运行定向回归测试**

运行：`pnpm vitest --run --maxWorkers=1 --no-file-parallelism <所有修改的测试文件>`

预期：全部 PASS。

- [x] **步骤 2：运行静态检查**

运行：`pnpm lint && pnpm typecheck`

预期：退出码为 0。
