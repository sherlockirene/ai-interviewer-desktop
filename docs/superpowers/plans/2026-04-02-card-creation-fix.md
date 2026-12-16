# 卡片创建逻辑修复实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复AI请求时卡片创建逻辑，确保新问题总是创建新卡片，同时保留重新生成功能的正常工作，并在PendingQuestionPanel添加防抖机制。

**Architecture:** 调整卡片ID解析优先级，使显式传入的cardId优先于question匹配；移除PendingQuestionPanel中的shouldReuse逻辑，确保每次发送都创建新卡片；添加500ms防抖防止误触。

**Tech Stack:** TypeScript, React, Vitest

---

## 文件结构

| 文件 | 职责 | 修改类型 |
|------|------|----------|
| `src/renderer/features/replay/stream/aiStreamFlow.ts` | AI请求流处理，卡片ID解析逻辑 | 修改 |
| `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayHandlers.ts` | 面试覆盖层事件处理器 | 修改 |
| `src/renderer/features/interview/ui/PendingQuestionPanel.tsx` | 待处理问题面板，防抖逻辑 | 修改 |
| `src/renderer/features/replay/stream/__test__/aiStreamFlow.test.ts` | aiStreamFlow测试 | 更新 |

---

## Task 1: 修复 aiStreamFlow.ts 卡片ID解析优先级

**Files:**
- Modify: `src/renderer/features/replay/stream/aiStreamFlow.ts:81-90`
- Test: `src/renderer/features/replay/stream/__test__/aiStreamFlow.test.ts`

**背景:** 当前代码中 `matchedCard` 优先级过高，当用户修改问题后重新生成时，如果新问题匹配到其他已有卡片，会使用错误卡片。

- [ ] **Step 1: 添加回归测试 - 验证actionCardId优先级**

在 `aiStreamFlow.test.ts` 中添加测试：

```typescript
it('should use actionCardId even when question matches another card', async () => {
  const setActiveCardId = vi.fn();
  const replayService = {
    generateAnswer: vi.fn().mockResolvedValue({
      summary: 'New answer',
      keyPoints: [],
      explanation: '',
    }),
    updateCard: vi.fn().mockResolvedValue(undefined),
  };

  // 卡片A: "什么是JS"
  // 卡片B: "什么是TS"
  // 用户编辑卡片A的问题为"什么是TS"（与卡片B相同），但actionCardId指向卡片A
  await handleReplayAiRequestAnswer({
    replayService: replayService as never,
    resolvedSessionId: 'session-1',
    question: '什么是TS', // 与卡片B匹配
    actionCardId: 'card-a', // 但应该使用卡片A
    forceCreateCard: false,
    activeCardId: 'card-a',
    viewState: {
      ...createReplayViewState(),
      cards: [
        { cardId: 'card-a', questionText: '什么是TS', isActive: true },
        { cardId: 'card-b', questionText: '什么是TS', isActive: false },
      ],
    },
    setActiveCardId,
    setAiStateForCard: () => undefined,
    setErrorStatus: () => undefined,
    setErrorStatusForCard: () => undefined,
    clearPendingQuestion: () => undefined,
  });

  // 验证generateAnswer被调用时使用的是card-a
  expect(replayService.generateAnswer).toHaveBeenCalledWith(
    expect.objectContaining({
      cardId: 'card-a',
    })
  );
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd /Users/developer/Code/interviewer_workspace/ai-interviewer
npm test -- src/renderer/features/replay/stream/__test__/aiStreamFlow.test.ts -t "actionCardId"
```

Expected: FAIL - 当前实现使用matchedCard而不是actionCardId

- [ ] **Step 3: 修改 aiStreamFlow.ts 卡片ID解析逻辑**

修改第81-90行：

