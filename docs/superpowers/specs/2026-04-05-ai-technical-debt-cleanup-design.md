# AI请求系统技术债务清理设计文档

**版本**: 1.0  
**日期**: 2026-04-05  
**状态**: 待评审  
**关联文档**:
- `2025-04-04-ai-answer-orchestration-design.md`
- `2026-04-05-industrial-ai-request-and-structured-display-convergence-design.md`

---

## 1. 目标

### 1.1 核心问题

当前 Domain 层和 Application 层存在"各说各话"的问题：
- Domain 层定义了 `AiAnswerState` 类型（含 generation 机制），但 Application 层未使用
- Application 层自建 `AiState` 和 `AiSessionController`，导致状态管理逻辑分散在 27+ 个文件中
- 流式数据聚合、错误处理策略 inline 在各处，无统一抽象

### 1.2 清理目标

1. **统一状态机**：Application 层使用 Domain 层定义的 `AiAnswerState`，通过 `AiAnswerOrchestrator` 管理
2. **提取聚合器**：流式数据处理集中到 `AnswerAggregator` 类
3. **统一错误策略**：错误处理决策集中到 `ErrorPolicy` 类
4. **减少改动扩散**：后续改状态相关功能只需改动 1-3 个文件（而非 27+ 个）

### 1.3 非目标

- 不改动 UI 组件（除状态订阅方式）
- 不改动 Provider 层（AI 请求发送逻辑）
- 不改动提取/问答的业务语义

---

## 2. 架构设计

### 2.1 分层架构（清理后）

```
┌─────────────────────────────────────────────────────────────────┐
│  UI Layer (React Hooks)                                        │
│  - useAiAnswerState() - 订阅 orchestrator 状态                 │
│  - useAiAnswerActions() - 调用 orchestrator 方法               │
└───────────────────────────┬─────────────────────────────────────┘
                            │ 状态订阅 / 方法调用
┌───────────────────────────▼─────────────────────────────────────┐
│  Application Layer                                             │
│  - AiSessionController (改造后，委托给 Domain Orchestrator)     │
│  - 各种 Flow 文件 (executeXxxRequest) - 使用统一依赖            │
└───────────────────────────┬─────────────────────────────────────┘
                            │ 调用 Domain API
┌───────────────────────────▼─────────────────────────────────────┐
│  Domain Layer (核心业务)                                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  AiAnswerOrchestrator                                   │   │
│  │  - 状态机管理 (idle/requesting/streaming/completed...)  │   │
│  │  - generation 隔离 (isCurrentGeneration)                │   │
│  │  - 状态订阅 (subscribe/unsubscribe)                     │   │
│  └─────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  AnswerAggregator                                       │   │
│  │  - applyDelta(delta)                                    │   │
│  │  - markComplete()                                       │   │
│  │  - getPartialAnswer()                                   │   │
│  │  - fieldStatus 管理                                     │   │
│  └─────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  ErrorPolicy                                            │   │
│  │  - shouldPreservePartial(error)                         │   │
│  │  - toProductStatus(error)                               │   │
│  │  - toNotification(error)                                │   │
│  └─────────────────────────────────────────────────────────┘   │
└───────────────────────────┬─────────────────────────────────────┘
                            │ Port 接口
┌───────────────────────────▼─────────────────────────────────────┐
│  Infrastructure Layer                                          │
│  - AI Provider Adapters (OpenAI/Anthropic/Ollama...)           │
│  - Persistence Adapters                                        │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 关键变化对比

| 方面 | 清理前 | 清理后 |
|------|--------|--------|
| 状态机 | `AiState` (Application) + `AiAnswerState` (Domain，未使用) | 统一使用 `AiAnswerState` |
| 状态管理 | `AiSessionController` 直接操作 state | `AiSessionController` 委托给 `AiAnswerOrchestrator` |
| 流式聚合 | inline 在 executeXxx 文件中 | `AnswerAggregator` 类 |
| 错误策略 | inline 在各处 | `ErrorPolicy` 类 |
| generation 隔离 | 无 | `AiAnswerOrchestrator` 管理 |
| 改动扩散 | 改状态需改 27+ 文件 | 改状态只需改 1-3 个 Domain 文件 |

---

## 3. 核心类型与接口

### 3.1 AiAnswerOrchestrator（状态机管理）

```typescript
// domain/ai/AiAnswerOrchestrator.ts

