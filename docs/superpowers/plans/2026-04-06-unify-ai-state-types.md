# AI 状态类型统一实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 统一 AI 状态类型，删除 `InterviewViewState['ai']` 和 `AIState`，所有层级使用 `AiAnswerState`

**Architecture:** 分批次清理：1) Application 层类型删除，2) UI 层类型删除，3) 转换逻辑删除，4) 测试更新

**Tech Stack:** TypeScript, React, Vitest

**Spec Reference:** `docs/superpowers/specs/2026-04-06-unify-ai-state-types-design.md`

---

## 文件结构总览

### Application 层文件（12 个）
| 文件 | 职责 |
|------|------|
| `src/renderer/application/types/InterviewApplicationTypes.ts` | 删除 `InterviewViewState['ai']` 字段 |
| `src/renderer/application/mapping/InterviewViewModelAssembler.ts` | 直接使用 `AiAnswerState` |
| `src/renderer/application/controllers/AiSessionController.ts` | 删除 `AiState` 类型和 `mapToLegacyState` |
| `src/renderer/features/replay/hooks/replayAiState.ts` | 删除状态转换逻辑 |
| `src/renderer/features/replay/model/replayOverlayViewModel.ts` | 使用 `AiAnswerState` |
| `src/renderer/features/replay/actions/replayOverlayActions.ts` | 使用 `AiAnswerState` |
| `src/renderer/features/replay/actions/actionExecutors.ts` | 使用 `AiAnswerState` |
| `src/renderer/features/replay/actions/replayOverlayDispatcher.ts` | 使用 `AiAnswerState` |
| `src/renderer/features/replay/stream/aiStreamFlow.ts` | 删除状态转换 |
| `src/renderer/features/replay/hooks/replayState.overlayAction.ts` | 使用 `AiAnswerState` |
| `src/renderer/features/replay/hooks/useReplayOverlayAiState.ts` | 返回 `AiAnswerState` |
| `src/renderer/application/domain/intent/intentLogging.ts` | 更新类型引用 |

### UI 层文件（9 个）
| 文件 | 职责 |
|------|------|
| `src/renderer/features/interview/ui/InterviewOverlay.tsx` | 删除 `AIState` 类型定义 |
| `src/renderer/features/interview/ui/interviewOverlay/InterviewOverlayStates.ts` | 删除转换逻辑 |
| `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts` | 使用 `AiAnswerState` |
| `src/renderer/features/interview/ui/AnswerArea.tsx` | 使用 `AiAnswerStatus` |
| `src/renderer/features/interview/ui/answerArea/AnswerArea.types.ts` | 删除 `AIState` 定义 |
| `src/renderer/shared/ui/StatusBar/StatusBar.tsx` | 使用 `AiAnswerStatus` |
| `src/renderer/shared/ui/StatusBar/statusBarViewModel.ts` | 更新状态映射 |
| `src/renderer/shared/ui/StatusBar/statusBarMessages.ts` | 添加新状态的文本 |
| `src/renderer/features/interview/model/mainScreenModel.ts` | 使用 `AiAnswerState` |

---

## 批次 1: Application 层类型删除

### Task 1: 删除 InterviewViewState['ai'] 字段

**Files:**
- Modify: `src/renderer/application/types/InterviewApplicationTypes.ts:126-148`

**Context:**
当前 `InterviewViewState` 使用旧的 AI 状态结构：
```typescript
export type InterviewViewState = {
  ai: {
    status: 'idle' | 'waiting' | 'generating' | 'done' | 'error';
    question?: string;
    answer?: AnswerViewModel;
    cardId?: string;
    stream?: AiStreamState;
  };
};
```

**目标:** 使用 `AiAnswerState` 替代

- [ ] **Step 1: 添加 AiAnswerState 导入**

```typescript
import type { AiAnswerState } from '../../domain/ai/contracts';
```

- [ ] **Step 2: 修改 InterviewViewState 定义**

```typescript
export type InterviewViewState = {
  /** Stable: product-level UI status contract. */
  status: InterviewProductStatus;
  /** Stable: STT track view state. */
  stt: SttState;
  /** Stable: AI track view state using unified Domain type. */
  ai: AiAnswerState;
  // ... rest unchanged
};
```

- [ ] **Step 3: 删除旧类型导入**

