# AI 问答统一架构实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现统一的 AI 问答架构，合并 Interview 和 Replay 流程，通过领域驱动设计和端口-适配器模式解决 46+ 文件改动问题。

**Architecture:** 采用分层架构（UI → Application → Domain → Adapter），核心状态机由 AiAnswerOrchestrator 管理，通过 generation-based 隔离防止竞态条件，统一使用 AnswerMapper 进行数据转换。

**Tech Stack:** TypeScript, React, Zod (可选), SQLite

**Spec Reference:** `docs/superpowers/specs/2025-04-04-ai-answer-orchestration-design.md`

---

## 文件结构映射

### 新建文件 (14 个)

```
src/renderer/
├── domain/
│   ├── ai/
│   │   ├── orchestrator.ts         # AiAnswerOrchestrator + AnswerAggregator
│   │   ├── contracts.ts            # AiAnswer, PartialAnswer, AiStreamState, AiError
│   │   └── errorPolicy.ts          # ErrorPolicy 类
│   ├── ports/
│   │   ├── aiProvider.ts           # AiProviderPort, AiProviderAdapterConfig
│   │   ├── persistence.ts          # PersistencePort, CardUpdates
│   │   ├── notification.ts         # NotificationPort
│   │   ├── logger.ts               # LoggerPort
│   │   ├── memory.ts               # MemoryProviderPort, MemoryBlock
│   │   └── config.ts               # ConfigPort
│   └── mappers/
│       └── answer.ts               # AnswerMapper (唯一)
├── application/
│   └── ai/
│       ├── generateAnswer.ts       # GenerateAnswerUseCase
│       ├── stopAnswer.ts           # StopAnswerUseCase
│       ├── resetAnswer.ts          # ResetAnswerUseCase
│       ├── strategies.ts           # CardStrategy, InterviewCardStrategy, ReplayCardStrategy
│       ├── promptBuilder.ts        # PromptBuilder
│       ├── errorMapper.ts          # ErrorMapper
│       └── index.ts                # 导出所有 UseCase
├── infrastructure/
│   ├── ai/
│   │   ├── openai.ts               # OpenAIProviderAdapter
│   │   ├── anthropic.ts            # AnthropicProviderAdapter
│   │   └── ollama.ts               # OllamaProviderAdapter
│   └── persistence/
│       ├── sqlite.ts               # SQLitePersistenceAdapter
│       └── memory.ts               # InMemoryPersistenceAdapter
└── hooks/
    └── useAiAnswerState.ts         # React Hook
```

### 修改文件 (3 个)

```
src/renderer/
├── application/
│   └── mapping/
│       └── InterviewViewModelAssembler.ts  # 移除 toAnswerViewModel，使用 domain/mappers
├── features/replay/
│   └── ai/
│       └── replayAiService.ts              # 简化为适配器
└── application/flows/ai/
    └── aiFlow.ts                           # 迁移到 UseCase
```

### 删除文件 (5 个)

```
src/renderer/
├── application/controllers/
│   └── AiSessionController.ts              # 被 AiAnswerOrchestrator 替代
├── application/flows/ai/
│   └── aiStreamFlow.ts                     # 被 GenerateAnswerUseCase 替代
├── features/replay/stream/
│   └── aiStreamFlow.ts                     # 被 GenerateAnswerUseCase 替代
└── (InterviewViewModelAssembler 中的重复 mapper)
```

---

## 阶段 1: Domain 层基础 (Week 1)

### Task 1: 创建核心类型定义

**Files:**
- Create: `src/renderer/domain/ai/contracts.ts`

**Context:**
这些类型是整个架构的基础，需要首先定义。参考 spec 第 3.1 节。

- [ ] **Step 1: 创建文件并定义 AiAnswer 类型**

```typescript
// Core AI types for domain layer
// 这些类型不依赖任何外部框架

export interface AiAnswer {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  usage?: AiUsage;
  provider?: {
    id: string;
    displayName: string;
  };
  performance?: AiPerformanceMetrics;
}

export interface AiUsage {
  unit: 'token';
  quantity: number;
  inputQuantity?: number;
  outputQuantity?: number;
}

export interface AiPerformanceMetrics {
  totalDurationMs: number;
  firstTokenLatencyMs?: number;
  streamDeltaCount: number;
  streamFallbackOccurred: boolean;
  promptTokens?: number;
}
```

- [ ] **Step 2: 定义 PartialAnswer 和 AiStreamState**

```typescript
export interface PartialAnswer {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  fieldStatus: {
    summary: 'pending' | 'streaming' | 'done';
    keyPoints: 'pending' | 'streaming' | 'done';
    explanation: 'pending' | 'streaming' | 'done';
    reasoning?: 'pending' | 'streaming' | 'done';
  };
}

export interface AiStreamState {
  partialAnswer: PartialAnswer;
  phase: 'streaming' | 'fallback_batch' | 'cancelled_partial' | 'completed';
  fallbackReason?: string;
  deltaCount: number;
  firstDeltaAt?: number;
  lastDeltaAt?: number;
}
```

- [ ] **Step 3: 定义 AiAnswerDelta 和 AiError**

```typescript
export interface AiAnswerDelta {
  summary?: string;
  keyPoints?: string[];
  explanation?: string;
  reasoning?: string;
  fieldStatus?: Partial<PartialAnswer['fieldStatus']>;
}

export interface AiError {
  type: 'timeout' | 'cancelled' | 'provider' | 'network' | 'validation';
  phase?: 'first_token' | 'total';
  reason?: string;
  providerId?: string;
  code?: string;
  message?: string;
  retryable?: boolean;
  field?: string;
}
```

- [ ] **Step 4: 定义 Evidence 和 PromptAssembly 类型**

```typescript
export type Evidence =
  | { kind: 'image'; mime: string; source: 'screenshot' | 'upload' | 'paste'; ref: string }
  | { kind: 'file_text'; mime: string; text: string };

export interface PromptAssembly {
  system: {
    baseInstruction: string;
    interviewContext?: InterviewContext;
    dynamicRules?: string[];
  };
  memory: {
    longTerm?: MemoryBlock[];
    shortTerm?: ShortTermMessage[];
  };
  query: {
    text: string;
    evidence?: Evidence[];
  };
  metadata: {
    source: 'interview' | 'replay';
    timestamp: number;
    memoryStats: {
      longTermCount: number;
      shortTermCount: number;
    };
  };
}

export interface InterviewContext {
  resumeInfo?: string;
  jobDescription?: string;
}

export interface MemoryBlock {
  id: string;
  content: string;
  relevanceScore: number;
  source: 'long_term' | 'short_term';
}

export interface ShortTermMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}
```

- [ ] **Step 5: 定义 GenerateAnswerInput 和 CardUpdates**

```typescript
export interface GenerateAnswerInput {
  question: string;
  cardId?: string;
  evidence?: Evidence[];
  source: 'interview' | 'replay';
}

export interface CardUpdates {
  questionText?: string;
  answerText?: string;
  summary?: string;
  keyPoints?: string[];
  explanation?: string;
  reasoning?: string;
  inputImages?: string[];
  finalTokenUsage?: AiUsage;
  provider?: { id: string; displayName: string };
  metadata?: Record<string, unknown>;
}
```

- [ ] **Step 6: Commit**