export class AiAnswerOrchestrator {
  private currentGeneration = 0;
  private state: AiAnswerState = { status: 'idle' };
  private aggregator: AnswerAggregator | null = null;
  private cancelHandler: (() => void) | null = null;
  private listeners = new Set<StateListener>();

  // ========== 状态查询 ==========
  getState(): AiAnswerState;
  getCurrentGeneration(): number;
  isCurrentGeneration(generation: number): boolean;

  // ========== 订阅模式 ==========
  subscribe(listener: StateListener): () => void;
  private notify(): void;

  // ========== 请求生命周期 ==========
  startRequest(question: string, cardId?: string): { generation: number } | null;
  beginStreaming(generation: number): boolean;
  applyStreamDelta(delta: AiAnswerDelta, generation: number): boolean;
  markStreamFallback(reason: string, generation: number): boolean;
  complete(answer: AiAnswer, generation: number): boolean;
  stop(): PartialAnswer | null;
  stopWithPartial(): PartialAnswer | null;
  fail(error: AiError, generation: number): boolean;
  reset(): void;

  // ========== 取消处理 ==========
  setCancelHandler(cancel: () => void, generation: number): void;
  cancel(generation: number): boolean;
}
```

### 3.2 AnswerAggregator（流式数据聚合）

```typescript
// domain/ai/AnswerAggregator.ts

export class AnswerAggregator {
  private state: PartialAnswer;

  constructor();

  // 应用流式增量，返回更新后的 partial
  applyDelta(delta: AiAnswerDelta): PartialAnswer;

  // 标记流式完成
  markComplete(): PartialAnswer;

  // 获取当前 partial
  getPartialAnswer(): PartialAnswer;

  // 是否有有意义的答案（用于 stop 时决策）
  hasMeaningfulAnswer(): boolean;

  // 是否有任何内容（用于 stopWithPartial 决策）
  hasContent(): boolean;
}
```

### 3.3 ErrorPolicy（错误处理策略）

```typescript
// domain/ai/ErrorPolicy.ts

export class ErrorPolicy {
  // 什么错误可以保留 partial answer
  static shouldPreservePartial(error: AiError): boolean;

  // 错误映射到产品状态
  static toProductStatus(error: AiError): InterviewProductStatus;

  // 错误映射到通知
  static toNotification(error: AiError, context: 'interview' | 'replay'): NotificationInput;
}
```

### 3.4 状态机状态（使用已有 Domain 定义）

```typescript
// domain/ai/contracts.ts (已存在，清理后统一使用)

export type AiAnswerState =
  | { status: 'idle' }
  | { status: 'requesting'; generation: number; question: string; cardId?: string }
  | { status: 'streaming'; generation: number; question: string; partialAnswer: PartialAnswer; stream: AiStreamState }
  | { status: 'completed'; generation: number; answer: AiAnswer; performance: AiPerformanceMetrics }
  | { status: 'stopped'; generation: number; answer?: AiAnswer; stream: AiStreamState; performance: AiPerformanceMetrics }
  | { status: 'failed'; generation: number; error: AiError; stream?: AiStreamState };
```

---

## 4. Application 层适配

### 4.1 AiSessionController 改造

`AiSessionController` 保持对外接口不变（兼容性），内部委托给 `AiAnswerOrchestrator`：

```typescript
// application/controllers/AiSessionController.ts (改造后)

export class AiSessionController {
  // 内部使用新的 Domain Orchestrator
  private orchestrator = new AiAnswerOrchestrator();

  // 对外接口保持不变（兼容性）
  public requestAnswer(question: string, cardId?: string): boolean {
    const result = this.orchestrator.startRequest(question, cardId);
    return result !== null;
  }

