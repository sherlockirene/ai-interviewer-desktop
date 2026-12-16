# 统一Token Telemetry实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复简历/岗位提取链的Token Telemetry显示，复用现有问答链的统一基础设施。

**Architecture:**
- Preload层：复用 `createStreamTelemetryProcessor` 统一累加token，复用 `normalizeFinalUsage` 统一落卡
- Renderer层：复用 `useAiTokenTelemetryState` hook订阅实时telemetry，添加 `TokenUsageDisplay` 显示final token
- 修复后删除任何冗余的自定义telemetry代码

**Tech Stack:** TypeScript, React, Vitest, ESLint

**Spec Reference:** `docs/superpowers/specs/2026-04-03-unified-token-telemetry-design.md`

---

## 文件结构

| 文件 | 责任 | 操作 |
|------|------|------|
| `src/preload/ai/request/aiStreamTelemetryProcessor.ts` | 统一telemetry处理器（已有，不复用） | Read |
| `src/preload/ai/request/aiGenerateAnswerExecution.ts` | 问答链telemetry集成参考（已有） | Read/Modify (导出normalizeFinalUsage) |
| `src/renderer/application/domain/interview/InterviewContextExtractionService.ts` | 提取Service，**需要集成telemetry** | Modify |
| `src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts` | Controller，**需要保存telemetry到state** | Modify |
| `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx` | 简历卡片UI，**需要添加TokenUsageDisplay** | Modify |
| `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx` | 岗位卡片UI，**需要添加TokenUsageDisplay** | Modify |
| `src/renderer/features/interview/application/cards/InterviewCardSource.ts` | Card存储，可能需要支持保存usage | Modify |
| `src/renderer/features/interview/application/mapping/InterviewViewModelAssembler.ts` | ViewModel映射，可能需要映射usage | Modify |

---

## Task 1: 探索现有代码

**目标：** 理解提取链当前实现，找到telemetry集成点。

**Files:**
- Read: `src/renderer/application/domain/interview/InterviewContextExtractionService.ts`
- Read: `src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts`
- Read: `src/preload/ai/request/aiGenerateAnswerExecution.ts` (参考问答链集成)
- Read: `src/preload/ai/request/aiStreamTelemetryProcessor.ts` (理解API)

- [ ] **Step 1: 阅读InterviewContextExtractionService**

找到 `streamExtractContext` 方法，理解：
- 如何创建provider请求
- 如何处理delta回调
- 哪里可以插入telemetry processor

Expected: 理解提取链的数据流，找到telemetry集成位置。

- [ ] **Step 2: 阅读interviewContextExtractionGroupController.ts**

找到 `createBatchedPartialHandler` 和 `PartialExtractionState`，理解：
- State结构
- 如何更新state
- 如何传递telemetry

Expected: 理解Controller层的state管理。

- [ ] **Step 3: 阅读问答链参考实现**

阅读 `aiGenerateAnswerExecution.ts` 中如何使用：
- `createStreamTelemetryProcessor` 创建processor
- `telemetryProcessor.onDelta()` 处理delta
- `normalizeFinalUsage` 处理final token

Expected: 理解如何复用现有基础设施。

- [ ] **Step 4: Commit探索结果**

```bash
git add docs/superpowers/plans/2026-04-03-unified-token-telemetry-implementation.md
git commit -m "docs(plan): add unified token telemetry implementation plan"
```

---

## Task 2: Service层集成Telemetry处理器

**目标：** 在 `InterviewContextExtractionService` 中集成 `createStreamTelemetryProcessor`。

**Files:**
- Modify: `src/renderer/application/domain/interview/InterviewContextExtractionService.ts`
- Test: `src/renderer/application/domain/interview/__test__/InterviewContextExtractionService.test.ts` (如有，否则新建)

- [ ] **Step 2.1: Write failing test**

在test文件中添加测试：

