# AI 请求双路径调查文档

> **日期**: 2026-04-21
> **状态**: 调查完成，待清理方案评审

## 1. 背景

UI 层面只有一个"发送"按钮，但代码中存在 **两条完全不同的 `AI_REQUEST_ANSWER` 处理路径**：

- **路径 A（Coordinator 路径）**：包含 STT commit + 计费逻辑，能正确处理 `sentence_window_commit` 模式下的 STT 窗口提交和计费计数器更新
- **路径 B（Replay 路径）**：**没有** STT commit 逻辑，**没有** 计费逻辑，直接调用 `generateAnswerUseCase.execute()`

这导致了一个生产 Bug：当用户通过 MainScreen 的 pending question "Get Answer" 按钮发送请求时，STT 计费数据完全丢失，因为该入口走了路径 B。

## 2. 两条路径详解

### 路径 A：Coordinator（含 STT commit + 计费）

```
dispatchUserAction('AI_REQUEST_ANSWER')
  → interviewActionHandlers.ts: dispatchUserAction (第 81-87 行)
  → context.handleAiRequest(question, cardId, aiInput)
  → InterviewCoordinator.handleAiRequest (第 217-300 行)
    → [STT commit 逻辑]
    → [计费: incrementAttemptOrPending]
    → [计费: incrementSuccessOrPending]
    → aiCoordinator.handleAiRequest
      → generateAnswerUseCase.execute({ source: 'interview' })
```

**关键：`InterviewCoordinator.handleAiRequest` 中的 STT 逻辑**

```typescript
// interviewCoordinator.ts 第 231-266 行
if (
  this.strategyManager.getSttSessionMode() === 'sentence_window_commit' &&
  this.sttController.getState().status === 'listening'
) {
  // 计费：increment attempt
  const sessionId = getCurrentSessionId();
  incrementAttemptOrPending(sessionId);

  const committedText = await this.sttCoordinator.commitWindowNow();

  if (committedText?.trim()) {
    // 计费：increment success
    incrementSuccessOrPending(sessionId, committedBufferedSec);

    resolvedQuestion = mergeQuestionForAiRequest({
      currentQuestion: question,
      committedText,
      source: this.pendingQuestionManager.getPendingQuestion()?.source,
    });
  }
}
```

**路径 A 的核心特征**：
1. 检查 `sentence_window_commit` 模式 + `listening` 状态
2. 调用 `commitWindowNow()` 提交 STT 窗口
3. 调用 `incrementAttemptOrPending(sessionId)` 记录尝试次数
4. 调用 `incrementSuccessOrPending(sessionId, durationSec)` 记录成功次数
5. 将已提交的 STT 文本合并到用户问题中

### 路径 B：Replay（无 STT commit、无计费）

```
onOverlayAction('AI_REQUEST_ANSWER')
  → handleReplayOverlayAction (replayOverlayActions.ts: 第 56-293 行)
  → generateAnswerUseCase.execute({ source: 'replay' })
  → 直接调用 AI，没有任何 STT/计费逻辑
```

**关键：`handleReplayOverlayAction` 中完全没有 STT 处理**

```typescript
// replayOverlayActions.ts 第 156-251 行
case 'AI_REQUEST_ANSWER': {
  // 确保 session ID
  const resolvedSessionId = await ensureReplaySessionId({ ... });

  // ... card 创建 / orchestrator 解析 ...

  await generateAnswerUseCase.execute({
    mode: 'qa',
    source: 'replay',   // <-- source 固定为 'replay'
    question,
    cardId,
    aiInput: effectiveAiInput,
    providerId: activeProviderId,
    orchestrator: targetOrchestrator,
  });
  return;
}
```

**路径 B 完全缺失**：
- 没有 `commitWindowNow()` 调用
- 没有 `incrementAttemptOrPending` / `incrementSuccessOrPending` 调用
- 没有 STT 文本合并逻辑
- 没有任何与 `InterviewCoordinator` 的交互

## 3. 生产环境 5 个调度点

