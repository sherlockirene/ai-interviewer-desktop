# 双音频双模式审计修正实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 修正双模式的模式锁定、评分新鲜度、状态传播和下一题持久化幂等，并把相关职责从 `InterviewReplayService` 拆成独立服务。

**架构：** 保留 `InterviewReplayService` 公共 API 作为兼容门面；新增模式锁定纯函数、完整评分输入指纹和五个聚焦服务。Pending 始终由用户控制并在提交时操作当前 active card；下一题通过稳定 `draftId/sourceDraftId` 实现持久化幂等。

**技术栈：** TypeScript、React、Electron、Vitest、Testing Library、Storybook、SQLite、pnpm

---

## 文件结构

### 新增文件

- `src/renderer/application/domain/interviewMode/interviewModeLock.ts`
  - 根据 STT `status/operation` 计算模式切换是否锁定。
- `src/renderer/application/domain/interviewMode/__test__/interviewModeLock.test.ts`
  - 覆盖 idle、listening、starting、stopping。
- `src/renderer/application/domain/replay/interviewerReview/assessmentInputFingerprint.ts`
  - 生成完整单题评分输入快照和稳定 hash。
- `src/renderer/application/domain/replay/interviewerReview/__test__/assessmentInputFingerprint.test.ts`
  - 覆盖问题、参考答案、候选人回答和上下文变化。
- `src/renderer/application/domain/replay/capture/CaptureDraftCoordinator.ts`
  - 统一按模式提交 Pending，不持有卡片绑定状态。
- `src/renderer/application/domain/replay/capture/__test__/CaptureDraftCoordinator.test.ts`
  - 覆盖面试者 QA、面试官当前卡和无 active card。
- `src/renderer/application/domain/replay/audio/ReplayAudioBindingService.ts`
  - 负责 local 音频绑定、unbound 去重、恢复和删除。
- `src/renderer/application/domain/replay/audio/__test__/ReplayAudioBindingService.test.ts`
  - 覆盖绑定槽位、失败隔离和重复 segment。
- `src/renderer/application/domain/replay/interviewerReview/InterviewerAssessmentService.ts`
  - 负责评分状态、完整指纹、迟到结果和整轮 stale 传播。
- `src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerAssessmentService.test.ts`
  - 覆盖生成、输入变化、stale 和迟到结果。
- `src/renderer/application/domain/replay/interviewerReview/NextQuestionConfirmationService.ts`
  - 负责下一题完整创建、`sourceDraftId` 查重和恢复。
- `src/renderer/application/domain/replay/interviewerReview/__test__/NextQuestionConfirmationService.test.ts`
  - 覆盖并发、部分失败和重新进入后的幂等。
- `src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewService.ts`
  - 负责整轮评分聚合和 `generating/ready/stale/error`。
- `src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewService.test.ts`
  - 覆盖只聚合有效 ready 单题和 stale 历史保留。

### 修改文件

- `src/renderer/application/domain/interviewMode/interviewModeTypes.ts`
  - 从 `CaptureDraft` 删除 `targetCardId`。
- `src/renderer/application/domain/interviewMode/captureDraftInput.ts`
  - 删除目标卡参数。
- `src/renderer/application/domain/interviewMode/pendingSubmitAction.ts`
  - 面试官提交只要求当前 active card，不写入 draft。
- `src/renderer/features/interview/hooks/main/mainScreenState.machine.ts`
  - 将实时 STT 状态传给 replay state。
- `src/renderer/features/replay/hooks/useInterviewReplayState.ts`
  - 暴露 `isInterviewModeLocked`，锁定时拒绝模式切换，但不清空 Pending。
- `src/renderer/features/replay/actions/replayOverlayActions.ts`
  - 删除 draft 目标卡匹配逻辑，提交瞬间读取 active card。
- `src/renderer/features/replay/actions/actionExecutors.ts`
  - 委托 `CaptureDraftCoordinator`。
- `src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx`
  - 透传模式禁用状态和提示文案。
- `src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListFilters.tsx`
  - 禁用模式按钮并提供 title/aria 状态。
- `src/renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayList.stories.tsx`
  - 增加 STT 监听中模式锁定状态。
- `src/renderer/application/domain/replay/interviewerReview/types.ts`
  - 增加评分 `inputHash`、整轮 `stale`、draft `draftId`。
