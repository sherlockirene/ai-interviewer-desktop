# AI Concurrency Issues - Root Cause Analysis

## 用户报告的问题

1. **第二个AI请求打断第一个AI请求**
2. **第二个AI请求的final token显示异常**
3. **停止后重新生成无法接受流式信息，必须等请求完成才刷新页面**

---

## 问题分析

### 问题1 & 2: requestId 固定为 0 导致 generation 冲突

**位置**: `useInterviewReplayState.ts:294`

```typescript
const unifiedOrchestrator = ai
  ? new UnifiedAiRequestOrchestrator({
      // ...
      requestId: 0,  // ❌ 固定为0，每次请求都一样
    })
  : undefined;
```

**影响**: 
在 `UnifiedAiRequestOrchestrator.execute` 中：

```typescript
// aiRequestExecution.ts:72
const generation = (input as { generation?: number }).generation ?? this.deps.requestId ?? 0;
```

由于 `GenerateAnswerUseCase` 没有传递 `generation` 给 `unifiedOrchestrator.execute`，
所以 `generation` 会变成 `this.deps.requestId`（即 0）。

**后果**:
- 多个并发请求的 `generation` 都是 0
- 回调路由时无法区分不同请求（`isCurrentGeneration(0)` 都返回 true）
- 导致流式数据混乱，final token 被覆盖

---

### 问题3: UnifiedAiRequestOrchestrator 每次重新创建

**位置**: `useInterviewReplayState.ts:279-296`

每次 `onOverlayAction` 被调用时，都创建新的 `UnifiedAiRequestOrchestrator` 实例。

**后果**:
- 流式回调（`onStreamDelta`）是在新的实例上设置的
- 但实际的 AI 请求可能还在使用旧的回调
- 导致流式数据无法正确路由到 UI

---

## 修复方案

### 方案1: 使用正确的 requestId（推荐）

在 `useInterviewReplayState.ts` 中：

```typescript
// 使用递增的 requestId
const requestIdRef = useRef(0);

const onOverlayAction = useCallback((action: InterviewUserAction) => {
  requestIdRef.current += 1;
  
  const unifiedOrchestrator = ai
    ? new UnifiedAiRequestOrchestrator({
        // ...
        requestId: requestIdRef.current,  // ✅ 递增的 ID
      })
    : undefined;
  // ...
}, []);
```

### 方案2: GenerateAnswerUseCase 传递 generation

在 `GenerateAnswerUseCase.ts` 中，调用 `unifiedOrchestrator.execute` 时传递 `generation`：

```typescript
await this.unifiedOrchestrator.execute({
  mode: 'qa',
  question: input.question,
  cardId,
  aiInput: input.aiInput,
  callbacks: streamCallbacks,
  generation,  // ✅ 传递当前 generation
});
```

### 方案3: 缓存 UnifiedAiRequestOrchestrator（长期优化）

不应该每次 action 都创建新的 orchestrator，应该在 hook 级别创建一次：

```typescript
const useInterviewReplayState = () => {
  // 只创建一次
  const unifiedOrchestratorRef = useRef(
    ai ? new UnifiedAiRequestOrchestrator({ ... }) : null
  );
  
  const onOverlayAction = useCallback((action) => {
    // 使用同一个实例
    const unifiedOrchestrator = unifiedOrchestratorRef.current;
    // ...
  }, []);
};
```

---

## 验证测试

需要添加以下测试来验证修复：

1. **并发请求 generation 隔离测试** - 验证不同请求有不同 generation
2. **流式回调路由测试** - 验证 delta 被正确路由到对应卡片
3. **final token 独立测试** - 验证多个卡片完成时 token 不被覆盖
4. **停止后重新生成流式测试** - 验证重新生成后能正常接收流式数据

---

## 立即行动

1. ✅ 已识别问题根源
2. 🔲 修复 requestId 固定为 0 的问题
3. 🔲 修复 UnifiedAiRequestOrchestrator 重复创建问题
4. 🔲 添加针对性测试
5. 🔲 端到端验证