| # | 入口点 | 走的路径 | STT Commit? | 计费逻辑? | 代码位置 |
|---|--------|----------|-------------|-----------|----------|
| 1 | InterviewOverlay "Generate Answer" 按钮 | B | 无 | 无 | `QuestionArea.tsx` → `handleGenerateAnswer` → `onUserAction('AI_REQUEST_ANSWER')` |
| 2 | InterviewOverlay "Commit and send" (PendingQuestionPanel) | B | 无 | 无 | `useInterviewOverlayHandlers.ts:handlePendingGetAnswer` → `onUserAction('AI_REQUEST_ANSWER')` |
| 3 | MainScreen pending question "Get Answer" | B | 无 | 无 | `MainScreen.view.tsx` 第 65 行 → `state.replayState.onOverlayAction({ type: 'AI_REQUEST_ANSWER' })` |
| 4 | InterviewReplayOverlaySection "Regenerate" (focus mode) | B | 无 | 无 | `InterviewReplayOverlaySection.tsx` 第 202-209 行 → `onOverlayAction({ type: 'AI_REQUEST_ANSWER' })` |
| 5 | mainNotificationHandlers "retry" | A | **有** | **有** | `mainNotificationHandlers.ts` 第 162-173 行 → `handleUserAction({ type: 'AI_REQUEST_ANSWER' })` |

### 调度点详解

#### 入口 1：InterviewOverlay "Generate Answer"

```typescript
// useInterviewOverlayHandlers.ts 第 16-25 行
const handleGenerateAnswer = (question: string) => {
  input.onUserAction({
    type: 'AI_REQUEST_ANSWER',
    question,
    cardId: input.activeCardId || undefined,
  });
};
```

`onUserAction` 在 InterviewOverlay 中连接到 `replayState.onOverlayAction`（路径 B）。

#### 入口 2：InterviewOverlay "Commit and send"

```typescript
// useInterviewOverlayHandlers.ts 第 33-56 行
const handlePendingGetAnswer = async (question: string, aiInput?: AiQuestionInput) => {
  // 发送 AI_REQUEST_ANSWER
  await input.onUserAction({
    type: 'AI_REQUEST_ANSWER',
    question: trimmed,
    aiInput,
  });
  // 接受 pending question
  input.onUserAction({
    type: 'ACCEPT_PENDING_QUESTION',
    mode: 'create',
  });
};
```

同样走路径 B。代码注释（第 39-44 行）声称 `handleAiRequest` 内部会处理 STT commit 和计费，**但实际上这段注释是错误的**——因为这里根本不经过 `handleAiRequest`。

#### 入口 3：MainScreen pending question "Get Answer"

```typescript
// MainScreen.view.tsx 第 61-71 行
onGetAnswer={(text, aiInput) => {
  const trimmed = text.trim();
  const question = aiInput?.question.trim() || trimmed;
  if (!question && !aiInput) return;
  state.replayState.onOverlayAction({
    type: 'AI_REQUEST_ANSWER',
    question,
    forceCreateCard: true,
    ...(aiInput ? { aiInput } : {}),
  });
  state.handleUserAction({ type: 'DISMISS_PENDING_QUESTION' });
}}
```

这是导致 STT 计费丢失 Bug 的直接入口。它调用 `replayState.onOverlayAction`（路径 B），而不是 `handleUserAction`（路径 A）。

#### 入口 4：InterviewReplayOverlaySection "Regenerate" (focus mode)

```typescript
// InterviewReplayOverlaySection.tsx 第 202-209 行
onClick={() => {
  if (activeCardId && questionText) {
    onOverlayAction({
      type: 'AI_REQUEST_ANSWER',
      question: questionText,
      cardId: activeCardId,
    });
  }
}}
```

Focus 模式下的"重新生成"按钮，同样走路径 B。

#### 入口 5：mainNotificationHandlers "retry"（唯一走路径 A 的入口）

```typescript
// mainNotificationHandlers.ts 第 157-174 行
} else if (input.actionId === 'retry') {
  if (shouldRetrySttStartFromRetryAction(message)) {
    void retrySttStartAfterAuthorizationCheck(input.messageId);
    return;
  }
  const retryContext = resolveRetryRequestContext({
    viewState: deps.viewState,
    replayOverlayViewState: deps.replayOverlayViewState,
  });
  if (retryContext) {
    deps.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: retryContext.question,
      cardId: retryContext.cardId,
    });
    deps.notificationState.dismiss(input.messageId);
    return;
  }
  // ...
}
```