  public beginGenerating(): boolean {
    const state = this.orchestrator.getState();
    if (state.status !== 'requesting') return false;
    return this.orchestrator.beginStreaming(state.generation);
  }

  public applyStreamDelta(delta: AiAnswerDelta): boolean {
    const state = this.orchestrator.getState();
    if (state.status !== 'streaming') return false;
    return this.orchestrator.applyStreamDelta(delta, state.generation);
  }

  // ... 其他方法同样委托给 orchestrator

  // 新增：订阅状态变化（供 React Hooks 使用）
  public subscribe(listener: (state: AiAnswerState) => void): () => void {
    return this.orchestrator.subscribe(listener);
  }
}
```

### 4.2 Flow 文件改造

Flow 文件（如 `aiFlow.ts`）改造为使用统一依赖：

```typescript
// application/flows/ai/aiFlow.ts (改造后)

type AiFlowDeps = {
  orchestrator: AiAnswerOrchestrator;  // 统一使用 Domain Orchestrator
  // ... 其他依赖
};

export const handleAiRequest = async (
  deps: AiFlowDeps,
  question: string,
  cardId?: string
): Promise<AnswerViewModel | null> => {
  const result = deps.orchestrator.startRequest(question, cardId);
  if (!result) return null;
  const { generation } = result;

  try {
    // ... 调用 provider
    // 使用 orchestrator 方法管理状态
  } catch (error) {
    // 使用 ErrorPolicy 统一处理
    if (ErrorPolicy.shouldPreservePartial(error)) {
      deps.orchestrator.stopWithPartial();
    } else {
      deps.orchestrator.fail(error, generation);
    }
  }
};
```

### 4.3 React Hooks 改造

```typescript
// features/interview/hooks/useAiAnswerState.ts (新建)

export function useAiAnswerState(orchestrator: AiAnswerOrchestrator): AiAnswerState {
  const [state, setState] = useState<AiAnswerState>(orchestrator.getState());

  useEffect(() => {
    return orchestrator.subscribe(setState);
  }, [orchestrator]);

  return state;
}
```

---

## 5. 文件变更清单

### 5.1 新建文件（3个）

| 文件路径 | 说明 |
|---------|------|
| `src/renderer/domain/ai/AiAnswerOrchestrator.ts` | 状态机管理类 |
| `src/renderer/domain/ai/AnswerAggregator.ts` | 流式数据聚合类 |
| `src/renderer/domain/ai/ErrorPolicy.ts` | 错误处理策略类 |

### 5.2 修改文件（27个，分批次）

| 批次 | 文件 | 说明 |
|------|------|------|
| 1 | `AiSessionController.ts` | 内部委托给 Domain Orchestrator |
| 1 | `AiSessionController.test.ts` | 适配新实现 |
| 2 | `aiFlow.ts` | 使用 Domain Orchestrator |
| 2 | `aiFlow.test.ts` | 适配新实现 |
| 2 | `aiFlow.timeout.test.ts` | 适配新实现 |
| 2 | `aiFlow.retry.test.ts` | 适配新实现 |
| 2 | `aiFlow.shortTermMemory.test.ts` | 适配新实现 |
| 2 | `aiFlow.error.test.ts` | 适配新实现 |
| 2 | `aiFlow.fixtures.ts` | 适配新实现 |
| 3 | `executeInterviewAnswerTask.ts` | 使用 AnswerAggregator |
| 3 | `executeInterviewAnswerTask.test.ts` | 适配新实现 |
| 3 | `executeExtractionRequest.ts` | 使用 AnswerAggregator |
| 3 | `executeExtractionRequest.test.ts` | 适配新实现 |
| 3 | `executeTimedAiRequest.ts` | 简化（移除 inline tracking） |
| 4 | `interviewAiCoordinator.ts` | 使用 Domain Orchestrator |
| 4 | `interviewCoordinator.ts` | 状态类型统一 |
| 4 | `publicApi.ts` | 暴露 Orchestrator |
| 5 | `InterviewApplicationService.ts` | 使用新 Hooks |
| 5 | `interviewApplicationWiring.ts` | 注入 Orchestrator |
| 5 | `InterviewViewModelAssembler.ts` | 使用 ErrorPolicy |
| 5 | `InterviewViewModelAssembler.test.ts` | 适配新实现 |
| 6 | `aiStreamFlow.ts` (replay) | 使用 Domain Orchestrator |
| 6 | `replayAiState.ts` | 使用新 Hooks |
| 6 | `useReplayOverlayAiState.ts` | 使用新 Hooks |
| 6 | `replayOverlayActions.ts` | 使用 Domain Orchestrator |
| 6 | `replayOverlayDispatcher.ts` | 使用 Domain Orchestrator |
| 6 | `actionExecutors.ts` | 使用 Domain Orchestrator |
| 7 | `InterviewOverlay.tsx` | 使用新 Hooks |

### 5.3 删除/废弃文件

| 文件 | 说明 |
|------|------|
| `AiState` 类型 | 统一使用 `AiAnswerState` |
| `aiStreamState.ts` 中的逻辑 | 移到 `AnswerAggregator` |

---

## 6. 数据流对比

### 6.1 清理前（分散式）

```
User Action
    │
    ▼