```typescript
it('should create telemetry processor with correct config', async () => {
  const onTokenTelemetryChange = vi.fn();

  await service.streamExtractContext({
    cardId: 'test-card',
    telemetryGroupId: 'test-group',
    onTokenTelemetryChange,
    prompt: 'test prompt',
  });

  expect(onTokenTelemetryChange).toHaveBeenCalled();
  expect(onTokenTelemetryChange.mock.calls[0][0]).toMatchObject({
    lifecycle: 'active',
    snapshot: expect.objectContaining({
      estimatedInputTokens: expect.any(Number),
    }),
  });
});
```

Run: `npm run test -- --run src/renderer/application/domain/interview/__test__/InterviewContextExtractionService.test.ts`
Expected: FAIL - 找不到telemetry相关调用

- [ ] **Step 2.2: Import createStreamTelemetryProcessor**

```typescript
import { createStreamTelemetryProcessor } from '../../../preload/ai/request/aiStreamTelemetryProcessor';
```

- [ ] **Step 2.3: Modify streamExtractContext to create processor**

在 `streamExtractContext` 方法开始处（在调用provider之前）：

```typescript
// 创建telemetry processor
const telemetryProcessor = createStreamTelemetryProcessor({
  requestKey: `extraction-${options.cardId}`,
  groupId: options.telemetryGroupId,
  estimatedInputTokens: options.prompt?.length ?? 0,
  estimatedOutputTokens: 0,
  onUpdate: (update) => {
    options.onTokenTelemetryChange?.(update);
  },
});
```

- [ ] **Step 2.4: Wire onTextDelta callback**

在provider的 `onDelta` 回调中（提取链使用text-delta）：

```typescript
onDelta: (delta) => {
  // 调用telemetry processor - 提取链使用text-delta
  telemetryProcessor.onTextDelta(delta);

  // 现有逻辑继续...
  partialText += delta.text || '';
  // ...
}
```

- [ ] **Step 2.5: Get telemetry snapshot on complete**

在提取完成时获取snapshot：

```typescript
const telemetrySnapshot = telemetryProcessor.snapshot();
// 保存到result中以便后续使用
```

- [ ] **Step 2.6: Run test to verify**

Run: `npm run test -- --run src/renderer/application/domain/interview/__test__/InterviewContextExtractionService.test.ts`
Expected: PASS

- [ ] **Step 2.7: Commit**

```bash
git add src/renderer/application/domain/interview/
git commit -m "feat(extraction): integrate telemetry processor in service layer"
```

---

## Task 3: Controller层保存Telemetry到State

**目标：** 在 `interviewContextExtractionGroupController` 中保存telemetry到state。

**Files:**
- Modify: `src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts`
- Test: `src/renderer/features/interview/hooks/__test__/interviewContextExtractionGroupController.test.ts` (如有)

- [ ] **Step 3.1: Add tokenTelemetry to PartialExtractionState**

```typescript
export type PartialExtractionState = {
  cardId: string;
  rawText: string;
  // ... other fields
  tokenTelemetry?: AiTokenTelemetryUpdate;  // 新增
};
```

- [ ] **Step 3.2: Modify createBatchedPartialHandler**

在handler参数中添加 `onTokenTelemetryChange` 回调：

```typescript
export interface BatchedPartialHandlerOptions {
  // ... existing options
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
}
```

在handler内部，当收到telemetry时更新state：

```typescript
const createBatchedPartialHandler = (options: BatchedPartialHandlerOptions) => {
  return {
    onTokenTelemetryChange: (update: AiTokenTelemetryUpdate) => {
      options.onStateChange?.({
        ...currentState,
        tokenTelemetry: update,
      });
    },
    // ... existing handlers
  };
};
```

- [ ] **Step 3.3: Wire callback from Service to Controller**

确保Service的 `onTokenTelemetryChange` 回调能到达Controller。

- [ ] **Step 3.4: Run tests**

Run: `npm run test -- --run src/renderer/features/interview/hooks/__test__/`
Expected: PASS

- [ ] **Step 3.5: Commit**

```bash
git add src/renderer/features/interview/hooks/
git commit -m "feat(extraction): save telemetry to state in controller"
```

---

## Task 4: 导出normalizeFinalUsage函数