这是 **唯一** 一个通过 `handleUserAction`（即 `dispatchUserAction`）走路径 A 的入口。`retryContext` 由 `resolveRetryRequestContext` 从当前 viewState 的 AI 状态或卡片中提取问题和 cardId。

## 4. 关键文件清单

### 路径 A（Coordinator）

| 文件 | 角色 |
|------|------|
| `ai-interviewer/src/renderer/application/state/interviewActionHandlers.ts` | `dispatchUserAction` 路由函数，将 `AI_REQUEST_ANSWER` 映射到 `context.handleAiRequest` |
| `ai-interviewer/src/renderer/application/domain/coordinator/core/interviewCoordinator.ts` | `InterviewCoordinator.handleAiRequest` 方法，包含 STT commit + 计费逻辑（第 217-300 行） |
| `ai-interviewer/src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts` | `InterviewAiCoordinator.handleAiRequest` 方法，调用 `generateAnswerUseCase`（第 162-178 行） |
| `ai-interviewer/src/renderer/application/domain/billing/sttBillingStorage.ts` | STT 计费存储模块，包含 `incrementAttemptOrPending`、`incrementSuccessOrPending`、`flushPendingBilling` |
| `ai-interviewer/src/renderer/features/interview/utils/retryAction.ts` | `resolveRetryRequestContext` 函数，为 notification retry 提取请求上下文 |
| `ai-interviewer/src/renderer/features/interview/container/page/mainNotificationHandlers.ts` | `createMainNotificationActionHandler`，唯一调用路径 A 的入口（第 157-174 行） |

### 路径 B（Replay）

| 文件 | 角色 |
|------|------|
| `ai-interviewer/src/renderer/features/replay/actions/replayOverlayActions.ts` | `handleReplayOverlayAction` 函数，路径 B 的核心处理逻辑（第 156-251 行） |
| `ai-interviewer/src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayHandlers.ts` | 入口 1 和 2 的处理函数，通过 `onUserAction` 分派 `AI_REQUEST_ANSWER` |
| `ai-interviewer/src/renderer/features/interview/MainScreen.view.tsx` | 入口 3 的位置，`onGetAnswer` 回调直接调用 `replayState.onOverlayAction`（第 61-71 行） |
| `ai-interviewer/src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx` | 入口 4 的位置，focus mode 下 "Regenerate" 按钮调用 `onOverlayAction`（第 202-209 行） |
| `ai-interviewer/src/renderer/features/interview/ui/QuestionArea/QuestionArea.tsx` | 入口 1 的 UI 组件，"Generate Answer" 按钮调用 `onGenerateAnswer`（第 78-83 行） |
| `ai-interviewer/src/renderer/features/interview/ui/InterviewOverlay.tsx` | 包含 PendingQuestionPanel，将 `onGetAnswer` 传递给 `handlePendingGetAnswer`（第 261-291 行） |

### 共享层

| 文件 | 角色 |
|------|------|
| `ai-interviewer/src/renderer/application/ai/GenerateAnswerUseCase.ts` | 两路径最终都会调用的 AI 请求用例 |
| `ai-interviewer/src/renderer/application/types/InterviewApplicationTypes.ts` | `InterviewUserAction` 类型定义 |

## 5. 已识别的问题

### 问题 1：4/5 入口绕过了 STT commit + 计费逻辑

5 个生产调度点中，只有 notification retry 走路径 A，其余 4 个全部走路径 B。这意味着在绝大多数使用场景下，STT 计费数据（attempt 和 success 计数）都不会被记录。

### 问题 2：UI 层面不存在 "replay" 与 "live" 的区分

路径 B 在调用 `generateAnswerUseCase` 时固定传递 `source: 'replay'`，路径 A 传递 `source: 'interview'`。但对用户而言，界面上只有一个"发送"按钮——"replay" 和 "live" 的区别是代码内部的架构概念，不是用户能感知的操作。

### 问题 3：`handleAiRequest` 中的大量逻辑只有 notification retry 能触发

`InterviewCoordinator.handleAiRequest`（`interviewCoordinator.ts` 第 217-300 行）包含：
- STT 窗口提交逻辑
- 计费计数器更新
- STT 文本合并
- Session 创建委托（`ensureSession`）