- `src/renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata.ts`
  - 增加 generating/ready/stale 写入函数。
- `src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts`
  - 使用完整输入指纹和最新快照。
- `src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewUseCase.ts`
  - 只聚合指纹有效的 ready 评分。
- `src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
  - 将 capture、audio、assessment、confirmation、session review 委托独立服务。
- `src/renderer/application/domain/replay/audioBindings.ts`
  - unbound segment 按 ID 幂等合并。
- `src/renderer/application/domain/replay/crud/write/replayCrud.write.ts`
  - 支持一次 upsert 完整下一题卡片。
- `src/renderer/application/domain/replay/commands/replayServiceCommands.ts`
- `src/renderer/application/domain/replay/core/write/replayWriteModel.ts`
- `src/renderer/application/domain/replay/core/facade/replayServiceFacades.ts`
  - 透传完整卡片创建输入。
- `src/renderer/features/replay/model/replayOverlayViewModel.ts`
  - 映射 stale 和 inputHash 状态。
- `src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx`
  - 展示单题和整轮 stale，保留旧结果。
- `src/renderer/features/interview/ui/InterviewReplayDetail.tsx`
  - 对应卡片显示 stale 状态并允许重新生成。
- `src/renderer/features/interview/ui/interviewerReview/__storybooks__/InterviewerReviewPanel.stories.tsx`
  - 增加单题 stale、整轮 stale。
- `docs/superpowers/specs/2026-07-02-dual-audio-dual-mode-design.md`
- `docs/superpowers/plans/2026-07-02-dual-audio-dual-mode-phase2.md`
  - 统一 `card.metadata.nextQuestionDraft` 口径。

---

### 任务 1：锁定 STT 运行期间的模式切换

**文件：**
- 创建：`src/renderer/application/domain/interviewMode/interviewModeLock.ts`
- 创建：`src/renderer/application/domain/interviewMode/__test__/interviewModeLock.test.ts`
- 修改：`src/renderer/features/interview/hooks/main/mainScreenState.machine.ts`
- 修改：`src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- 测试：`src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx`

- [ ] **步骤 1：编写模式锁定失败测试**

```ts
import { describe, expect, it } from 'vitest';
import { isInterviewModeLocked } from '../interviewModeLock';

describe('isInterviewModeLocked', () => {
  it.each([
    { status: 'listening', operation: 'idle' },
    { status: 'idle', operation: 'starting' },
    { status: 'listening', operation: 'stopping' },
  ] as const)('locks mode for $status/$operation', stt => {
    expect(isInterviewModeLocked(stt)).toBe(true);
  });

  it('unlocks mode after STT is fully idle', () => {
    expect(isInterviewModeLocked({ status: 'idle' })).toBe(false);
  });
});
```

在 hook 测试中断言 listening 时调用 `onSetInterviewMode` 不改变模式，也不清空 Pending；idle 时可以切换。

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/interviewMode/__test__/interviewModeLock.test.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx
```

预期：FAIL，`interviewModeLock` 尚不存在，hook 也尚未接收 STT 状态。

- [ ] **步骤 3：实现最小模式锁定**

```ts
import type { SttState } from 'renderer/application/types/InterviewApplicationTypes';

/** 判断 STT 是否正在运行或处于启停边界。 */
export const isInterviewModeLocked = (
  /** 当前 STT 状态；operation 优先覆盖稳定 status。 */
  stt: Pick<SttState, 'status' | 'operation'>
): boolean =>
  stt.status === 'listening' ||
  stt.operation === 'starting' ||
  stt.operation === 'stopping';
```

给 `useInterviewReplayState` 增加第四个参数 `sttState`，由 `mainScreenState.machine.ts` 传入 `viewState.stt`。返回 `isInterviewModeLocked`，并在 `onSetInterviewMode` 中锁定时直接返回；不得调用 `setPendingQuestion`。

- [ ] **步骤 4：串行运行绿灯测试**

运行步骤 2 命令，预期全部 PASS。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application/domain/interviewMode src/renderer/features/interview/hooks/main/mainScreenState.machine.ts src/renderer/features/replay/hooks/useInterviewReplayState.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.captureDraft.test.tsx
git commit -m "fix(dual-mode): 锁定语音识别期间模式切换"
```

### 任务 2：展示模式锁定 UI 和 Storybook