```typescript
// 旧代码:
// const cards = viewState.cards?.all ?? [];
// const matchedCard = findCardByQuestion(cards, question);
// const shouldForceCreate = forceCreateCard === true;
// const cardId =
//   matchedCard?.cardId ??
//   (shouldForceCreate
//     ? null
//     : (actionCardId ?? activeCardId ?? cards[0]?.cardId ?? null));

// 新代码:
const cards = viewState.cards?.all ?? [];
const matchedCard = findCardByQuestion(cards, question);
const shouldForceCreate = forceCreateCard === true;

let cardId: string | null;

if (actionCardId) {
  // 用户明确指定了cardId（重新生成），优先使用
  cardId = actionCardId;
} else if (shouldForceCreate) {
  // 强制创建新卡片
  cardId = null;
} else {
  // 没有明确指定，才使用question匹配或回退逻辑
  cardId = matchedCard?.cardId ?? activeCardId ?? cards[0]?.cardId ?? null;
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
npm test -- src/renderer/features/replay/stream/__test__/aiStreamFlow.test.ts
```

Expected: PASS - 所有测试通过

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/replay/stream/aiStreamFlow.ts

git add src/renderer/features/replay/stream/__test__/aiStreamFlow.test.ts
git commit -m "fix(aiStreamFlow): prioritize actionCardId over question matching

- Ensure regenerate uses correct card even when question matches another card
- Add regression test for cardId priority"
```

---

## Task 2: 简化 useInterviewOverlayHandlers.ts 逻辑

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayHandlers.ts:32-48`

**背景:** PendingQuestionPanel发送的问题应该总是创建新卡片，不复用当前卡片（除非用户明确使用重新生成功能）。

- [ ] **Step 1: 修改 handlePendingGetAnswer 逻辑**

修改第32-48行：

```typescript
// 旧代码:
// const handlePendingGetAnswer = (question: string) => {
//   const trimmed = question.trim();
//   if (!trimmed) {
//     return;
//   }
//   const activeQuestion = input.activeQuestionText.trim();
//   const shouldReuse = activeQuestion && activeQuestion === trimmed;
//   input.onUserAction({
//     type: 'ACCEPT_PENDING_QUESTION',
//     mode: shouldReuse ? 'reuse' : 'create',
//   });
//   input.onUserAction({
//     type: 'AI_REQUEST_ANSWER',
//     question: trimmed,
//     cardId: shouldReuse ? input.activeCardId || undefined : undefined,
//   });
// };

// 新代码:
const handlePendingGetAnswer = (question: string) => {
  const trimmed = question.trim();
  if (!trimmed) {
    return;
  }

  // PendingQuestion总是创建新卡片，不复用当前卡片
  // 重新生成功能通过QuestionArea的handleGenerateAnswer处理（传入cardId）
  input.onUserAction({
    type: 'ACCEPT_PENDING_QUESTION',
    mode: 'create',
  });
  input.onUserAction({
    type: 'AI_REQUEST_ANSWER',
    question: trimmed,
    // 不传cardId，让aiStreamFlow创建新卡片
  });
};
```

- [ ] **Step 2: 运行相关测试**

```bash
npm test -- src/renderer/features/interview/ui/interviewOverlay/__test__/
```

Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayHandlers.ts
git commit -m "refactor(useInterviewOverlayHandlers): simplify pending question handling