删除未使用的 `AiStreamState` 导入（如果仅被旧 ai 字段使用）

- [ ] **Step 4: 运行类型检查**

```bash
cd /Users/developer/Code/interviewer_workspace/ai-interviewer-cleanup-worktree
pnpm run typecheck 2>&1 | grep -E "error|InterviewApplicationTypes" | head -20
```

Expected: 看到类型错误（其他文件使用旧结构），确认哪些文件需要更新

- [ ] **Step 5: 提交**

```bash
git add src/renderer/application/types/InterviewApplicationTypes.ts
git commit -m "refactor(types): use AiAnswerState in InterviewViewState"
```

---

### Task 2: 更新 InterviewViewModelAssembler

**Files:**
- Modify: `src/renderer/application/mapping/InterviewViewModelAssembler.ts`

- [ ] **Step 1: 读取当前实现**

查找 `toInterviewViewState` 或类似方法中组装 `ai` 字段的代码

- [ ] **Step 2: 修改 AI 字段组装逻辑**

从旧结构：
```typescript
ai: {
  status: mapStatus(state.aiStatus),
  question: state.question,
  answer: state.answer,
}
```

改为直接传递 `AiAnswerState`：
```typescript
ai: state.aiState  // 直接使用 Domain 状态
```

- [ ] **Step 3: 运行测试**

```bash
pnpm test src/renderer/application/mapping/__test__/InterviewViewModelAssembler.test.ts --run
```

- [ ] **Step 4: 提交**

```bash
git add src/renderer/application/mapping/
git commit -m "refactor(mapping): InterviewViewModelAssembler use AiAnswerState"
```

---

### Task 3: 删除 AiSessionController 遗留类型

**Files:**
- Modify: `src/renderer/application/controllers/AiSessionController.ts:1-80`

- [ ] **Step 1: 删除 AiState 类型定义**

删除第 13-47 行的整个 `AiState` 类型定义

- [ ] **Step 2: 删除 mapToLegacyState 方法**

删除 `mapToLegacyState` 方法（约 79-204 行）

- [ ] **Step 3: 简化 getState 方法**

```typescript
public getState(): AiAnswerState {
  return this.orchestrator.getState();
}
```

- [ ] **Step 4: 更新类型引用**

确保 `getState` 返回类型改为 `AiAnswerState`

- [ ] **Step 5: 运行测试**

```bash
pnpm test src/renderer/application/__test__/AiSessionController.test.ts --run
```

- [ ] **Step 6: 提交**

```bash
git add src/renderer/application/controllers/AiSessionController.ts
git commit -m "refactor(controller): remove legacy AiState and mapToLegacyState"
```

---

### Task 4: 更新 Replay 相关文件

**Files:**
- Modify: `src/renderer/features/replay/hooks/replayAiState.ts`
- Modify: `src/renderer/features/replay/model/replayOverlayViewModel.ts`
- Modify: `src/renderer/features/replay/hooks/useReplayOverlayAiState.ts`

- [ ] **Step 1: 删除 replayAiState.ts 遗留导出**

删除 `getReplayCardAiState` 函数和 `ReplayAiStateMap` 类型（保留 `useReplayAiState` hook）

- [ ] **Step 2: 更新 replayOverlayViewModel.ts**

查找并替换所有对旧 AI 状态类型的引用，使用 `AiAnswerState`

- [ ] **Step 3: 更新 useReplayOverlayAiState.ts**

修改返回类型为 `AiAnswerState`：
```typescript
export const useReplayOverlayAiState = (activeCardId: string | null) => {
  const [aiState, setAiState] = useState<AiAnswerState>({ status: 'idle' });
  // ... rest
};
```

- [ ] **Step 4: 运行 Replay 测试**

```bash
pnpm test src/renderer/features/replay --run
```

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/replay/
git commit -m "refactor(replay): use AiAnswerState in replay hooks"
```

---

## 批次 2: UI 层类型删除

### Task 5: 删除 InterviewOverlay AIState

**Files:**
- Modify: `src/renderer/features/interview/ui/InterviewOverlay.tsx:27`

- [ ] **Step 1: 删除 AIState 类型定义**

删除：
```typescript
export type AIState = 'idle' | 'awaiting' | 'generated' | 'error';
```

- [ ] **Step 2: 添加 AiAnswerState 导入**

```typescript
import type { AiAnswerState } from '../../domain/ai/contracts';
```

- [ ] **Step 3: 更新所有 AIState 引用**

将 `AIState` 替换为 `AiAnswerState['status']`

- [ ] **Step 4: 运行类型检查**

```bash
pnpm run typecheck 2>&1 | grep -E "error|InterviewOverlay" | head -20
```

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/interview/ui/InterviewOverlay.tsx
git commit -m "refactor(ui): InterviewOverlay use AiAnswerState"
```