**文件：**
- 修改：`src/renderer/features/interview/ui/layout/mainReplaySidebar.tsx`
- 修改：`src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx`
- 修改：`src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListFilters.tsx`
- 修改：`src/renderer/features/replay/ui/InterviewReplay/__test__/InterviewReplayList.test.tsx`
- 修改：`src/renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayList.stories.tsx`
- 修改：`src/locales/zh-CN/interview.json`
- 修改：`src/locales/en/interview.json`

- [ ] **步骤 1：编写失败测试和 Storybook 状态**

测试传入 `interviewModeLocked` 后两个模式按钮均 disabled，点击不触发 callback，并能读取“停止语音识别后可切换模式”的 title。

```tsx
const locked = renderList({ interviewModeLocked: true });
expect(locked.getByRole('button', { name: 'Interviewer mode' })).toBeDisabled();
await userEvent.click(locked.getByRole('button', { name: 'Interviewer mode' }));
expect(onInterviewModeChange).not.toHaveBeenCalled();
```

Story 名称使用 `ModeLockedWhileSttListening`。

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/features/replay/ui/InterviewReplay/__test__/InterviewReplayList.test.tsx
```

预期：FAIL，组件尚无 `interviewModeLocked` props。

- [ ] **步骤 3：实现最小 UI 透传**

给 list 和 filters 增加带中文注释的参数：

```ts
/** STT 运行中禁止切换面试模式。 */
interviewModeLocked?: boolean;
/** 模式被锁定时展示的说明。 */
interviewModeLockedHint?: string;
```

按钮使用 `disabled={interviewModeLocked}`，禁用样式只增加 opacity/cursor，不改变布局。

- [ ] **步骤 4：串行运行绿灯和类型检查**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/features/replay/ui/InterviewReplay/__test__/InterviewReplayList.test.tsx
pnpm typecheck
```

预期：两条命令依次退出 0。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/features/interview/ui/layout/mainReplaySidebar.tsx src/renderer/features/replay/ui/InterviewReplay src/locales/zh-CN/interview.json src/locales/en/interview.json
git commit -m "feat(dual-mode): 展示模式锁定状态"
```

### 任务 3：删除草稿卡片绑定并按当前 active card 提交

**文件：**
- 修改：`src/renderer/application/domain/interviewMode/interviewModeTypes.ts`
- 修改：`src/renderer/application/domain/interviewMode/captureDraftInput.ts`
- 修改：`src/renderer/application/domain/interviewMode/pendingSubmitAction.ts`
- 创建：`src/renderer/application/domain/replay/capture/CaptureDraftCoordinator.ts`
- 创建：`src/renderer/application/domain/replay/capture/__test__/CaptureDraftCoordinator.test.ts`
- 修改：`src/renderer/features/replay/actions/actionExecutors.ts`
- 修改：`src/renderer/features/replay/actions/replayOverlayActions.ts`
- 修改测试：所有 `captureDraft` 相关 sibling 测试。

- [ ] **步骤 1：先改测试要求 current active card 为唯一目标**

```ts
it('submits interviewer pending text to the active card at submit time', async () => {
  const coordinator = createCoordinator();
  const result = await coordinator.submit({
    mode: 'interviewer',
    sessionId: 'session-1',
    activeCardId: 'card-2',
    draft: buildRemoteCaptureDraft({ mode: 'interviewer', text: '回答' }),
  });
  expect(updateCandidateAnswer).toHaveBeenCalledWith(
    'session-1',
    'card-2',
    '回答',
    'capture_draft'
  );
  expect(result).toEqual({ kind: 'candidate_answer_saved', cardId: 'card-2' });
});
```

补充无 active card 时返回 `missing_active_card`、不清空 draft、不调用持久化。

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/interviewMode/__test__/captureDraftInput.test.ts src/renderer/application/domain/interviewMode/__test__/pendingSubmitAction.test.ts src/renderer/application/domain/replay/capture/__test__/CaptureDraftCoordinator.test.ts src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.captureDraft.test.ts
```

预期：FAIL，现有 draft 仍要求 `targetCardId` 且 coordinator 不存在。

- [ ] **步骤 3：实现最小 coordinator 并删除 targetCardId**

```ts
export type CaptureDraftSubmitResult =
  | { kind: 'question_created'; cardId: string }
  | { kind: 'candidate_answer_saved'; cardId: string }
  | { kind: 'missing_active_card'; draft: CaptureDraft }
  | { kind: 'empty_draft' };
```