**目标：** 将 `normalizeFinalUsage` 从问答链中导出，供提取链使用。

**Files:**
- Modify: `src/preload/ai/request/aiGenerateAnswerExecution.ts`
- Modify: `src/preload/ai/request/aiTokenTelemetryStore.ts` (导出)

- [ ] **Step 4.1: 将normalizeFinalUsage提取到公共模块**

由于 `normalizeFinalUsage` 是 `aiGenerateAnswerExecution.ts` 中的私有函数，需要提取到公共模块。

**注意**：现有代码调用时传递 `?? null`，但新签名将不接受null。需要在调用处处理。

在 `aiTokenTelemetryStore.ts` 中添加：

```typescript
import type { AiTokenTelemetrySnapshot, AiUsage } from 'lib/ai/types';

/**
 * Normalizes final token telemetry into guaranteed AiUsage.
 * Priority: Provider usage > Telemetry accumulated > Zero (for direct errors)
 * This ensures financial-grade precision with no data drift.
 */
export const normalizeFinalUsage = (
  providerUsage: AiUsage | undefined,
  telemetrySnapshot: AiTokenTelemetrySnapshot  // 注意：不是nullable！
): AiUsage => {
  // Priority 1: Provider-returned usage (most authoritative)
  if (providerUsage) {
    return providerUsage;
  }

  // Priority 2: Telemetry accumulated during streaming
  const inputQuantity =
    telemetrySnapshot.actualInputTokens ?? telemetrySnapshot.estimatedInputTokens ?? 0;
  const outputQuantity =
    telemetrySnapshot.actualOutputTokens ?? telemetrySnapshot.estimatedOutputTokens ?? 0;
  const totalQuantity = telemetrySnapshot.actualTotalTokens ?? inputQuantity + outputQuantity;

  return {
    unit: 'token',
    quantity: totalQuantity,
    inputQuantity,
    outputQuantity,
  };
};
```

- [ ] **Step 4.2: 更新aiGenerateAnswerExecution.ts中的调用**

修改现有调用，处理snapshot可能为undefined的情况：

```typescript
// 修改前
const finalUsage = normalizeFinalUsage(
  coreResult.providerCall.usage,
  executionTelemetry?.snapshot() ?? null  // 传递null
);

// 修改后
const telemetrySnapshot = executionTelemetry?.snapshot();
const finalUsage = telemetrySnapshot
  ? normalizeFinalUsage(coreResult.providerCall.usage, telemetrySnapshot)
  : coreResult.providerCall.usage ?? { unit: 'token', quantity: 0, inputQuantity: 0, outputQuantity: 0 };
```

- [ ] **Step 4.3: 更新aiGenerateAnswerExecution.ts使用导出版本**

在 `aiGenerateAnswerExecution.ts` 中：

```typescript
import { normalizeFinalUsage } from './aiTokenTelemetryStore';
```

删除本地的 `normalizeFinalUsage` 函数定义。

- [ ] **Step 4.4: Run typecheck**

Run: `npm run typecheck`
Expected: No errors

- [ ] **Step 4.5: Run tests**

Run: `npm run test -- --run src/preload/ai/request/__test__`
Expected: PASS

- [ ] **Step 4.6: Commit**

```bash
git add src/preload/ai/request/
git commit -m "refactor(telemetry): extract normalizeFinalUsage to shared module"
```

---

## Task 5: Service层完成时调用onComplete

**目标：** 在提取完成时调用 `telemetryProcessor.onComplete()` 完成telemetry生命周期。

**Files:**
- Modify: `src/renderer/application/domain/interview/InterviewContextExtractionService.ts`

- [ ] **Step 5.1: Add onComplete call**

在提取成功完成时：

```typescript
// 在提取完成时，先调用onComplete
const finalUsage = normalizeFinalUsage(
  extractionResult.usage,
  telemetrySnapshot
);

// 完成telemetry生命周期
telemetryProcessor.onComplete(finalUsage);

return {
  // ... other fields
  usage: finalUsage,
};
```