---

### Task 6: 更新 InterviewOverlayStates

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/InterviewOverlayStates.ts`

- [ ] **Step 1: 删除 AI 状态转换逻辑**

找到 `buildOverlayModel` 中的转换逻辑（约 71-82 行），删除整个转换：

```typescript
// 删除这段
const aiState: AIState = newAiState
  ? aiStatus === 'completed' || aiStatus === 'stopped'
    ? 'generated'
    : aiStatus === 'requesting' || aiStatus === 'streaming'
      ? 'awaiting'
      : aiStatus === 'failed' ? 'error' : 'idle'
  : viewState.ai.status === 'done'
    ? 'generated'
    : 'idle';
```

- [ ] **Step 2: 简化状态访问**

```typescript
const aiStatus = newAiState?.status ?? 'idle';
```

- [ ] **Step 3: 更新返回类型**

```typescript
type OverlayModel = {
  aiStatus: AiAnswerState['status'];  // 代替 aiState: AIState
  // ... rest
};
```

- [ ] **Step 4: 运行测试**

```bash
pnpm test src/renderer/features/interview/ui/interviewOverlay --run
```

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/InterviewOverlayStates.ts
git commit -m "refactor(ui): simplify InterviewOverlayStates with AiAnswerState"
```

---

### Task 7: 更新 AnswerArea 组件

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/AnswerArea.types.ts`
- Modify: `src/renderer/features/interview/ui/AnswerArea.tsx`

- [ ] **Step 1: 删除 AnswerArea.types.ts 中的 AIState**

删除：
```typescript
export type AIState = 'idle' | 'awaiting' | 'generated' | 'error';
```

改为：
```typescript
import type { AiAnswerState } from '../../../domain/ai/contracts';
export type AiAnswerStatus = AiAnswerState['status'];
```

- [ ] **Step 2: 更新 AnswerAreaProps 接口**

```typescript
export interface AnswerAreaProps {
  aiStatus: AiAnswerStatus;  // 代替 aiState: AIState
  // ... rest unchanged
}
```

- [ ] **Step 3: 更新 AnswerArea.tsx 渲染逻辑**

从：
```typescript
if (aiState === 'awaiting') {
  return <AnswerAreaAwaiting />;
}
```

改为：
```typescript
if (aiStatus === 'requesting') {
  return <AnswerAreaRequesting />;  // 或合并为 awaiting
}
if (aiStatus === 'streaming') {
  return <AnswerAreaStreaming streamState={streamState} />;
}
```

- [ ] **Step 4: 更新导入导出**

在 `AnswerArea.tsx` 中更新类型导出：
```typescript
export type { AiAnswerStatus, AnswerPayload, AnswerAreaProps } from './answerArea/AnswerArea.types';
```

- [ ] **Step 5: 运行测试**

```bash
pnpm test src/renderer/features/interview/ui/__test__/AnswerArea.test.tsx --run
```

- [ ] **Step 6: 提交**

```bash
git add src/renderer/features/interview/ui/AnswerArea.tsx src/renderer/features/interview/ui/answerArea/
git commit -m "refactor(ui): AnswerArea use AiAnswerStatus"
```

---

### Task 8: 更新 StatusBar 组件

**Files:**
- Modify: `src/renderer/shared/ui/StatusBar/StatusBar.tsx`
- Modify: `src/renderer/shared/ui/StatusBar/statusBarViewModel.ts`
- Modify: `src/renderer/shared/ui/StatusBar/statusBarMessages.ts`

- [ ] **Step 1: 删除 StatusBar.tsx 中的 AIState**

删除：
```typescript
export type AIState = 'idle' | 'awaiting' | 'generated' | 'error';
```

改为导入：
```typescript
import type { AiAnswerState } from '../../../domain/ai/contracts';
```

- [ ] **Step 2: 更新 StatusBarProps**

```typescript
export interface StatusBarProps {
  aiStatus: AiAnswerState['status'];  // 代替 aiState: AIState
  // ... rest
}
```

- [ ] **Step 3: 更新 statusBarMessages.ts**

添加新状态的文本映射：
```typescript
export const aiLabelMap: Record<AiAnswerState['status'], string> = {
  idle: 'AI Ready',
  requesting: 'AI Preparing',
  streaming: 'AI Generating',
  completed: 'AI Complete',
  stopped: 'AI Stopped',
  failed: 'AI Error',
};
```

- [ ] **Step 4: 更新 statusBarViewModel.ts**

更新状态到颜色/语调的映射逻辑

- [ ] **Step 5: 运行测试**

```bash
pnpm test src/renderer/shared/ui/StatusBar --run
```

- [ ] **Step 6: 提交**

```bash
git add src/renderer/shared/ui/StatusBar/
git commit -m "refactor(ui): StatusBar use AiAnswerState status"
```

---

## 批次 3: 清理和验证

### Task 9: 删除重复导出和更新索引

**Files:**
- Modify: `src/renderer/features/interview/ui/index.ts`
- Modify: `src/renderer/features/interview/utils/retryAction.ts`

- [ ] **Step 1: 更新 index.ts 导出**

删除 `AIState` 导出，添加 `AiAnswerStatus` 导出

- [ ] **Step 2: 更新 retryAction.ts**

如果有使用旧类型，更新为 `AiAnswerState`

- [ ] **Step 3: 全局搜索残留引用**

```bash
grep -rn "AIState\b" /Users/developer/Code/interviewer_workspace/ai-interviewer-cleanup-worktree/src/renderer --include="*.ts" --include="*.tsx" | grep -v "AiAnswerState\|useAiState\|cardAiState\|setAiState"
```

Expected: 无结果（表示清理完成）

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "chore(cleanup): remove AIState type exports and references"
```