面试官分支只使用参数 `activeCardId`；缺失时原样返回 draft。面试者分支保持创建问题卡行为。action 层仅在 `candidate_answer_saved` 后触发评分。

- [ ] **步骤 4：串行运行绿灯测试**

运行步骤 2 命令，预期全部 PASS。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application/domain/interviewMode src/renderer/application/domain/replay/capture src/renderer/features/replay/actions
git commit -m "refactor(dual-mode): 简化草稿当前卡提交语义"
```

### 任务 4：定义完整评分指纹和 stale metadata

**文件：**
- 创建：`src/renderer/application/domain/replay/interviewerReview/assessmentInputFingerprint.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/__test__/assessmentInputFingerprint.test.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/types.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts`

- [ ] **步骤 1：编写完整字段和 stale 失败测试**

```ts
const base = {
  questionText: '问题',
  referenceAnswer: { summary: '摘要', keyPoints: ['A'], explanation: '说明' },
  candidateAnswerText: '回答',
  interviewContext: '上下文',
};

expect(await resolveAssessmentInputHash(base)).not.toBe(
  await resolveAssessmentInputHash({
    ...base,
    referenceAnswer: { ...base.referenceAnswer, explanation: '新说明' },
  })
);
```

metadata 测试断言 stale 保留旧 result/inputHash，整轮 stale 保留旧 result。

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/interviewerReview/__test__/assessmentInputFingerprint.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts
```

预期：FAIL，完整指纹模块和整轮 stale 尚不存在。

- [ ] **步骤 3：实现类型和纯函数**

```ts
export type AssessmentInputSnapshot = {
  /** 当前题目。 */
  questionText: string;
  /** 不含 reasoning 的参考答案。 */
  referenceAnswer: NextQuestionReferenceAnswer;
  /** 候选人实际回答。 */
  candidateAnswerText: string;
  /** 简历、JD 和 prompt context 的稳定组合。 */
  interviewContext: string;
};
```

使用稳定 JSON 和现有 `sha256`。给 assessment metadata 增加 `inputHash?: string`；给 session review status 增加 `stale`。新增 `markInterviewerSessionReviewStale`，无现有结果时保持原 metadata。

- [ ] **步骤 4：串行运行绿灯测试**

运行步骤 2 命令，预期全部 PASS。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application/domain/replay/interviewerReview
git commit -m "feat(review): 增加评分指纹和过期状态"
```

### 任务 5：实现评分迟到保护和整轮 stale 传播

**文件：**
- 创建：`src/renderer/application/domain/replay/interviewerReview/InterviewerAssessmentService.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerAssessmentService.test.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 修改：`src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts`

- [ ] **步骤 1：编写输入变化和传播失败测试**

覆盖以下可观察行为：

```ts
it('drops a late result when reference answer changed', async () => {
  aiExecutor.assessCandidateAnswer.mockImplementation(async () => {
    latestCard.explanation = '请求期间修改';
    return readyResult;
  });
  await service.generate({ session, card: originalCard });
  expect(updateCard).not.toHaveBeenCalledWith(
    session.id,
    card.cardId,
    expect.objectContaining({
      metadata: expect.objectContaining({
        interviewerAssessment: expect.objectContaining({ status: 'ready' }),
      }),
    })
  );
});
```

另测单题 ready 写入后调用 session stale 写入；候选人回答、问题或参考答案更新时卡片 assessment stale 且 draft 清除。

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerAssessmentService.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
```

预期：FAIL，当前 hash 忽略参考答案，且整轮评分不会 stale。

- [ ] **步骤 3：实现 assessment service**

服务依赖必须用中文注释并显式定义：

```ts
export type InterviewerAssessmentServiceDeps = {
  /** 读取包含详情字段的最新卡片。 */
  getFullCard: (sessionId: string, cardId: string) => Promise<CandidateAssessmentCard | undefined>;
  /** 读取最新会话上下文。 */
  getSession: (sessionId: string) => CandidateAssessmentSession | undefined;
  /** 写回卡片 metadata。 */
  updateCard: CandidateAssessmentUseCaseDeps['updateCard'];
  /** 写回会话 metadata。 */
  updateSession: (sessionId: string, patch: InterviewSessionUpdate) => Promise<unknown>;
};
```

门面只负责传入依赖和委托。禁止在 facade 中复制 hash 或 stale 算法。

- [ ] **步骤 4：串行运行绿灯测试**

运行步骤 2 命令，预期全部 PASS。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application/domain/replay/interviewerReview src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
git commit -m "fix(review): 阻止过期评分覆盖最新输入"
```