```bash
git add src/renderer/domain/ai/contracts.ts
git commit -m "feat(domain): add core AI types (AiAnswer, PartialAnswer, AiStreamState, AiError)" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 2: 实现 AnswerAggregator

**Files:**
- Create: `src/renderer/domain/ai/aggregator.ts`

**Context:**
AnswerAggregator 负责将流式 delta 聚合成 partial answer。这是纯领域逻辑，无外部依赖。

- [ ] **Step 1: 创建测试文件**

Create: `src/renderer/domain/ai/__tests__/aggregator.test.ts`

```typescript
import { AnswerAggregator } from '../aggregator';

describe('AnswerAggregator', () => {
  let aggregator: AnswerAggregator;

  beforeEach(() => {
    aggregator = new AnswerAggregator();
  });

  it('should initialize with empty state', () => {
    const partial = aggregator.getPartialAnswer();
    expect(partial.summary).toBe('');
    expect(partial.keyPoints).toEqual([]);
    expect(partial.explanation).toBe('');
    expect(partial.fieldStatus.summary).toBe('pending');
  });

  it('should apply summary delta', () => {
    aggregator.applyDelta({ summary: 'Test summary' });
    const partial = aggregator.getPartialAnswer();
    expect(partial.summary).toBe('Test summary');
    expect(partial.fieldStatus.summary).toBe('streaming');
  });

  it('should apply keyPoints delta', () => {
    aggregator.applyDelta({ keyPoints: ['Point 1', 'Point 2'] });
    const partial = aggregator.getPartialAnswer();
    expect(partial.keyPoints).toEqual(['Point 1', 'Point 2']);
    expect(partial.fieldStatus.keyPoints).toBe('streaming');
  });

  it('should mark all fields complete', () => {
    aggregator.markComplete();
    const partial = aggregator.getPartialAnswer();
    expect(partial.fieldStatus.summary).toBe('done');
    expect(partial.fieldStatus.keyPoints).toBe('done');
    expect(partial.fieldStatus.explanation).toBe('done');
  });
});
```

- [ ] **Step 2: 运行测试（应失败）**

```bash
npm test -- src/renderer/domain/ai/__tests__/aggregator.test.ts
```
Expected: FAIL - "AnswerAggregator" not found

- [ ] **Step 3: 实现 AnswerAggregator**

```typescript
import { PartialAnswer, AiAnswerDelta } from './contracts';

export class AnswerAggregator {
  private state: PartialAnswer;

  constructor() {
    this.state = {
      summary: '',
      keyPoints: [],
      explanation: '',
      fieldStatus: {
        summary: 'pending',
        keyPoints: 'pending',
        explanation: 'pending',
        reasoning: 'pending',
      },
    };
  }

  applyDelta(delta: AiAnswerDelta): PartialAnswer {
    if (delta.summary !== undefined) {
      this.state.summary = delta.summary;
      this.state.fieldStatus.summary = delta.fieldStatus?.summary ?? 'streaming';
    }
    if (delta.keyPoints !== undefined) {
      this.state.keyPoints = delta.keyPoints;
      this.state.fieldStatus.keyPoints = delta.fieldStatus?.keyPoints ?? 'streaming';
    }
    if (delta.explanation !== undefined) {
      this.state.explanation = delta.explanation;
      this.state.fieldStatus.explanation = delta.fieldStatus?.explanation ?? 'streaming';
    }
    if (delta.reasoning !== undefined) {
      this.state.reasoning = delta.reasoning;
      if (this.state.fieldStatus.reasoning !== undefined) {
        this.state.fieldStatus.reasoning = delta.fieldStatus?.reasoning ?? 'streaming';
      }
    }
    return this.state;
  }

  markComplete(): PartialAnswer {
    this.state.fieldStatus = {
      summary: 'done',
      keyPoints: 'done',
      explanation: 'done',
      reasoning: 'done',
    };
    return this.state;
  }

  getPartialAnswer(): PartialAnswer {
    return this.state;
  }
}
```

- [ ] **Step 4: 运行测试（应通过）**

```bash
npm test -- src/renderer/domain/ai/__tests__/aggregator.test.ts
```
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/domain/ai/aggregator.ts src/renderer/domain/ai/__tests__/aggregator.test.ts
git commit -m "feat(domain): implement AnswerAggregator for stream delta aggregation" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 3: 实现 ErrorPolicy

**Files:**
- Create: `src/renderer/domain/ai/errorPolicy.ts`

- [ ] **Step 1: 创建测试文件**

Create: `src/renderer/domain/ai/__tests__/errorPolicy.test.ts`

```typescript
import { ErrorPolicy } from '../errorPolicy';
import { AiError } from '../contracts';

describe('ErrorPolicy', () => {
  it('should preserve partial on timeout', () => {
    const error: AiError = { type: 'timeout', phase: 'total' };
    expect(ErrorPolicy.canPreservePartial(error)).toBe(true);
  });

  it('should preserve partial on network error', () => {
    const error: AiError = { type: 'network', retryable: true };
    expect(ErrorPolicy.canPreservePartial(error)).toBe(true);
  });

  it('should preserve partial on cancelled', () => {
    const error: AiError = { type: 'cancelled', reason: 'user_interrupt' };
    expect(ErrorPolicy.canPreservePartial(error)).toBe(true);
  });

  it('should NOT preserve partial on provider error', () => {
    const error: AiError = { type: 'provider', providerId: 'openai', code: '500', message: 'Server error' };
    expect(ErrorPolicy.canPreservePartial(error)).toBe(false);
  });

  it('should NOT preserve partial on validation error', () => {
    const error: AiError = { type: 'validation', field: 'summary', message: 'Invalid' };
    expect(ErrorPolicy.canPreservePartial(error)).toBe(false);
  });
});
```

- [ ] **Step 2: 运行测试（应失败）**

```bash
npm test -- src/renderer/domain/ai/__tests__/errorPolicy.test.ts
```
Expected: FAIL

- [ ] **Step 3: 实现 ErrorPolicy**

```typescript
import { AiError } from './contracts';

export class ErrorPolicy {
  static canPreservePartial(error: AiError): boolean {
    switch (error.type) {
      case 'timeout':
      case 'network':
      case 'cancelled':
        return true;
      case 'provider':
      case 'validation':
        return false;
      default:
        return false;
    }
  }
}
```

- [ ] **Step 4: 运行测试（应通过）**

```bash
npm test -- src/renderer/domain/ai/__tests__/errorPolicy.test.ts
```
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/domain/ai/errorPolicy.ts src/renderer/domain/ai/__tests__/errorPolicy.test.ts
git commit -m "feat(domain): implement ErrorPolicy for partial preservation logic" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 4: 实现 AiAnswerOrchestrator

**Files:**
- Create: `src/renderer/domain/ai/orchestrator.ts`

**Context:**
这是最核心的组件，管理状态机和世代号隔离。参考 spec 第 3.6 节。

- [ ] **Step 1: 创建测试文件**

Create: `src/renderer/domain/ai/__tests__/orchestrator.test.ts`

```typescript
import { AiAnswerOrchestrator } from '../orchestrator';