---

### Task 10: 全量测试验证

- [ ] **Step 1: 运行类型检查**

```bash
pnpm run typecheck 2>&1 | tail -20
```

Expected: 无类型错误

- [ ] **Step 2: 运行全量测试**

```bash
pnpm test --run 2>&1 | tail -15
```

Expected: 所有 3450+ 测试通过

- [ ] **Step 3: 验证改动扩散**

添加测试字段到 AiAnswerState：
```bash
echo "testField?: string;" >> src/renderer/domain/ai/contracts.ts
```

运行类型检查，确认改动文件数 < 5：
```bash
pnpm run typecheck 2>&1 | grep "error TS" | wc -l
```

恢复 contracts.ts：
```bash
git checkout src/renderer/domain/ai/contracts.ts
```

- [ ] **Step 4: 最终提交**

```bash
git add -A
git commit -m "feat: unify AI state types across all layers

- Delete InterviewViewState['ai'] (Application layer)
- Delete AIState from InterviewOverlay, AnswerArea, StatusBar (UI layer)
- Delete mapToLegacyState and legacy AiState from AiSessionController
- All layers now use AiAnswerState from Domain layer
- Reduce state change impact from 4+ files to 1 file"
```

---

## 验收验证清单

### 类型统一验证
- [ ] `grep -r "InterviewViewState\['ai'\]" src/renderer` 无结果
- [ ] `grep -r "type AIState" src/renderer` 无结果（除了可能的第三方）
- [ ] `grep -r "mapToLegacyState" src/renderer` 无结果

### 功能验证
- [ ] Interview 完整流程 E2E 测试通过
- [ ] Replay 完整流程 E2E 测试通过
- [ ] 状态转换 'requesting' → 'streaming' → 'completed' 正常

### 性能验证
- [ ] 删除约 150 行转换逻辑代码
- [ ] 改动扩散 < 5 个文件（验证方法：临时添加字段到 AiAnswerState）

---

**Plan complete and saved to `docs/superpowers/plans/2026-04-06-unify-ai-state-types.md`.**

**Execution options:**

1. **Subagent-Driven (recommended)** - Fresh subagent per task, review between tasks
2. **Inline Execution** - Execute tasks in this session using executing-plans

**Recommendation:** Use Subagent-Driven for parallel execution of independent tasks (e.g., Task 5-8 can run in parallel after Task 1-4 complete).