### 任务 6：让卡片和整轮 UI 展示 stale

**文件：**
- 修改：`src/renderer/features/replay/model/replayOverlayViewModel.ts`
- 修改：`src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx`
- 修改：`src/renderer/features/interview/ui/InterviewReplayDetail.tsx`
- 修改：`src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx`
- 修改：`src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx`
- 修改：`src/renderer/features/interview/ui/interviewerReview/__storybooks__/InterviewerReviewPanel.stories.tsx`
- 修改中英文 locale。

- [ ] **步骤 1：编写 stale UI 失败测试和 stories**

```tsx
render(<InterviewerReviewPanel assessment={staleAssessment} sessionReview={staleSessionReview} />);
expect(screen.getByText('评分已过期')).toBeInTheDocument();
expect(screen.getByText('部分单题内容已变化，请重新生成')).toBeInTheDocument();
expect(screen.getByText(staleAssessment.result!.summary)).toBeInTheDocument();
```

Story 增加 `AssessmentStale` 和 `SessionReviewStale`。

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx
```

预期：FAIL，stale 仍只展示旧结果，没有状态提示。

- [ ] **步骤 3：实现最小展示**

DisplayModel 继续渲染旧结果；panel 在结果上方增加低干扰 warning 文本。卡片动作按 stale 显示“重新生成评分”，不得新增新的业务卡片组件。

- [ ] **步骤 4：串行运行绿灯和类型检查**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx
pnpm typecheck
```

预期：两条命令依次退出 0。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/features/replay/model src/renderer/features/interview/ui src/locales/zh-CN/interview.json src/locales/en/interview.json
git commit -m "feat(review-ui): 展示评分过期状态"
```

### 任务 7：定义下一题 draft identity 和完整卡片创建

**文件：**
- 修改：`src/renderer/application/domain/replay/interviewerReview/types.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata.ts`
- 修改：`src/renderer/application/domain/replay/crud/write/replayCrud.write.ts`
- 修改：`src/renderer/application/domain/replay/commands/replayServiceCommands.ts`
- 修改：`src/renderer/application/domain/replay/core/write/replayWriteModel.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/replayServiceFacades.ts`
- 测试：相邻 write/model/facade 测试。

- [ ] **步骤 1：编写 draftId 和一次 upsert 失败测试**

```ts
expect(writeNextQuestionDraftReady({}, input).nextQuestionDraft).toMatchObject({
  draftId: 'next-card-1-100',
  sourceCardId: 'card-1',
});

await createReplayCard(deps, {
  cardId: 'next-next-card-1-100',
  interviewId: 'session-1',
  questionText: '下一题',
  summary: '摘要',
  keyPoints: ['要点'],
  explanation: '解释',
  createdAt: 100,
  metadata: { sourceDraftId: 'next-card-1-100', sourceCardId: 'card-1' },
});
expect(facade.upsertCard).toHaveBeenCalledTimes(1);
```

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts src/renderer/application/domain/replay/core/write/__test__/InterviewReplayRecorder.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
```

预期：FAIL，draft 没有 ID，普通 createCard 只接受 questionText。

- [ ] **步骤 3：实现稳定 ID 和完整创建输入**

`writeNextQuestionDraftReady` 接收或生成稳定 `draftId`；AI 同一次结果重复写入时复用已有 draft ID。新增 `createCardFromInput(input: InterviewCardCreateInput)`，普通 `createCard` 继续作为兼容包装。

- [ ] **步骤 4：串行运行绿灯测试**

运行步骤 2 命令，预期全部 PASS。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application/domain/replay/interviewerReview src/renderer/application/domain/replay/crud/write src/renderer/application/domain/replay/commands src/renderer/application/domain/replay/core/write src/renderer/application/domain/replay/core/facade/replayServiceFacades.ts
git commit -m "feat(next-question): 增加草稿身份和完整建卡"
```

### 任务 8：实现下一题持久化幂等确认

**文件：**
- 创建：`src/renderer/application/domain/replay/interviewerReview/NextQuestionConfirmationService.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/__test__/NextQuestionConfirmationService.test.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 修改：`src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts`