describe('AiAnswerOrchestrator', () => {
  let orchestrator: AiAnswerOrchestrator;

  beforeEach(() => {
    orchestrator = new AiAnswerOrchestrator();
  });

  describe('startRequest', () => {
    it('should start request when idle', () => {
      const result = orchestrator.startRequest('Test question');
      expect(result).not.toBeNull();
      expect(result?.generation).toBe(1);
      expect(orchestrator.getState().status).toBe('requesting');
    });

    it('should reject new request when not idle', () => {
      orchestrator.startRequest('First');
      const result = orchestrator.startRequest('Second');
      expect(result).toBeNull();
    });
  });

  describe('generation isolation', () => {
    it('should increment generation on each request', () => {
      orchestrator.startRequest('Q1');
      orchestrator.reset();
      const result = orchestrator.startRequest('Q2');
      expect(result?.generation).toBe(2);
    });

    it('should reject callbacks with old generation', () => {
      const { generation: gen1 } = orchestrator.startRequest('Q1')!;
      orchestrator.reset();
      const { generation: gen2 } = orchestrator.startRequest('Q2')!;

      orchestrator.beginStreaming(gen2);

      // Old generation callback should be rejected
      expect(orchestrator.applyStreamDelta({ summary: 'test' }, gen1)).toBe(false);
      // Current generation callback should be accepted
      expect(orchestrator.applyStreamDelta({ summary: 'test' }, gen2)).toBe(true);
    });
  });

  describe('state transitions', () => {
    it('should transition idle -> requesting -> streaming', () => {
      const { generation } = orchestrator.startRequest('Q')!;
      expect(orchestrator.getState().status).toBe('requesting');

      orchestrator.beginStreaming(generation);
      expect(orchestrator.getState().status).toBe('streaming');
    });

    it('should transition streaming -> completed', () => {
      const { generation } = orchestrator.startRequest('Q')!;
      orchestrator.beginStreaming(generation);

      const answer = {
        summary: 'Test',
        keyPoints: ['1'],
        explanation: 'Test',
      };
      const performance = {
        totalDurationMs: 1000,
        streamDeltaCount: 5,
        streamFallbackOccurred: false,
      };

      orchestrator.complete(answer, performance);
      expect(orchestrator.getState().status).toBe('completed');
    });

    it('should transition streaming -> stopped with partial', () => {
      const { generation } = orchestrator.startRequest('Q')!;
      orchestrator.beginStreaming(generation);

      // Apply some deltas first
      orchestrator.applyStreamDelta({ summary: 'Partial summary', keyPoints: ['Point'] }, generation);

      const partial = orchestrator.stop();
      expect(partial).not.toBeNull();
      expect(orchestrator.getState().status).toBe('stopped');
    });
  });

  describe('reset', () => {
    it('should reset to idle and clear generation', () => {
      orchestrator.startRequest('Q');
      orchestrator.reset();

      expect(orchestrator.getState().status).toBe('idle');
      expect(orchestrator.getCurrentGeneration()).toBe(0);
    });
  });
});
```

- [ ] **Step 2: 运行测试（应失败）**

```bash
npm test -- src/renderer/domain/ai/__tests__/orchestrator.test.ts
```
Expected: FAIL

- [ ] **Step 3: 实现 AiAnswerOrchestrator 完整版本**

```typescript
import {
  AiAnswerState,
  AiAnswer,
  AiAnswerDelta,
  AiError,
  AiPerformanceMetrics,
  PartialAnswer,
} from './contracts';
import { AnswerAggregator } from './aggregator';

type StateListener = (state: AiAnswerState) => void;
type Unsubscribe = () => void;

// 辅助函数：判断 partial answer 是否有意义
function hasMeaningfulAnswer(partial: PartialAnswer | null): boolean {
  if (!partial) return false;
  return (
    partial.summary.trim().length > 0 &&
    partial.keyPoints.length > 0 &&
    partial.keyPoints.some(kp => kp.trim().length > 0)
  );
}

// 辅助函数：判断是否有任何内容
function hasContent(partial: PartialAnswer | null): boolean {
  if (!partial) return false;
  return (
    partial.summary.trim().length > 0 ||
    partial.keyPoints.length > 0 ||
    partial.explanation.trim().length > 0
  );
}

// Partial 转换为 AiAnswer
function partialToAnswer(partial: PartialAnswer): AiAnswer {
  return {
    summary: partial.summary,
    keyPoints: partial.keyPoints,
    explanation: partial.explanation,
    reasoning: partial.reasoning,
  };
}

export class AiAnswerOrchestrator {
  private currentGeneration = 0;
  private state: AiAnswerState = { status: 'idle' };
  private aggregator: AnswerAggregator | null = null;
  private cancelHandler: (() => void) | null = null;
  private requestStartTime: number | undefined = undefined;
  private streamMetrics = {
    firstDeltaAt: undefined as number | undefined,
    deltaCount: 0,
    fallbackOccurred: false,
    fallbackReason: undefined as string | undefined,
  };
  private listeners = new Map<string, Set<StateListener>>();

  // ========== 状态查询 ==========
  getState(): AiAnswerState {
    return this.state;
  }

  isCurrentGeneration(generation: number): boolean {
    return generation === this.currentGeneration;
  }

  getCurrentGeneration(): number {
    return this.currentGeneration;
  }

  // ========== 订阅管理 ==========
  subscribe(cardId: string, listener: StateListener): Unsubscribe {
    if (!this.listeners.has(cardId)) {
      this.listeners.set(cardId, new Set());
    }
    this.listeners.get(cardId)!.add(listener);
    listener(this.state);

    return () => {
      const cardListeners = this.listeners.get(cardId);
      if (cardListeners) {
        cardListeners.delete(listener);
        if (cardListeners.size === 0) {
          this.listeners.delete(cardId);
        }
      }
    };
  }

  private notify(cardId: string, state: AiAnswerState): void {
    this.listeners.get(cardId)?.forEach(listener => listener(state));
  }

  private notifyAll(reason: string): void {
    this.listeners.forEach((listeners) => {
      listeners.forEach(listener => listener(this.state));
    });
  }

  // ========== 请求生命周期 ==========
  startRequest(question: string): { generation: number } | null {
    if (this.state.status !== 'idle') return null;
    this.currentGeneration += 1;
    this.requestStartTime = Date.now();
    this.aggregator = new AnswerAggregator();
    this.streamMetrics = {
      firstDeltaAt: undefined,
      deltaCount: 0,
      fallbackOccurred: false,
      fallbackReason: undefined,
    };
    this.state = {
      status: 'requesting',
      generation: this.currentGeneration,
      question,
    };
    return { generation: this.currentGeneration };
  }

  beginStreaming(generation: number): boolean {
    if (!this.isCurrentGeneration(generation)) return false;
    if (this.state.status !== 'requesting') return false;
    this.state = {
      status: 'streaming',
      generation: this.state.generation,
      question: this.state.question,
      partialAnswer: this.aggregator!.getPartialAnswer(),
      stream: {
        partialAnswer: this.aggregator!.getPartialAnswer(),
        phase: 'streaming',
        deltaCount: 0,
        firstDeltaAt: undefined,
        lastDeltaAt: undefined,
      },
    };
    return true;
  }

