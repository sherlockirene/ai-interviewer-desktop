# 复盘与评分生成错误反馈实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 为复盘与评分生成统一安全错误码、中文提示、重试语义和面板错误码展示。

**架构：** 在 replay domain 新增纯映射器，将共享 `AppError`、超时标记、领域错误与未知异常归一为既有 `ReviewSafeError` 形状。CardReviewUseCase、CandidateAssessmentUseCase 和 InterviewReplayService 删除各自的错误字符串判断，统一使用该映射器；两个既有面板只渲染已持久化的安全错误和错误码。

**技术栈：** TypeScript、React、Vitest、Storybook、Biome、既有 `AppError` 与 replay metadata。

---

## 文件结构

- 创建：`src/renderer/application/domain/replay/review/reviewGenerationError.ts` — 复盘/评分生成错误的纯映射器与任务类型。
- 创建：`src/renderer/application/domain/replay/review/__test__/reviewGenerationError.test.ts` — 映射表、原始 message 隔离和未知异常兜底测试。
- 修改：`src/renderer/application/domain/replay/review/CardReviewUseCase.ts` — 使用共享映射写入单卡复盘错误。
- 修改：`src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts` — 使用共享映射写入单题评分和下一题草稿错误。
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts` — 使用共享映射写入本轮复盘和整轮评分错误。
- 修改：`src/renderer/features/interview/ui/replayReview/ReplayReviewPanel.tsx` — 在单卡/本轮复盘错误下显示稳定错误码。
- 修改：`src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx` — 在单题评分、下一题和整轮评分错误下显示稳定错误码。
- 修改：`src/renderer/features/interview/ui/replayReview/replayReviewText.ts` — 增加错误码标签的本地化文本。
- 修改：`src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx` 的 fallback 文本 — 增加错误码标签的本地化文本。
- 修改：`src/renderer/application/domain/replay/review/__test__/CardReviewUseCase.test.ts` — 断言单卡复盘不保存原始 message。
- 修改：`src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts` — 断言缺少回答不可重试与安全文案。
- 修改：`src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts` — 断言本轮复盘超时/结果无效映射。
- 修改：`src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts` — 断言整轮评分安全错误映射。
- 修改：`src/renderer/features/interview/ui/replayReview/__test__/ReplayReviewPanel.test.tsx` — 断言复盘错误码展示。
- 修改：`src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx` — 断言评分错误码展示。
- 修改：`src/renderer/features/interview/ui/replayReview/__storybooks__/ReplayReviewPanel.stories.tsx` — 使用模型结果无效错误状态。
- 修改：`src/renderer/features/interview/ui/interviewerReview/__storybooks__/InterviewerReviewPanel.stories.tsx` — 增加模型结果无效和缺少实际回答状态。

### 任务 1：建立统一安全错误映射器

**文件：**
- 创建：`src/renderer/application/domain/replay/review/reviewGenerationError.ts`
- 测试：`src/renderer/application/domain/replay/review/__test__/reviewGenerationError.test.ts`

- [ ] **步骤 1：编写失败的映射表测试**

```ts
it('maps app errors, domain output errors, and unknown failures to safe review errors', () => {
  expect(
    mapReviewGenerationError(
      { code: 'timeout', message: 'provider stack trace' },
      'interviewer-session-review'
    )
  ).toEqual({
    code: 'timeout',
    message: '生成超时，请稍后重试；内容较长时可减少卡片后再生成。',
    retryable: true,
  });
  expect(
    mapReviewGenerationError(
      new Error('invalid_interviewer_session_review'),
      'interviewer-session-review'
    )
  ).toEqual({
    code: 'invalid_interviewer_session_review',
    message: '模型未生成有效的整轮评分，请重试或更换模型。',
    retryable: true,
  });
  expect(
    mapReviewGenerationError(new Error('provider secret detail'), 'replay-card-review')
  ).toEqual({
    code: 'provider_error',
    message: 'AI 服务调用失败，请检查模型服务后重试。',
    retryable: true,
  });
});
```

- [ ] **步骤 2：运行测试验证失败**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/review/__test__/reviewGenerationError.test.ts
```

预期：FAIL，报错 `Cannot find module '../reviewGenerationError'`。

- [ ] **步骤 3：实现最少映射器**