- [ ] **Step 5.2: Handle error case with onDiscard**

在提取失败时：

```typescript
try {
  // ... 提取逻辑
} catch (error) {
  telemetryProcessor.onDiscard();
  throw error;
}
```

- [ ] **Step 5.3: Run typecheck**

Run: `npm run typecheck`
Expected: No errors

- [ ] **Step 5.4: Commit**

```bash
git add src/renderer/application/domain/interview/
git commit -m "feat(extraction): complete telemetry lifecycle with onComplete/onDiscard"
```


## Task 6: Service层调用normalizeFinalUsage
**目标：** 在提取完成后调用已导出的 `normalizeFinalUsage` 统一处理final token。

**Files:**
- Modify: `src/renderer/application/domain/interview/InterviewContextExtractionService.ts`

- [ ] **Step 6.1: Import normalizeFinalUsage**

```typescript
import { normalizeFinalUsage } from '../../../preload/ai/request/aiTokenTelemetryStore';
```

- [ ] **Step 6.2: Call normalizeFinalUsage on complete**

在提取完成时：

```typescript
const finalUsage = normalizeFinalUsage(
  extractionResult.usage,  // provider返回的usage
  telemetrySnapshot  // telemetry快照
);

return {
  // ... other fields
  usage: finalUsage,
};
```

- [ ] **Step 6.3: Update return type if needed**

确保返回类型包含 `usage: AiUsage`。

- [ ] **Step 6.4: Run typecheck**

Run: `npm run typecheck`
Expected: No errors

- [ ] **Step 6.5: Commit**

```bash
git add src/renderer/application/domain/interview/
git commit -m "feat(extraction): add normalizeFinalUsage for final token settlement"
```

---

## Task 7: CardSource支持保存Usage

**目标：** 确保 `InterviewCardSource` 能保存提取结果的usage。

**Files:**
- Modify: `src/renderer/features/interview/application/cards/InterviewCardSource.ts`
- Read: `src/renderer/features/interview/application/cards/types.ts` (查看Card类型)

- [ ] **Step 7.1: Check InterviewCard type**

确认 `InterviewCard` 类型是否已有 `usage` 字段。如果没有，添加：

```typescript
export interface InterviewCard {
  cardId: string;
  // ... other fields
  usage?: AiUsage;  // 新增
}
```

- [ ] **Step 7.2: Update upsert method**

确保 `upsert` 方法能接收并保存 `usage`：

```typescript
upsert(partial: Partial<InterviewCard> & { cardId: string }) {
  // 现有逻辑
  if (partial.usage !== undefined) {
    card.usage = partial.usage;
  }
}
```

- [ ] **Step 7.3: Commit**

```bash
git add src/renderer/features/interview/application/cards/
git commit -m "feat(card): support saving usage in InterviewCardSource"
```

---

## Task 8: ViewModel映射Usage

**目标：** 确保提取卡片的ViewModel包含usage信息。

**Files:**
- Modify: `src/renderer/features/interview/application/mapping/InterviewViewModelAssembler.ts`
- Read: `src/renderer/features/interview/application/types/ViewModelTypes.ts` (查看ViewModel类型)

- [ ] **Step 8.1: Check extraction ViewModel types**

确认提取卡片的ViewModel是否有usage字段。

- [ ] **Step 8.2: Update mapping logic**

在 `toCardViewModels` 或相关方法中，确保从Card提取usage并映射到ViewModel。

- [ ] **Step 8.3: Commit**

```bash
git add src/renderer/features/interview/application/mapping/
git commit -m "feat(mapping): map usage to extraction card view model"
```

---

## Task 9: ResumeContextCard添加TokenUsageDisplay