- [ ] **步骤 1：编写部分失败和重新进入失败测试**

```ts
it('reuses a card created from the same draft after cleanup failed', async () => {
  findCardBySourceDraftId.mockResolvedValueOnce(undefined).mockResolvedValueOnce(existingCard);
  clearDraft.mockRejectedValueOnce(new Error('write failed')).mockResolvedValueOnce(undefined);

  await expect(service.confirm(input)).rejects.toThrow('write failed');
  await expect(service.confirm(input)).resolves.toEqual(existingCard);
  expect(createCardFromInput).toHaveBeenCalledTimes(1);
});
```

另测两个并发 confirm 只创建一次。

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/interviewerReview/__test__/NextQuestionConfirmationService.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
```

预期：FAIL，当前流程只使用进程内 set 且分三次持久化。

- [ ] **步骤 3：实现幂等服务并委托门面**

服务输入和依赖使用中文注释：

```ts
export type NextQuestionConfirmationDeps = {
  /** 按来源草稿 ID 查找已创建的新卡。 */
  findCardBySourceDraftId: (sessionId: string, draftId: string) => Promise<InterviewCard | undefined>;
  /** 一次写入题目、参考答案和来源 metadata。 */
  createCardFromInput: (input: InterviewCardCreateInput) => Promise<InterviewCard | null>;
  /** 清除来源卡上的下一题草稿。 */
  clearSourceDraft: (sessionId: string, sourceCard: InterviewCard) => Promise<void>;
};
```

门面保留 `confirmNextQuestionDraft(sessionId, sourceCardId)` 签名和现有进程内锁。

- [ ] **步骤 4：串行运行绿灯测试**

运行步骤 2 命令，预期全部 PASS。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application/domain/replay/interviewerReview src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
git commit -m "fix(next-question): 保证确认操作持久化幂等"
```

### 任务 9：拆分音频绑定服务并修复 unbound 去重

**文件：**
- 创建：`src/renderer/application/domain/replay/audio/ReplayAudioBindingService.ts`
- 创建：`src/renderer/application/domain/replay/audio/__test__/ReplayAudioBindingService.test.ts`
- 修改：`src/renderer/application/domain/replay/audioBindings.ts`
- 修改：`src/renderer/application/domain/replay/__test__/audioBindings.test.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`

- [ ] **步骤 1：编写重复 segment 和服务失败隔离测试**

```ts
const first = mergeUnboundAudioSegment({}, segment);
const second = mergeUnboundAudioSegment(first, segment);
expect(readUnboundAudioSegments(second)).toHaveLength(1);
```

服务测试覆盖 interviewee/interviewer 槽位、missing active、rebind 和 delete。

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/__test__/audioBindings.test.ts src/renderer/application/domain/replay/audio/__test__/ReplayAudioBindingService.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts
```

预期：FAIL，unbound 会重复追加且服务尚不存在。

- [ ] **步骤 3：实现去重和服务委托**

`mergeUnboundAudioSegment` 过滤相同 `segmentId` 后追加最新 segment。把 facade 中 bind/rebind/delete 的主体移动到 service，facade 只转发。

- [ ] **步骤 4：串行运行绿灯测试**

运行步骤 2 命令，预期全部 PASS。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application/domain/replay/audio src/renderer/application/domain/replay/audioBindings.ts src/renderer/application/domain/replay/__test__/audioBindings.test.ts src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts
git commit -m "refactor(audio): 拆分复盘音频绑定服务"
```

### 任务 10：拆分整轮评分服务并完成门面收敛

**文件：**
- 创建：`src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewService.ts`
- 创建：`src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewService.test.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/InterviewerSessionReviewUseCase.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 修改：`src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts`

- [ ] **步骤 1：编写有效 ready 聚合和 stale 历史测试**

```ts
it('aggregates only ready assessments with matching hashes', async () => {
  await service.generate({ sessionId: 'session-1' });
  expect(reviewSession).toHaveBeenCalledWith(
    expect.objectContaining({
      assessedCards: [expect.objectContaining({ cardId: 'card-ready' })],
      unassessedCardIds: ['card-stale', 'card-mismatch'],
    })
  );
});
```

另测重新生成单题时 `markStale` 保留旧整轮 result。

- [ ] **步骤 2：串行运行红灯测试**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewService.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewUseCase.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
```

预期：FAIL，当前 use case 只判断 `status === ready`，整轮协调仍在 facade。