```ts
export type ReviewGenerationTask =
  | 'replay-card-review'
  | 'replay-session-review'
  | 'interviewer-assessment'
  | 'next-question-draft'
  | 'interviewer-session-review';

export const mapReviewGenerationError = (
  error: unknown,
  task: ReviewGenerationTask
): ReviewSafeError => {
  // 先识别 isAiTimeoutError 与 isAppError；再识别领域错误；最后返回 provider_error。
};
```

实现固定映射表：`candidate_answer_required`、五个 `invalid_*`、`generation_interrupted`、所有 `AppErrorCode` 和 `provider_error`。所有输出 message 使用映射表常量，禁止拼接或透传 `error.message`。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/review/__test__/reviewGenerationError.test.ts
```

预期：PASS，映射表测试全部通过。

- [ ] **步骤 5：提交映射器**

```bash
git add src/renderer/application/domain/replay/review/reviewGenerationError.ts src/renderer/application/domain/replay/review/__test__/reviewGenerationError.test.ts
git commit -m "feat(replay): 统一生成错误映射"
```

### 任务 2：将三个生成入口接入映射器

**文件：**
- 修改：`src/renderer/application/domain/replay/review/CardReviewUseCase.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts`
- 修改：`src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`
- 测试：`src/renderer/application/domain/replay/review/__test__/CardReviewUseCase.test.ts`
- 测试：`src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts`
- 测试：`src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts`
- 测试：`src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts`

- [ ] **步骤 1：编写失败的入口回归测试**

```ts
it('stores a safe invalid replay card error instead of the provider message', async () => {
  const useCase = new CardReviewUseCase({
    executeReviewTask: vi.fn().mockRejectedValue(new Error('invalid_replay_card_review')),
    updateCard,
    now: () => 1,
  });

  await useCase.generate({ sessionId: 'session-1', card });

  expect(updateCard).toHaveBeenCalledWith(
    'session-1',
    'card-1',
    expect.objectContaining({
      metadata: expect.objectContaining({
        review: expect.objectContaining({
          error: {
            code: 'invalid_replay_card_review',
            message: '模型未生成有效的单卡复盘，请重试或更换模型。',
            retryable: true,
          },
        }),
      }),
    })
  );
});
```

补充断言：`candidate_answer_required` 的 `retryable` 为 `false`；整轮评分的未知异常保存 `provider_error` 且不包含原始异常字符串；本轮复盘的 `{ code: 'timeout' }` 保存 `timeout`。

- [ ] **步骤 2：运行入口测试验证失败**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/review/__test__/CardReviewUseCase.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
```

预期：FAIL，现有入口保存原始 message 或将错误折叠为 `provider_error`。

- [ ] **步骤 3：替换局部错误判断**

```ts
const safeError = mapReviewGenerationError(error, 'replay-card-review');
```

在 `CardReviewUseCase` 保留 `isCancelledError` 的提前抛出；删除 `toSafeReviewError`。在 `CandidateAssessmentUseCase` 对评分和下一题草稿分别使用 `interviewer-assessment` 与 `next-question-draft`；删除 `toSafeError`。在 `InterviewReplayService` 对本轮复盘和整轮评分调用映射器；删除 `toSessionReviewErrorCode`、`toSessionReviewErrorMessage`、`toInterviewerReviewErrorCode` 和 `toInterviewerReviewErrorMessage`。

- [ ] **步骤 4：运行入口测试验证通过**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/application/domain/replay/review/__test__/CardReviewUseCase.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
```

预期：PASS，取消行为、既有 ready 状态和新安全错误断言全部通过。

- [ ] **步骤 5：提交入口接入**

```bash
git add src/renderer/application/domain/replay/review/CardReviewUseCase.ts src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts src/renderer/application/domain/replay/review/__test__/CardReviewUseCase.test.ts src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.review.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.interviewerReview.test.ts
git commit -m "fix(replay): 统一复盘评分错误语义"
```

### 任务 3：在既有面板展示稳定错误码

**文件：**
- 修改：`src/renderer/features/interview/ui/replayReview/replayReviewText.ts`
- 修改：`src/renderer/features/interview/ui/replayReview/ReplayReviewPanel.tsx`
- 修改：`src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx`
- 测试：`src/renderer/features/interview/ui/replayReview/__test__/ReplayReviewPanel.test.tsx`
- 测试：`src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx`

- [ ] **步骤 1：编写失败的错误码展示测试**

```tsx
renderPanel({
  sessionReview: {
    status: 'error',
    error: {
      code: 'invalid_interviewer_session_review',
      message: '模型未生成有效的整轮评分，请重试或更换模型。',
      retryable: true,
    },
  },
});