**目标：** 在简历卡片底部添加 `TokenUsageDisplay` 组件。

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx`
- Read: `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx` (参考TokenUsageDisplay实现)

**重要发现**：`TokenUsageDisplay` 组件定义在 `AnswerAreaResult.tsx` 中（line 110），但**未导出**。

**解决方案选项**：
- **选项A（推荐）**：提取 `TokenUsageDisplay` 到独立文件，供所有卡片复用
- **选项B**：在ResumeContextCard中内联实现相同逻辑

- [ ] **Step 9.1: 提取TokenUsageDisplay组件**

创建新文件 `src/renderer/features/interview/ui/answerArea/TokenUsageDisplay.tsx`：

```tsx
import React from 'react';
import type { DisplayUsage } from './tokenUsageDisplay';
import type { AiProviderInfo } from 'lib/ai/types';

interface TokenUsageDisplayProps {
  usage: DisplayUsage;
  provider?: AiProviderInfo;
}

export const TokenUsageDisplay: React.FC<TokenUsageDisplayProps> = ({ usage, provider }) => {
  // 从AnswerAreaResult.tsx复制实现（line 110起）
  return (
    <div className="flex items-center gap-2 text-xs text-gray-500">
      <span>Token Usage:</span>
      <span>Input: {usage.input}</span>
      <span>Output: {usage.output}</span>
      <span>Total: {usage.total}</span>
      {provider && <span>via {provider.displayName}</span>}
    </div>
  );
};
```

- [ ] **Step 9.2: 更新AnswerAreaResult.tsx使用新组件**

```typescript
import { TokenUsageDisplay } from './TokenUsageDisplay';
// 删除本地的TokenUsageDisplay定义
```

- [ ] **Step 9.3: 在ResumeContextCard.tsx中导入**

```typescript
import { TokenUsageDisplay } from '../answerArea/TokenUsageDisplay';
import type { DisplayUsage } from '../answerArea/tokenUsageDisplay.ts';
```

- [ ] **Step 9.4: Convert usage to DisplayUsage**

```typescript
function toDisplayUsage(usage: AiUsage): DisplayUsage {
  return {
    input: usage.inputQuantity ?? 0,
    output: usage.outputQuantity ?? 0,
    total: usage.quantity,
    textInputTokens: usage.textInputTokens,
    imageInputTokens: usage.imageInputTokens,
    // ... 其他多模态字段
  };
}
```

- [ ] **Step 9.5: Add TokenUsageDisplay to render**

在卡片底部：

```tsx
{result.usage && (
  <div className="mt-4 pt-3 border-t border-gray-200">
    <TokenUsageDisplay usage={toDisplayUsage(result.usage)} />
  </div>
)}
```

- [ ] **Step 9.6: Run typecheck**

Run: `npm run typecheck`
Expected: No errors

- [ ] **Step 9.7: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/
git add src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx
git commit -m "feat(ui): extract TokenUsageDisplay and add to ResumeContextCard"
```

---

## Task 10: JobContextCard添加TokenUsageDisplay

**目标：** 在岗位卡片底部添加 `TokenUsageDisplay` 组件。

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx`

- [ ] **Step 10.1: Import and add TokenUsageDisplay**

复用Task 9中的 `TokenUsageDisplay` 组件和 `toDisplayUsage` 函数。

在卡片底部添加：

```tsx
{result.usage && (
  <div className="mt-4 pt-3 border-t border-gray-200">
    <TokenUsageDisplay usage={toDisplayUsage(result.usage)} />
  </div>
)}
```

- [ ] **Step 10.2: Run typecheck**

Run: `npm run typecheck`
Expected: No errors

- [ ] **Step 10.3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx
git commit -m "feat(ui): add TokenUsageDisplay to JobContextCard"
```

---

## Task 11: 验证实时Telemetry显示

**目标：** 确保提取过程中实时token显示在 `ThinkingHeader` 中。

**Files:**
- Read: `src/renderer/features/interview/ui/interviewContext/ThinkingHeader.tsx`
- Read: `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx` (检查hook使用)

- [ ] **Step 11.1: Check ThinkingHeader integration**

确认 `ThinkingHeader` 已经使用 `useAiTokenTelemetryState` hook订阅telemetry。

- [ ] **Step 11.2: Check telemetryGroupId**

确认提取链设置了正确的 `telemetryGroupId`，以便 `useAiTokenTelemetryState` 能订阅到正确的telemetry。