AiFlow
    │
    ├──► executeInterviewAnswerTask ──► inline stream tracking
    │                                      │
    ├──► executeExtractionRequest ─────► inline stream tracking (重复)
    │                                      │
    └──► replayAiService ──────────────► inline stream tracking (重复)
                                              │
                                         AiFacade
```

**问题**：流式跟踪逻辑重复在 3+ 个文件中

### 6.2 清理后（集中式）

```
User Action
    │
    ▼
AiFlow
    │
    ▼
AiAnswerOrchestrator
    │
    ├──► AnswerAggregator ◄── 流式数据统一处理
    │
    ▼
AiFacade
```

**改进**：流式数据统一由 `AnswerAggregator` 处理

---

## 7. 测试策略

### 7.1 Domain 层单元测试（新建）

| 测试文件 | 覆盖场景 |
|---------|---------|
| `AiAnswerOrchestrator.test.ts` | 状态机转换、generation 隔离、订阅模式 |
| `AnswerAggregator.test.ts` | delta 应用、fieldStatus、complete 标记 |
| `ErrorPolicy.test.ts` | 错误保留策略、状态映射、通知生成 |

### 7.2 Application 层测试（修改）

- 更新现有测试以使用新的 Domain 类
- 保持测试场景不变（验证行为一致性）

### 7.3 E2E 测试

- 验证 Interview 完整流程
- 验证 Replay 完整流程
- 验证 Extraction 完整流程

---

## 8. 风险与缓解

| 风险 | 可能性 | 影响 | 缓解措施 |
|------|--------|------|---------|
| 状态机行为变化 | 中 | 高 | 完整保留原有状态转换逻辑，只是换实现位置；完整测试覆盖 |
| 27个文件改动大 | 高 | 中 | 分7批次改动，每批文件一起改+测试，确保绿后再下一批 |
| generation 机制引入新 bug | 中 | 高 | 单元测试覆盖各种并发场景；E2E 测试验证 |
| React 订阅性能问题 | 低 | 中 | 使用单一订阅点，避免重复渲染 |

---

## 9. 验收标准

1. **状态机统一**：`AiState` 类型删除，所有代码使用 `AiAnswerState`
2. **generation 隔离**：新请求自动使旧请求回调失效
3. **流式聚合统一**：`executeXxx` 文件中的 inline stream tracking 移除
4. **错误策略统一**：所有错误处理使用 `ErrorPolicy`
5. **测试通过**：所有 132+ 测试通过（包括新增 Domain 层测试）
6. **改动扩散验证**：改状态相关功能只需改 1-3 个文件（验证：添加一个新状态字段，确认改动文件数 < 5）

---

## 10. 非目标（明确不做）

1. **不改动 Provider 层**：OpenAI/Anthropic/Ollama 适配器保持现状
2. **不改动展示层**：Primitives/DisplayModel 保持现状
3. **不改动业务语义**：提取/问答的业务逻辑保持现状
4. **不引入新功能**：只清理债务，不添加新能力

---

**文档结束**