  applyStreamDelta(delta: AiAnswerDelta, generation: number): boolean {
    if (!this.isCurrentGeneration(generation)) return false;
    if (this.state.status !== 'streaming') return false;
    if (!this.aggregator) return false;

    if (this.streamMetrics.deltaCount === 0) {
      this.streamMetrics.firstDeltaAt = Date.now();
    }
    this.streamMetrics.deltaCount++;

    const partial = this.aggregator.applyDelta(delta);
    this.state = {
      ...this.state,
      partialAnswer: partial,
      stream: {
        ...this.state.stream,
        partialAnswer: partial,
        deltaCount: this.streamMetrics.deltaCount,
        firstDeltaAt: this.streamMetrics.firstDeltaAt,
        lastDeltaAt: Date.now(),
      },
    };
    return true;
  }

  markStreamFallback(reason: string, generation: number): boolean {
    if (!this.isCurrentGeneration(generation)) return false;
    if (this.state.status !== 'streaming') return false;
    this.streamMetrics.fallbackOccurred = true;
    this.streamMetrics.fallbackReason = reason;
    this.state = {
      ...this.state,
      stream: {
        ...this.state.stream,
        phase: 'fallback_batch',
        fallbackReason: reason,
      },
    };
    return true;
  }

  complete(answer: AiAnswer, performance: AiPerformanceMetrics, generation: number): boolean {
    if (!this.isCurrentGeneration(generation)) return false;
    if (this.state.status !== 'streaming') return false;
    this.state = {
      status: 'completed',
      generation: this.state.generation,
      answer,
      performance,
    };
    this.cancelHandler = null;
    return true;
  }

  stop(): PartialAnswer | null {
    if (this.state.status !== 'streaming') return null;
    const partial = this.aggregator?.getPartialAnswer();
    if (hasMeaningfulAnswer(partial)) {
      const validPartial = partial as PartialAnswer;
      this.state = {
        status: 'stopped',
        generation: this.state.generation,
        answer: partialToAnswer(validPartial),
        stream: {
          ...this.state.stream,
          partialAnswer: validPartial,
          phase: 'cancelled_partial',
        },
        performance: this.buildPerformanceMetrics(),
      };
      return validPartial;
    }
    this.state = {
      status: 'stopped',
      generation: this.state.generation,
      stream: { ...this.state.stream, phase: 'cancelled_partial' },
      performance: this.buildPerformanceMetrics(),
    };
    return null;
  }

  stopWithPartial(): PartialAnswer | null {
    if (this.state.status !== 'streaming') return null;
    const partial = this.aggregator?.getPartialAnswer();
    if (partial && hasContent(partial)) {
      this.state = {
        status: 'stopped',
        generation: this.state.generation,
        answer: partialToAnswer(partial),
        stream: {
          ...this.state.stream,
          partialAnswer: partial,
          phase: 'cancelled_partial',
        },
        performance: this.buildPerformanceMetrics(),
      };
      return partial;
    }
    this.state = {
      status: 'stopped',
      generation: this.state.generation,
      stream: { ...this.state.stream, phase: 'cancelled_partial' },
      performance: this.buildPerformanceMetrics(),
    };
    return null;
  }

  fail(error: AiError): boolean {
    if (this.state.status !== 'requesting' && this.state.status !== 'streaming') {
      return false;
    }
    this.state = {
      status: 'failed',
      generation: this.state.generation,
      error,
      stream: this.state.status === 'streaming' ? this.state.stream : undefined,
    };
    this.cancelHandler = null;
    return true;
  }

  reset(): void {
    this.currentGeneration = 0;
    this.state = { status: 'idle' };
    this.aggregator = null;
    this.cancelHandler = null;
    this.requestStartTime = undefined;
    this.streamMetrics = {
      firstDeltaAt: undefined,
      deltaCount: 0,
      fallbackOccurred: false,
      fallbackReason: undefined,
    };
    this.notifyAll('reset');
  }

  // ========== 取消处理 ==========
  setCancelHandler(cancel: () => void, generation: number): void {
    if (this.isCurrentGeneration(generation)) {
      this.cancelHandler = cancel;
    }
  }

  getCancelHandler(): (() => void) | null {
    return this.cancelHandler;
  }

  cancel(generation: number): boolean {
    if (!this.isCurrentGeneration(generation)) return false;
    if (this.cancelHandler) {
      this.cancelHandler();
      this.cancelHandler = null;
      return true;
    }
    return false;
  }

  // ========== 指标收集 ==========
  getFirstTokenLatency(): number | undefined {
    return this.streamMetrics.firstDeltaAt !== undefined && this.requestStartTime !== undefined
      ? this.streamMetrics.firstDeltaAt - this.requestStartTime
      : undefined;
  }

  getDeltaCount(): number {
    return this.streamMetrics.deltaCount;
  }

  hasStreamFallback(): boolean {
    return this.streamMetrics.fallbackOccurred;
  }

  getPerformanceMetrics(): AiPerformanceMetrics {
    return this.buildPerformanceMetrics();
  }

  private buildPerformanceMetrics(): AiPerformanceMetrics {
    return {
      totalDurationMs: Date.now() - (this.requestStartTime ?? Date.now()),
      firstTokenLatencyMs: this.getFirstTokenLatency(),
      streamDeltaCount: this.streamMetrics.deltaCount,
      streamFallbackOccurred: this.streamMetrics.fallbackOccurred,
    };
  }
}
```

- [ ] **Step 4: 运行测试（应通过）**

```bash
npm test -- src/renderer/domain/ai/__tests__/orchestrator.test.ts
```
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/domain/ai/orchestrator.ts src/renderer/domain/ai/__tests__/orchestrator.test.ts
git commit -m "feat(domain): implement AiAnswerOrchestrator with generation-based isolation" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 阶段 2: Port 接口定义 (Week 1 后半)

### Task 5: 创建所有 Port 接口

**Files:**
- Create: `src/renderer/domain/ports/aiProvider.ts`
- Create: `src/renderer/domain/ports/persistence.ts`
- Create: `src/renderer/domain/ports/notification.ts`
- Create: `src/renderer/domain/ports/logger.ts`
- Create: `src/renderer/domain/ports/memory.ts`
- Create: `src/renderer/domain/ports/config.ts`

- [ ] **Step 1: 创建 aiProvider.ts**

```typescript
import {
  AiAnswer,
  AiAnswerDelta,
  AiAnswerStreamFallback,
  AiError,
  PromptAssembly,
} from '../ai/contracts';

export interface AiProviderPort {
  generateAnswer(
    prompt: PromptAssembly,
    callbacks: {
      onDelta: (delta: AiAnswerDelta, generation: number) => void;
      onComplete: (answer: AiAnswer, generation: number) => void;
      onError: (error: AiError, generation: number) => void;
      onStreamFallback?: (fallback: AiAnswerStreamFallback, generation: number) => void;
    },
    config: {
      generation: number;
      timeoutMs: {
        firstToken?: number;
        total: number;
      };
      signal?: AbortSignal;
    }
  ): { cancel: () => void };
}

export interface AiProviderAdapterConfig {
  baseURL: string;
  apiKey?: string;
  model?: string;
  transformPrompt?: (prompt: PromptAssembly) => PromptAssembly;
  transformResponse?: (raw: unknown) => AiAnswer;
}
```

- [ ] **Step 2: 创建 persistence.ts**

```typescript
import { AiAnswer, AiPerformanceMetrics, PartialAnswer, CardUpdates } from '../ai/contracts';