- [ ] **Step 11.3: Run integration test**

Run: `npm run test -- --run src/renderer/features/interview/ui/interviewContext/__test__`
Expected: PASS

- [ ] **Step 11.4: Commit**

```bash
git commit --allow-empty -m "test(telemetry): verify real-time token display in extraction"
```

---

## Task 12: 删除冗余代码

**目标：** 删除提取链中任何自定义的telemetry代码。

**Files:**
- Search: `src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts`
- Search: `src/renderer/application/domain/interview/`

**具体要查找的冗余代码模式**：

| 模式 | 说明 | 示例 |
|------|------|------|
| 自定义token估算 | 任何自己计算token数量的代码 | `const estimatedTokens = text.length / 4` |
| 手动telemetry publish | 直接调用store.publish | `telemetryStore.publish({...})` |
| 重复DisplayUsage转换 | 在多个地方定义相同的转换函数 | `function convertToDisplay(...)` |
| 自定义累加逻辑 | 手动累加input/output token | `inputTokens += delta.input` |

- [ ] **Step 12.1: Search for redundant patterns**

```bash
grep -n "estimatedToken\|calculateToken\|publish.*telemetry" src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts
grep -n "DisplayUsage\|convertUsage" src/renderer/application/domain/interview/
```

- [ ] **Step 12.2: Remove redundant code**

删除找到的冗余代码。

- [ ] **Step 12.3: Run tests to verify**

Run: `npm run test -- --run`
Expected: PASS

- [ ] **Step 12.4: Commit**

```bash
git add .
git commit -m "refactor(extraction): remove redundant telemetry code"
```

---

## Task 13: 质量门禁检查

**目标：** 确保所有质量检查通过。

- [ ] **Step 13.1: TypeScript Type Check**

Run: `npm run typecheck`
Expected: `✓ Type check passed`

- [ ] **Step 13.2: ESLint**

Run: `npm run lint`
Expected: `✓ Lint passed`

- [ ] **Step 13.3: Unit Tests**

Run: `npm run test -- --run`
Expected: `✓ All tests passed`

- [ ] **Step 13.4: Commit**

```bash
git commit --allow-empty -m "chore(quality): pass all quality gates"
```

---

## Task 14: 最终验证

**目标：** 端到端验证提取链的实时和final token显示。

- [ ] **Step 14.1: 检查实时显示**

验证点：
- 开始提取后，`ThinkingHeader` 显示estimatedInputTokens
- 流式过程中，token数累加显示
- 完成时显示final token

- [ ] **Step 14.2: 检查Final显示**

验证点：
- 提取完成后，`ResumeContextCard` 底部显示 `TokenUsageDisplay`
- `JobContextCard` 底部显示 `TokenUsageDisplay`
- input + output = total 等式成立

- [ ] **Step 14.3: Commit final verification**

```bash
git commit --allow-empty -m "test(e2e): verify extraction token telemetry end-to-end"
```

---

## 风险与缓解

### 风险1: normalizeFinalUsage未导出

**缓解**: 如果 `aiGenerateAnswerExecution.ts` 中的 `normalizeFinalUsage` 未导出，有两种选择：
1. 将其提取到 `aiTokenTelemetryStore.ts` 作为公共函数
2. 复制相关逻辑到Service层（保持行为一致）

### 风险2: 提取链delta格式与问答链不同

**缓解**: `createStreamTelemetryProcessor.onDelta` 期望的delta格式需要验证。如果提取链使用不同的格式，可能需要适配。

### 风险3: 测试覆盖率不足

**缓解**: 如果现有测试无法覆盖新功能，需要添加新的测试用例。

---

## 参考文档

- Spec: `docs/superpowers/specs/2026-04-03-unified-token-telemetry-design.md`
- 问答链实现: `src/preload/ai/request/aiGenerateAnswerExecution.ts`
- Telemetry处理器: `src/preload/ai/request/aiStreamTelemetryProcessor.ts`
- TokenUsageDisplay: `src/renderer/features/interview/ui/answerArea/tokenUsageDisplay.tsx`