- [ ] **步骤 3：实现 session service 并移动协调逻辑**

移动以下职责：coverage、generating/error 恢复、有效 hash 过滤、取消后的旧值恢复。facade 的同名 public 方法只调用 service。

- [ ] **步骤 4：串行运行绿灯测试并检查文件大小**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewService.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerSessionReviewUseCase.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
wc -l src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts
```

预期：测试通过；门面明显缩小。若仍超过 500 行，在最终报告的 “File Size and Split Recommendation” 中列出剩余职责和下一拆分边界，但本轮不扩展无关范围。

- [ ] **步骤 5：提交**

```bash
git add src/renderer/application/domain/replay/interviewerReview src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
git commit -m "refactor(review): 拆分整轮评分协调服务"
```

### 任务 11：修正文档口径并串行统一回归

**文件：**
- 修改：`docs/superpowers/specs/2026-07-02-dual-audio-dual-mode-design.md`
- 修改：`docs/superpowers/plans/2026-07-02-dual-audio-dual-mode-phase2.md`
- 验证：本计划所有生产与测试文件。

- [ ] **步骤 1：修正文档中的 nextQuestionDraft 位置**

统一为：

```text
card.metadata.interviewerAssessment
card.metadata.nextQuestionDraft
session.metadata.interviewerReview
```

明确 STT 期间锁模式、Pending 不自动清空、active card 为提交目标。

- [ ] **步骤 2：串行运行双模式领域和 action 回归**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/interviewMode/__test__ src/renderer/application/domain/replay/capture/__test__ src/renderer/application/domain/replay/audio/__test__ src/renderer/application/domain/replay/interviewerReview/__test__ src/renderer/features/replay/actions/__test__/actionExecutors.captureDraft.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.captureDraft.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.captureDraft.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
```

预期：所有测试通过，无并行 worker。

- [ ] **步骤 3：串行运行 UI、DisplayModel 和 Storybook 回归**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/domain/display/adapters/__test__/mapInterviewerReviewToDisplayModel.test.ts src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx src/renderer/features/interview/ui/__test__/InterviewReplayDetail.reviewSections.test.tsx src/renderer/features/replay/ui/InterviewReplay/__test__/InterviewReplayList.test.tsx src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.stories.test.tsx
```

预期：所有测试通过。

- [ ] **步骤 4：串行运行面试者和整轮复盘回归**

```bash
pnpm vitest run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/review/__test__ src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts src/renderer/features/interview/ui/replayReview/__test__/ReplayReviewPanel.test.tsx
```

预期：面试者 QA/复盘行为无回归。

- [ ] **步骤 5：运行静态验证**

```bash
pnpm typecheck
pnpm exec biome check src/renderer/application/domain/interviewMode src/renderer/application/domain/replay src/renderer/features/replay src/renderer/features/interview/ui
git diff --check
```

三条命令必须依次运行，退出码均为 0。

- [ ] **步骤 6：提交文档和验证修正**

```bash
git add docs/superpowers/specs/2026-07-02-dual-audio-dual-mode-design.md docs/superpowers/plans/2026-07-02-dual-audio-dual-mode-phase2.md
git commit -m "docs(dual-mode): 对齐双模式实际数据边界"
```

若验证阶段产生必要的小范围修正，将修正文件加入同一提交正文，最多列三条中文说明。

---

## 最终验收清单

- [ ] STT starting/listening/stopping 时无法切换模式。
- [ ] STT idle 后可以切换模式。
- [ ] 模式和卡片切换都不主动清空 Pending。
- [ ] 面试官提交使用提交瞬间 active card。
- [ ] 无 active card 时 Pending 保留且不调用 AI。
- [ ] `CaptureDraft.targetCardId` 已彻底删除。
- [ ] 问题、参考答案、候选人回答或上下文变化都能阻止迟到评分写回。
- [ ] 单题和整轮 stale 均保留旧结果并反映在对应卡片/UI。
- [ ] 下一题在并发、部分失败和重新进入后不会重复建卡。
- [ ] unbound 音频按 `segmentId` 去重。
- [ ] `InterviewReplayService` 仅保留兼容门面和未纳入本轮的职责。
- [ ] 阶段 3 绑定音频转写未混入本轮。
- [ ] 所有测试均串行执行。
- [ ] 所有新增关键数据结构和参数均有中文注释。