这段代码量可观，但 **只有 notification retry 这一个入口能触发它**。如果 notification retry 场景在实际产品中很少出现，这段代码就是"僵尸逻辑"——存在但几乎不被执行。

### 问题 4：计费 `incrementAttemptOrPending` 只在路径 A 中被调用

搜索整个代码库，`incrementAttemptOrPending` 和 `incrementSuccessOrPending` 仅在 `interviewCoordinator.ts` 中被调用（第 240、250 行）。路径 B 完全不涉及计费模块。

### 问题 5：`useInterviewOverlayHandlers.ts` 的注释具有误导性

```typescript
// useInterviewOverlayHandlers.ts 第 39-44 行
// 先发送 AI_REQUEST_ANSWER
// handleAiRequest 内部会：
//   1. 检查 sentence_window_commit 模式 + listening 状态
//   2. 调用 commitWindowNow() → 触发 STT 转录+计费(reserve→settle)
//   3. 将 committedText 合并到问题中
// 此时 pendingQuestion 还未被清除，merge 逻辑可用
```

这段注释描述的行为只在 `AI_REQUEST_ANSWER` 通过 `dispatchUserAction` → `InterviewCoordinator.handleAiRequest` 时发生。但 `handlePendingGetAnswer` 通过 `onUserAction` 分派，实际走的是路径 B（`handleReplayOverlayAction`），**完全不会执行 `handleAiRequest` 中的逻辑**。注释与实际行为不符。

## 6. 清理建议

### 方案 1：统一到单一路径（推荐）

所有 5 个入口都应通过同一个 handler。具体做法：

1. 将 STT commit + 计费逻辑从 `InterviewCoordinator.handleAiRequest` 中抽取到一个共享层
2. 在 `handleReplayOverlayAction` 的 `AI_REQUEST_ANSWER` case 中，也调用该共享逻辑
3. 确保 `source` 参数能正确区分来源（如果需要区分的话）

伪代码示例：

```typescript
// 新的共享函数
async function prepareAiRequestAndCommitStt({ question, cardId, aiInput }) {
  // STT commit + billing logic
  // 返回 resolvedQuestion, resolvedCardId, resolvedAiInput
}

// 在 handleReplayOverlayAction 中调用
const prepared = await prepareAiRequestAndCommitStt({ ... });
await generateAnswerUseCase.execute({ ...question: prepared.resolvedQuestion, ... });
```

### 方案 2：评估 notification retry 路径是否仍需存在

1. 检查 `mainNotificationHandlers.ts` 中 `retry` action 的实际使用场景
2. 确认用户是否真的会通过 notification 的 "Retry" 按钮触发 AI 请求
3. 如果该场景已废弃或极少使用，直接移除路径 A，消除双路径问题
4. 保留路径 A 中的 STT commit + 计费逻辑，迁移到路径 B 中

### 方案 3：如果 notification retry 是遗留代码，彻底移除

如果确认 `resolveRetryRequestContext` 和 notification retry 的 `AI_REQUEST_ANSWER` 调度不再需要：

1. 从 `mainNotificationHandlers.ts` 中移除 retry 分支中的 AI 请求逻辑
2. 确保 `InterviewCoordinator.handleAiRequest` 中的 STT commit + 计费逻辑被迁移到共享层
3. 删除或重构 `resolveRetryRequestContext`（如果无其他调用方）
4. 更新 `useInterviewOverlayHandlers.ts` 中的误导性注释

### 方案 4：最小修改——修复计费丢失

如果暂时不想做大的架构重构：

1. 在 `handleReplayOverlayAction` 的 `AI_REQUEST_ANSWER` case 开头，加入 STT commit + 计费逻辑
2. 或者，让 `replayState.onOverlayAction` 内部将 `AI_REQUEST_ANSWER` 转发给 `dispatchUserAction`

但这种方案治标不治本，建议作为临时修复。

## 7. 风险

- **计费数据丢失**：当前 4/5 入口不走计费逻辑，用户的 STT 使用量被低估
- **STT 文本不合并**：路径 B 下，STT 窗口内容不会被提交和合并到问题中，可能导致答案不完整
- **代码维护成本**：两条路径并存，任何新增的 STT/计费逻辑都需要在两个地方同步修改，容易产生新的 bug