- Always create new card for pending questions
- Remove shouldReuse logic that caused card conflicts"
```

---

## Task 3: 在 PendingQuestionPanel.tsx 添加防抖

**Files:**
- Modify: `src/renderer/features/interview/ui/PendingQuestionPanel.tsx:155-165`

**背景:** 防止用户快速双击发送按钮导致创建多个重复卡片。

- [ ] **Step 1: 添加防抖状态和常量**

在第155行附近（screenshotUrlsRef声明后）添加：

```typescript
const screenshotUrlsRef = React.useRef<string[]>([]);
const [lastSubmitAt, setLastSubmitAt] = React.useState<number>(0);
const DEBOUNCE_MS = 500; // 500ms防抖
```

- [ ] **Step 2: 修改 triggerAiRequest 添加防抖检查**

修改第346-364行的triggerAiRequest：

```typescript
const triggerAiRequest = React.useCallback(
  (question: string, aiInput?: AiQuestionInput) => {
    const trimmed = question.trim();
    if (!trimmed && !aiInput) {
      return;
    }

    // 防抖检查：500ms内禁止重复提交
    const now = Date.now();
    if (now - lastSubmitAt < DEBOUNCE_MS) {
      return;
    }
    setLastSubmitAt(now);

    // 清除截图证据
    setCapturedScreenshots([]);
    screenshotUrlsRef.current = [];
    if (aiInput) {
      onGetAnswer?.(trimmed, aiInput);
      onResetTranscript?.();
      return;
    }
    onGetAnswer?.(trimmed);
    onResetTranscript?.();
  },
  [onGetAnswer, onResetTranscript, lastSubmitAt] // 添加lastSubmitAt依赖
);
```

- [ ] **Step 3: 添加防抖测试**

在 `src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.behavior.test.tsx` 添加测试：

```typescript
it('should debounce rapid submit calls within 500ms', async () => {
  const onGetAnswer = vi.fn();
  const { getByTestId } = render(
    <PendingQuestionPanel
      onGetAnswer={onGetAnswer}
      onCaptureScreenshot={() => undefined}
    />
  );

  // 快速连续点击两次
  const sendButton = getByTestId('pending-question-send'); // 假设有这个testid
  fireEvent.click(sendButton);
  fireEvent.click(sendButton);

  // 第一次应该触发
  expect(onGetAnswer).toHaveBeenCalledTimes(1);

  // 等待500ms后再次点击
  await waitFor(() => vi.advanceTimersByTime(500));
  fireEvent.click(sendButton);

  // 第二次应该也能触发
  expect(onGetAnswer).toHaveBeenCalledTimes(2);
});
```

- [ ] **Step 4: 运行测试**

```bash
npm test -- src/renderer/features/interview/ui/pendingQuestionPanel/__test__/
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/PendingQuestionPanel.tsx
git add src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.behavior.test.tsx
git commit -m "feat(PendingQuestionPanel): add 500ms debounce to prevent double submit

- Prevent accidental duplicate card creation from rapid clicks"
```

---

## Task 4: 全面回归测试

- [ ] **Step 1: 运行所有相关测试**

```bash
# 核心功能测试
npm test -- src/renderer/features/replay/
npm test -- src/renderer/features/interview/

# 应用层测试
npm test -- src/renderer/application/
```

Expected: 所有测试通过

- [ ] **Step 2: 手动测试清单**

如果可能，在真实环境中验证以下场景：

| 场景 | 预期行为 | 验证结果 |
|------|----------|----------|
| 新问题发送 | 创建新卡片 | [ ] |
| 相同问题再次发送 | 创建另一个新卡片 | [ ] |
| 截图-only请求 | 创建新卡片，不冲突 | [ ] |
| 快速双击发送 | 只创建一个卡片 | [ ] |
| 重新生成答案 | 更新当前卡片答案 | [ ] |
| 编辑问题后重新生成 | 更新当前卡片（不改变卡片归属） | [ ] |

- [ ] **Step 3: Final Commit**

```bash
git log --oneline -5
```

确认提交历史清晰，然后标记完成。

---

## 注意事项

### 依赖关系
- Task 1 和 Task 2 可以并行执行
- Task 3 依赖 React state 管理，独立执行
- Task 4 必须在所有修改完成后执行

### 回滚计划
如果出现问题，回滚以下文件的修改：
1. `src/renderer/features/replay/stream/aiStreamFlow.ts`
2. `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayHandlers.ts`
3. `src/renderer/features/interview/ui/PendingQuestionPanel.tsx`

### 性能考虑
- 防抖使用500ms是经验值，可根据用户反馈调整
- 不影响正常用户体验，只阻止极端快速点击

---

## 成功标准

- [ ] 新问题总是创建新卡片
- [ ] 相同问题可以创建多个独立卡片
- [ ] 截图-only请求不互相干扰
- [ ] 500ms内快速点击只创建一个卡片
- [ ] 重新生成正常工作（更新原卡片）
- [ ] 所有现有测试通过
- [ ] 新增3个测试通过