export interface PersistencePort {
  saveAnswer(
    cardId: string,
    answer: AiAnswer,
    performance: AiPerformanceMetrics
  ): Promise<void>;

  savePartial(
    cardId: string,
    partial: PartialAnswer,
    performance: AiPerformanceMetrics
  ): Promise<void>;

  updateCard(
    cardId: string,
    updates: CardUpdates
  ): Promise<void>;

  createCard(question: string): Promise<string>;

  loadAnswer(cardId: string): Promise<AiAnswer | null>;
}
```

- [ ] **Step 3: 创建 notification.ts**

```typescript
export interface NotificationInput {
  level: 'info' | 'success' | 'warning' | 'error';
  code: string;
  message: string;
  reason?: string;
  ttlMs?: number;
  dedupeKey?: string;
}

export interface NotificationPort {
  notify(notification: NotificationInput): void;
  notifyError(error: { type: string; message?: string }, context: 'interview' | 'replay'): void;
}
```

- [ ] **Step 4: 创建 logger.ts**

```typescript
export interface LoggerPort {
  debug(event: string, meta: Record<string, unknown>): void;
  info(event: string, meta: Record<string, unknown>): void;
  warn(event: string, meta: Record<string, unknown>): void;
  error(event: string, meta: Record<string, unknown>): void;
}
```

- [ ] **Step 5: 创建 memory.ts**

```typescript
export interface MemoryBlock {
  id: string;
  content: string;
  relevanceScore: number;
  source: 'long_term' | 'short_term';
}

export interface ShortTermMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface MemoryConfig {
  enabled: boolean;
  longTermLimit: number;
  shortTermLimit: number;
}

export interface MemoryProviderPort {
  search(query: string, options?: { limit?: number }): Promise<MemoryBlock[]>;
  loadShortTerm(sessionId: string): Promise<ShortTermMessage[]>;
}
```

- [ ] **Step 6: 创建 config.ts**

```typescript
import { MemoryConfig } from './memory';

export interface ConfigPort {
  getRequestTimeoutMs(): {
    firstToken?: number;
    total: number;
  };
  getMemoryConfig(): MemoryConfig;
  getInterviewContext(): { enabled: boolean; promptContext?: string };
  getMaxConcurrentRequests(): number;
}
```

- [ ] **Step 7: Commit**

```bash
git add src/renderer/domain/ports/
git commit -m "feat(domain): define all Port interfaces (AI Provider, Persistence, Notification, Logger, Memory, Config)" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 阶段 3: Application 层 (Week 2)

### Task 6: 实现 CardStrategy

**Files:**
- Create: `src/renderer/application/ai/strategies.ts`

- [ ] **Step 1: 创建策略文件**

```typescript
import { PersistencePort } from '../../domain/ports/persistence';
import { GenerateAnswerInput } from '../../domain/ai/contracts';

export interface CardStrategy {
  resolveCardId(input: GenerateAnswerInput): Promise<string>;
}

export class InterviewCardStrategy implements CardStrategy {
  constructor(private persistence: PersistencePort) {}

  async resolveCardId(input: GenerateAnswerInput): Promise<string> {
    return this.persistence.createCard(input.question);
  }
}

export class ReplayCardStrategy implements CardStrategy {
  async resolveCardId(input: GenerateAnswerInput): Promise<string> {
    if (!input.cardId) {
      throw new Error('Replay requires cardId');
    }
    return input.cardId;
  }
}
```

- [ ] **Step 2: 创建测试**

Create: `src/renderer/application/ai/__tests__/strategies.test.ts`

```typescript
import { InterviewCardStrategy, ReplayCardStrategy } from '../strategies';
import { PersistencePort } from '../../../domain/ports/persistence';

describe('Card Strategies', () => {
  const mockPersistence: PersistencePort = {
    createCard: jest.fn().mockResolvedValue('card-123'),
    saveAnswer: jest.fn(),
    savePartial: jest.fn(),
    updateCard: jest.fn(),
    loadAnswer: jest.fn(),
  };

  describe('InterviewCardStrategy', () => {
    it('should create new card', async () => {
      const strategy = new InterviewCardStrategy(mockPersistence);
      const cardId = await strategy.resolveCardId({
        question: 'Test',
        source: 'interview',
      });
      expect(cardId).toBe('card-123');
      expect(mockPersistence.createCard).toHaveBeenCalledWith('Test');
    });
  });

  describe('ReplayCardStrategy', () => {
    it('should use existing cardId', async () => {
      const strategy = new ReplayCardStrategy();
      const cardId = await strategy.resolveCardId({
        question: 'Test',
        cardId: 'existing-123',
        source: 'replay',
      });
      expect(cardId).toBe('existing-123');
    });

    it('should throw if cardId missing', async () => {
      const strategy = new ReplayCardStrategy();
      await expect(
        strategy.resolveCardId({ question: 'Test', source: 'replay' })
      ).rejects.toThrow('Replay requires cardId');
    });
  });
});
```

- [ ] **Step 3: 运行测试并 Commit**

```bash
npm test -- src/renderer/application/ai/__tests__/strategies.test.ts
git add src/renderer/application/ai/strategies.ts src/renderer/application/ai/__tests__/strategies.test.ts
git commit -m "feat(application): implement Interview and Replay card strategies" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 7: 实现 PromptBuilder

**Files:**
- Create: `src/renderer/application/ai/promptBuilder.ts`

- [ ] **Step 1: 实现 PromptBuilder**

```typescript
import {
  PromptAssembly,
  GenerateAnswerInput,
  MemoryBlock,
  ShortTermMessage,
} from '../../domain/ai/contracts';
import { MemoryProviderPort } from '../../domain/ports/memory';
import { ConfigPort } from '../../domain/ports/config';

interface PromptBuildConfig {
  question: string;
  evidence?: GenerateAnswerInput['evidence'];
  memoryConfig: { enabled: boolean; longTermLimit: number; shortTermLimit: number };
  interviewContext: { enabled: boolean; promptContext?: string };
  source: 'interview' | 'replay';
}

export class PromptBuilder {
  constructor(
    private memoryProvider: MemoryProviderPort,
    private config: ConfigPort
  ) {}

  async build(config: PromptBuildConfig): Promise<PromptAssembly> {
    const [longTerm, shortTerm] = await Promise.all([
      config.memoryConfig.enabled
        ? this.memoryProvider.search(config.question, { limit: config.memoryConfig.longTermLimit })
        : Promise.resolve([]),
      config.memoryConfig.enabled
        ? this.memoryProvider.loadShortTerm('current-session') // TODO: use real session ID
        : Promise.resolve([]),
    ]);

    return {
      system: {
        baseInstruction: await this.loadBaseInstruction(),
        interviewContext: config.interviewContext.enabled
          ? { resumeInfo: config.interviewContext.promptContext }
          : undefined,
      },
      memory: { longTerm, shortTerm },
      query: {
        text: config.question,
        evidence: config.evidence,
      },
      metadata: {
        source: config.source,
        timestamp: Date.now(),
        memoryStats: {
          longTermCount: longTerm.length,
          shortTermCount: shortTerm.length,
        },
      },
    };
  }