expect(container.textContent).toContain('错误码：invalid_interviewer_session_review');
```

对 `ReplayReviewPanel` 断言 `错误码：invalid_replay_session_review`；对 `InterviewerReviewPanel` 断言单题评分、下一题草稿和整轮评分三个错误区都显示各自 code。

- [ ] **步骤 2：运行 UI 测试验证失败**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/replayReview/__test__/ReplayReviewPanel.test.tsx src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx
```

预期：FAIL，错误消息存在但没有 `错误码：` 文本。

- [ ] **步骤 3：实现最少错误展示**

```tsx
<p className="mt-1 text-[11px] text-zinc-500">
  {`${REPLAY_REVIEW_TEXT.panel.errorCode}：${review.error?.code ?? 'provider_error'}`}
</p>
```

在两个面板的全部错误分支中使用相同层级：第一行显示安全 message，第二行显示稳定 code。为复盘与面试官面板各自的 i18n fallback 增加 `errorCode: '错误码'`。不新增按钮、弹窗或禁用行为。

- [ ] **步骤 4：运行 UI 测试验证通过**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/replayReview/__test__/ReplayReviewPanel.test.tsx src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx
```

预期：PASS，现有 ready/generating/error 分支与错误码展示测试全部通过。

- [ ] **步骤 5：提交 UI 错误展示**

```bash
git add src/renderer/features/interview/ui/replayReview/replayReviewText.ts src/renderer/features/interview/ui/replayReview/ReplayReviewPanel.tsx src/renderer/features/interview/ui/interviewerReview/InterviewerReviewPanel.tsx src/renderer/features/interview/ui/replayReview/__test__/ReplayReviewPanel.test.tsx src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx
git commit -m "feat(replay): 展示生成错误码"
```

### 任务 4：补齐 Storybook 错误状态与最终验证

**文件：**
- 修改：`src/renderer/features/interview/ui/replayReview/__storybooks__/ReplayReviewPanel.stories.tsx`
- 修改：`src/renderer/features/interview/ui/interviewerReview/__storybooks__/InterviewerReviewPanel.stories.tsx`

- [ ] **步骤 1：更新 Storybook 状态**

```tsx
export const CandidateAnswerRequired: Story = {
  args: {
    assessment: {
      status: 'error',
      updatedAt: 2,
      error: {
        code: 'candidate_answer_required',
        message: '请先保存候选人的实际回答。保存回答后即可生成评分。',
        retryable: false,
      },
    },
  },
};
```

将复盘面板 `ErrorState` 改为 `invalid_replay_session_review`；将面试官 `ErrorState` 改为 `invalid_interviewer_session_review`，并新增上述 `CandidateAnswerRequired`。

- [ ] **步骤 2：运行既有面板测试验证错误状态数据**

运行：

```bash
pnpm vitest --run --maxWorkers=1 --no-file-parallelism src/renderer/features/interview/ui/replayReview/__test__/ReplayReviewPanel.test.tsx src/renderer/features/interview/ui/interviewerReview/__test__/InterviewerReviewPanel.test.tsx
```

预期：PASS，错误面板继续覆盖与 Storybook 相同的错误数据状态。

- [ ] **步骤 3：运行最终串行验证**

运行：

```bash
pnpm typecheck
pnpm test
```

预期：两个命令均以退出码 0 完成；`pnpm test` 保持 `--maxWorkers=1 --no-file-parallelism`。

- [ ] **步骤 4：提交 Storybook 与验证变更**

```bash
git add src/renderer/features/interview/ui/replayReview/__storybooks__/ReplayReviewPanel.stories.tsx src/renderer/features/interview/ui/interviewerReview/__storybooks__/InterviewerReviewPanel.stories.tsx
git commit -m "docs(replay): 补充生成错误状态示例"
```

## 计划自检

- 规格中的安全映射、错误类别、UI 错误码、无复杂交互、Storybook 与串行验证均对应具体任务。
- 所有任务都先写失败测试、观察红灯、最小实现、观察绿灯并分阶段提交。
- 映射器公开类型和函数名在所有任务中一致；不引用未定义的错误数据结构。
- 计划不包含待定项、占位符或范围外协议改造。