  private async loadBaseInstruction(): Promise<string> {
    // TODO: Load from config or file
    return 'You are an AI interview assistant...';
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/application/ai/promptBuilder.ts
git commit -m "feat(application): implement PromptBuilder for assembling prompts" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 8: 实现 ErrorMapper

**Files:**
- Create: `src/renderer/application/ai/errorMapper.ts`

- [ ] **Step 1: 实现 ErrorMapper**

```typescript
import { AiError } from '../../domain/ai/contracts';
import { NotificationInput } from '../../domain/ports/notification';

export type InterviewProductStatus =
  | 'idle'
  | 'awaiting_ai'
  | 'generated'
  | 'ai_timeout'
  | 'retryable_error'
  | 'provider_error'
  | 'unknown_error';

export class ErrorMapper {
  toProductStatus(error: AiError): InterviewProductStatus {
    switch (error.type) {
      case 'timeout':
        return 'ai_timeout';
      case 'cancelled':
        return 'idle';
      case 'network':
        return 'retryable_error';
      case 'provider':
        return 'provider_error';
      case 'validation':
        return 'provider_error';
      default:
        return 'unknown_error';
    }
  }

  toNotification(error: AiError): NotificationInput {
    switch (error.type) {
      case 'timeout':
        return {
          level: 'warning',
          code: 'ai_timeout',
          message: '请求超时，已保留部分内容',
          ttlMs: 5000,
        };
      case 'network':
        return {
          level: 'error',
          code: 'ai_network_error',
          message: '网络错误，请检查连接',
          ttlMs: 5000,
        };
      case 'cancelled':
        return {
          level: 'info',
          code: 'ai_cancelled',
          message: '请求已取消',
          ttlMs: 3000,
        };
      case 'provider':
        return {
          level: 'error',
          code: 'ai_provider_error',
          message: `AI 服务错误: ${error.message}`,
          ttlMs: 5000,
        };
      case 'validation':
        return {
          level: 'error',
          code: 'ai_validation_error',
          message: '响应格式无效',
          ttlMs: 5000,
        };
      default:
        return {
          level: 'error',
          code: 'ai_unknown_error',
          message: '未知错误',
          ttlMs: 5000,
        };
    }
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/application/ai/errorMapper.ts
git commit -m "feat(application): implement ErrorMapper for error translation" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 9: 实现 GenerateAnswerUseCase

**Files:**
- Create: `src/renderer/application/ai/generateAnswer.ts`

**Context:**
这是最重要的 UseCase，整合所有组件。参考 spec 第 5.1 节。

- [ ] **Step 1: 实现 UseCase**

```typescript
import { AiAnswerOrchestrator } from '../../domain/ai/orchestrator';
import { ErrorPolicy } from '../../domain/ai/errorPolicy';
import {
  AiAnswer,
  AiError,
  GenerateAnswerInput,
  AiPerformanceMetrics,
} from '../../domain/ai/contracts';
import { AiProviderPort } from '../../domain/ports/aiProvider';
import { PersistencePort } from '../../domain/ports/persistence';
import { NotificationPort } from '../../domain/ports/notification';
import { LoggerPort } from '../../domain/ports/logger';
import { ConfigPort } from '../../domain/ports/config';
import { MemoryProviderPort } from '../../domain/ports/memory';
import { PromptBuilder } from './promptBuilder';
import { CardStrategy } from './strategies';
import { ErrorMapper } from './errorMapper';

export class GenerateAnswerUseCase {
  constructor(
    private orchestrator: AiAnswerOrchestrator,
    private provider: AiProviderPort,
    private persistence: PersistencePort,
    private notifier: NotificationPort,
    private logger: LoggerPort,
    private config: ConfigPort,
    private promptBuilder: PromptBuilder,
    private cardStrategy: CardStrategy,
    private errorMapper: ErrorMapper
  ) {}

  async execute(input: GenerateAnswerInput): Promise<void> {
    // 1. 解析卡片策略
    const cardId = await this.cardStrategy.resolveCardId(input);

    // 2. 启动状态机
    const result = this.orchestrator.startRequest(input.question);
    if (!result) {
      this.logger.warn('request.rejected', { reason: 'state_not_idle' });
      throw new AiRequestRejectedError('state_not_idle');
    }
    const { generation } = result;
    const requestStart = Date.now();

    this.logger.info('ai.request.start', { cardId, generation });

    try {
      // 3. 组装 Prompt
      const prompt = await this.promptBuilder.build({
        question: input.question,
        evidence: input.evidence,
        memoryConfig: this.config.getMemoryConfig(),
        interviewContext: this.config.getInterviewContext(),
        source: input.source,
      });

      // 4. 调用 AI Provider
      const { cancel } = this.provider.generateAnswer(
        prompt,
        {
          onDelta: (delta, gen) => {
            if (!this.orchestrator.isCurrentGeneration(gen)) return;
            this.orchestrator.applyStreamDelta(delta, gen);
          },
          onComplete: async (answer, gen) => {
            if (!this.orchestrator.isCurrentGeneration(gen)) return;

            const performance = this.buildMetrics(requestStart);
            this.orchestrator.complete(answer, performance, gen);
            await this.persistence.saveAnswer(cardId, answer, performance);

            this.logger.info('ai.request.end', {
              cardId,
              generation,
              ...performance,
            });
          },
          onError: (error, gen) => {
            if (!this.orchestrator.isCurrentGeneration(gen)) return;
            this.handleError(error, cardId, generation);
          },
          onStreamFallback: (fallback, gen) => {
            if (!this.orchestrator.isCurrentGeneration(gen)) return;
            this.orchestrator.markStreamFallback(fallback.reason, gen);
            this.notifier.notify({
              level: 'warning',
              code: 'ai_stream_fallback',
              message: '流式响应不稳定，已自动切换稳定模式。',
              ttlMs: 4000,
              dedupeKey: 'ai:stream_fallback',
            });
          },
        },
        {
          generation,
          timeoutMs: this.config.getRequestTimeoutMs(),
        }
      );

      this.orchestrator.setCancelHandler(cancel, generation);
    } catch (error) {
      if (this.isAiError(error)) {
        this.handleError(error, cardId, generation);
      } else {
        this.logger.error('unexpected_error', { error, cardId, generation });
        throw error;
      }
    }
  }

  private isAiError(error: unknown): error is AiError {
    return (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      ['timeout', 'cancelled', 'provider', 'network', 'validation'].includes(
        (error as AiError).type
      )
    );
  }

  private handleError(error: AiError, cardId: string, generation: number): void {
    // Domain 层决定是否保留 partial
    if (ErrorPolicy.canPreservePartial(error)) {
      const partial = this.orchestrator.stopWithPartial();
      if (partial) {
        const performance = this.orchestrator.getPerformanceMetrics();
        this.persistence.savePartial(cardId, partial, performance);
      }
    } else {
      this.orchestrator.fail(error);
    }

    const notification = this.errorMapper.toNotification(error);
    this.notifier.notify(notification);
    this.logger.error('ai.request.error', { error, generation });
  }

  private buildMetrics(startTime: number): AiPerformanceMetrics {
    return {
      totalDurationMs: Date.now() - startTime,
      firstTokenLatencyMs: this.orchestrator.getFirstTokenLatency(),
      streamDeltaCount: this.orchestrator.getDeltaCount(),
      streamFallbackOccurred: this.orchestrator.hasStreamFallback(),
    };
  }
}

export class AiRequestRejectedError extends Error {
  constructor(public readonly reason: string) {
    super(`AI request rejected: ${reason}`);
    this.name = 'AiRequestRejectedError';
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/application/ai/generateAnswer.ts
git commit -m "feat(application): implement GenerateAnswerUseCase with full error handling" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 10: 实现 StopAnswerUseCase 和 ResetAnswerUseCase

**Files:**
- Create: `src/renderer/application/ai/stopAnswer.ts`
- Create: `src/renderer/application/ai/resetAnswer.ts`

- [ ] **Step 1: 实现 StopAnswerUseCase**

```typescript
import { AiAnswerOrchestrator } from '../../domain/ai/orchestrator';
import { PersistencePort } from '../../domain/ports/persistence';
import { LoggerPort } from '../../domain/ports/logger';

export class StopAnswerUseCase {
  constructor(
    private orchestrator: AiAnswerOrchestrator,
    private persistence: PersistencePort,
    private logger: LoggerPort,
    private cardId: string
  ) {}

  execute(): void {
    // 1. 获取 cancel handler 并调用
    const generation = this.orchestrator.getCurrentGeneration();
    this.orchestrator.cancel(generation);

    // 2. 停止并尝试保留 partial
    const partial = this.orchestrator.stop();

    // 3. 如果有 partial，持久化
    if (partial) {
      const performance = this.orchestrator.getPerformanceMetrics();
      this.persistence.savePartial(this.cardId, partial, performance);
      this.logger.info('ai.request.stopped.partial', { cardId: this.cardId });
    } else {
      this.logger.info('ai.request.stopped.empty', { cardId: this.cardId });
    }
  }
}
```

- [ ] **Step 2: 实现 ResetAnswerUseCase**

```typescript
import { AiAnswerOrchestrator } from '../../domain/ai/orchestrator';

export class ResetAnswerUseCase {
  constructor(private orchestrator: AiAnswerOrchestrator) {}

  execute(): void {
    this.orchestrator.reset();
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/ai/stopAnswer.ts src/renderer/application/ai/resetAnswer.ts
git commit -m "feat(application): implement StopAnswerUseCase and ResetAnswerUseCase" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 11: 创建 Application 层导出

**Files:**
- Create: `src/renderer/application/ai/index.ts`

- [ ] **Step 1: 创建 index.ts**

```typescript
export { GenerateAnswerUseCase, AiRequestRejectedError } from './generateAnswer';
export { StopAnswerUseCase } from './stopAnswer';
export { ResetAnswerUseCase } from './resetAnswer';
export { CardStrategy, InterviewCardStrategy, ReplayCardStrategy } from './strategies';
export { PromptBuilder } from './promptBuilder';
export { ErrorMapper, InterviewProductStatus } from './errorMapper';
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/application/ai/index.ts
git commit -m "chore(application): add ai module exports" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 阶段 4: Infrastructure 层 (Week 3)

### Task 12: 实现 Persistence Adapters

**Files:**
- Create: `src/renderer/infrastructure/persistence/sqlite.ts`
- Create: `src/renderer/infrastructure/persistence/memory.ts`

- [ ] **Step 1: 实现 SQLitePersistenceAdapter**

```typescript
import { PersistencePort } from '../../../domain/ports/persistence';
import {
  AiAnswer,
  AiPerformanceMetrics,
  PartialAnswer,
  CardUpdates,
} from '../../../domain/ai/contracts';

export class SQLitePersistenceAdapter implements PersistencePort {
  constructor(private db: Database) {} // TODO: Use actual DB type

  async saveAnswer(
    cardId: string,
    answer: AiAnswer,
    performance: AiPerformanceMetrics
  ): Promise<void> {
    // TODO: Implement using existing SQLite repository
    // Reference: src/renderer/application/cards/InterviewCardRepository
  }

  async savePartial(
    cardId: string,
    partial: PartialAnswer,
    performance: AiPerformanceMetrics
  ): Promise<void> {
    // TODO: Implement
  }

  async updateCard(cardId: string, updates: CardUpdates): Promise<void> {
    // TODO: Implement
  }

  async createCard(question: string): Promise<string> {
    // TODO: Implement
    return `card-${Date.now()}`;
  }

  async loadAnswer(cardId: string): Promise<AiAnswer | null> {
    // TODO: Implement
    return null;
  }
}
```

- [ ] **Step 2: 实现 InMemoryPersistenceAdapter (用于测试)**

```typescript
import { PersistencePort } from '../../../domain/ports/persistence';
import {
  AiAnswer,
  AiPerformanceMetrics,
  PartialAnswer,
  CardUpdates,
} from '../../../domain/ai/contracts';

export class InMemoryPersistenceAdapter implements PersistencePort {
  private answers = new Map<string, { answer: AiAnswer; performance: AiPerformanceMetrics }>();
  private cards = new Map<string, { question: string; updates?: CardUpdates }>();

  async saveAnswer(
    cardId: string,
    answer: AiAnswer,
    performance: AiPerformanceMetrics
  ): Promise<void> {
    this.answers.set(cardId, { answer, performance });
  }

  async savePartial(
    cardId: string,
    partial: PartialAnswer,
    performance: AiPerformanceMetrics
  ): Promise<void> {
    // Store partial as answer for simplicity
    this.answers.set(cardId, {
      answer: {
        summary: partial.summary,
        keyPoints: partial.keyPoints,
        explanation: partial.explanation,
        reasoning: partial.reasoning,
      },
      performance,
    });
  }

  async updateCard(cardId: string, updates: CardUpdates): Promise<void> {
    const existing = this.cards.get(cardId);
    if (existing) {
      existing.updates = { ...existing.updates, ...updates };
    }
  }

  async createCard(question: string): Promise<string> {
    const cardId = `card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.cards.set(cardId, { question });
    return cardId;
  }

  async loadAnswer(cardId: string): Promise<AiAnswer | null> {
    return this.answers.get(cardId)?.answer ?? null;
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/infrastructure/persistence/
git commit -m "feat(infrastructure): implement SQLite and InMemory persistence adapters" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 13: 实现 AI Provider Adapters

**Files:**
- Create: `src/renderer/infrastructure/ai/openai.ts`
- Create: `src/renderer/infrastructure/ai/anthropic.ts`
- Create: `src/renderer/infrastructure/ai/ollama.ts`

- [ ] **Step 1: 实现 OpenAIAdapter**

```typescript
import { AiProviderPort, AiProviderAdapterConfig } from '../../../domain/ports/aiProvider';
import { PromptAssembly, AiAnswer } from '../../../domain/ai/contracts';

export class OpenAIAdapter implements AiProviderPort {
  constructor(private config: AiProviderAdapterConfig) {}

  generateAnswer(
    prompt: PromptAssembly,
    callbacks: {
      onDelta: (delta: any, generation: number) => void;
      onComplete: (answer: AiAnswer, generation: number) => void;
      onError: (error: any, generation: number) => void;
      onStreamFallback?: (fallback: any, generation: number) => void;
    },
    config: { generation: number; timeoutMs: { firstToken?: number; total: number }; signal?: AbortSignal }
  ): { cancel: () => void } {
    // TODO: Implement OpenAI integration
    // Reference: src/preload/ai/openai/

    const abortController = new AbortController();

    // Placeholder implementation
    const cancel = () => {
      abortController.abort();
    };

    // TODO: Actual implementation
    console.log('OpenAI generate called', { prompt, config });

    return { cancel };
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/infrastructure/ai/
git commit -m "feat(infrastructure): add AI provider adapter stubs (OpenAI, Anthropic, Ollama)" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 阶段 5: Mapper 和 React 集成 (Week 4)

### Task 14: 实现 AnswerMapper

**Files:**
- Create: `src/renderer/domain/mappers/answer.ts`

**Context:**
这是唯一的 mapper，所有 ViewModel 转换都经过这里。

- [ ] **Step 1: 实现 AnswerMapper**

```typescript
import { AiAnswer } from '../ai/contracts';

export interface AnswerViewModel {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  usage?: {
    input: number;
    output: number;
    total: number;
  };
  provider?: {
    id: string;
    displayName: string;
  };
  performance?: {
    firstTokenLatencyMs?: number;
    totalDurationMs: number;
    streamDeltaCount: number;
    streamFallbackOccurred: boolean;
  };
}

export const AnswerMapper = {
  toViewModel(answer: AiAnswer): AnswerViewModel {
    return {
      summary: answer.summary,
      keyPoints: answer.keyPoints,
      explanation: answer.explanation,
      reasoning: answer.reasoning,
      usage: answer.usage
        ? {
            input: answer.usage.inputQuantity ?? 0,
            output: answer.usage.outputQuantity ?? 0,
            total: answer.usage.quantity ?? 0,
          }
        : undefined,
      provider: answer.provider,
      performance: answer.performance
        ? {
            firstTokenLatencyMs: answer.performance.firstTokenLatencyMs,
            totalDurationMs: answer.performance.totalDurationMs,
            streamDeltaCount: answer.performance.streamDeltaCount,
            streamFallbackOccurred: answer.performance.streamFallbackOccurred,
          }
        : undefined,
    } satisfies AnswerViewModel;
  },
};
```

- [ ] **Step 2: 创建测试**

Create: `src/renderer/domain/mappers/__tests__/answer.test.ts`

```typescript
import { AnswerMapper } from '../answer';
import { AiAnswer } from '../../ai/contracts';

describe('AnswerMapper', () => {
  it('should map AiAnswer to AnswerViewModel', () => {
    const aiAnswer: AiAnswer = {
      summary: 'Test summary',
      keyPoints: ['Point 1', 'Point 2'],
      explanation: 'Test explanation',
      reasoning: 'Test reasoning',
      usage: {
        unit: 'token',
        quantity: 100,
        inputQuantity: 50,
        outputQuantity: 50,
      },
      provider: {
        id: 'openai',
        displayName: 'OpenAI',
      },
    };

    const viewModel = AnswerMapper.toViewModel(aiAnswer);

    expect(viewModel.summary).toBe('Test summary');
    expect(viewModel.keyPoints).toEqual(['Point 1', 'Point 2']);
    expect(viewModel.usage).toEqual({
      input: 50,
      output: 50,
      total: 100,
    });
    expect(viewModel.provider).toEqual({
      id: 'openai',
      displayName: 'OpenAI',
    });
  });

  it('should handle missing optional fields', () => {
    const aiAnswer: AiAnswer = {
      summary: 'Test',
      keyPoints: [],
      explanation: 'Test',
    };

    const viewModel = AnswerMapper.toViewModel(aiAnswer);

    expect(viewModel.usage).toBeUndefined();
    expect(viewModel.provider).toBeUndefined();
    expect(viewModel.performance).toBeUndefined();
  });
});
```

- [ ] **Step 3: 运行测试并 Commit**

```bash
npm test -- src/renderer/domain/mappers/__tests__/answer.test.ts
git add src/renderer/domain/mappers/answer.ts src/renderer/domain/mappers/__tests__/answer.test.ts
git commit -m "feat(domain): implement AnswerMapper - the single source of truth for view model conversion" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 15: 实现 useAiAnswerState Hook

**Files:**
- Create: `src/renderer/hooks/useAiAnswerState.ts`

- [ ] **Step 1: 实现 Hook**

```typescript
import { useState, useEffect } from 'react';
import { AiAnswerOrchestrator } from '../domain/ai/orchestrator';
import { AiAnswerState } from '../domain/ai/contracts';

export function useAiAnswerState(
  orchestrator: AiAnswerOrchestrator,
  cardId: string
): AiAnswerState {
  const [state, setState] = useState<AiAnswerState>({ status: 'idle' });

  useEffect(() => {
    const unsubscribe = orchestrator.subscribe(cardId, (newState) => {
      setState(newState);
    });
    return unsubscribe;
  }, [orchestrator, cardId]);

  return state;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/hooks/useAiAnswerState.ts
git commit -m "feat(hooks): implement useAiAnswerState for React integration" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 阶段 6: 迁移和清理 (Week 5)

### Task 16: 修改现有文件使用新架构

**Files:**
- Modify: `src/renderer/application/mapping/InterviewViewModelAssembler.ts`
- Modify: `src/renderer/features/replay/ai/replayAiService.ts`

- [ ] **Step 1: 修改 InterviewViewModelAssembler**

```typescript
// Remove the duplicate toAnswerViewModel implementation
// Import from domain/mappers instead

import { AnswerMapper } from '../../../domain/mappers/answer';

export class InterviewViewModelAssembler {
  // ... other methods ...

  public toAnswerViewModel(answer: AiAnswer): AnswerViewModel {
    // Delegate to the unified mapper
    return AnswerMapper.toViewModel(answer);
  }
}
```

- [ ] **Step 2: 修改 replayAiService**

```typescript
// Simplify to only provider-specific logic
// Remove toAnswerViewModel, use AnswerMapper instead

import { AnswerMapper } from '../../../../domain/mappers/answer';
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/mapping/InterviewViewModelAssembler.ts
git add src/renderer/features/replay/ai/replayAiService.ts
git commit -m "refactor: migrate existing code to use unified AnswerMapper" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 阶段 7: 删除旧代码 (Week 6)

### Task 17: 删除废弃文件

**Files:**
- Delete: `src/renderer/application/controllers/AiSessionController.ts`
- Delete: `src/renderer/application/flows/ai/aiStreamFlow.ts`
- Delete: `src/renderer/features/replay/stream/aiStreamFlow.ts`

- [ ] **Step 1: 删除文件**

```bash
git rm src/renderer/application/controllers/AiSessionController.ts
git rm src/renderer/application/flows/ai/aiStreamFlow.ts
# Note: Only delete replay/aiStreamFlow.ts if it exists separately
git commit -m "chore: remove deprecated AiSessionController and aiStreamFlow" -m "Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 成功标准验证

实施完成后，运行以下验证：

```bash
# 1. 所有测试通过
npm test -- --coverage

# 2. 类型检查通过
npm run type-check

# 3. 代码质量检查
npm run lint

# 4. 构建成功
npm run build
```

**成功指标：**
- [ ] Domain 层单元测试覆盖率 > 90%
- [ ] UseCase 层单元测试覆盖率 > 80%
- [ ] 无重复 mapper 逻辑
- [ ] 添加新字段只需修改 < 10 个文件
- [ ] Interview 和 Replay 流程均正常工作

---

**计划文档结束**
