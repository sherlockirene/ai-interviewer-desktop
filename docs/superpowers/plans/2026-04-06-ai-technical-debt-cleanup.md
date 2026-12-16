# AI技术债务清理实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 清理 Domain/Application 层不一致的技术债务，统一状态机、流式聚合、错误处理到 Domain 层，使后续改动只需修改1-3个文件而非27+个

**Architecture:** 新建 `AiAnswerOrchestrator`、`AnswerAggregator`、`ErrorPolicy` 三个 Domain 类，改造 `AiSessionController` 内部委托给新 Domain 类，批量替换27个调用点使用新 Domain API

**Tech Stack:** TypeScript, React, Vitest

**Spec Reference:** `docs/superpowers/specs/2026-04-05-ai-technical-debt-cleanup-design.md`

---

## 文件结构总览

### 新建文件（3个）
| 文件 | 职责 |
|------|------|
| `src/renderer/domain/ai/AiAnswerOrchestrator.ts` | 状态机管理，generation隔离 |
| `src/renderer/domain/ai/AnswerAggregator.ts` | 流式数据聚合 |
| `src/renderer/domain/ai/ErrorPolicy.ts` | 错误处理策略 |

### 修改文件（27个，分7批）
| 批次 | 文件数 | 说明 |
|------|--------|------|
| 1 | 2 | `AiSessionController` 改造 + 测试 |
| 2 | 7 | `aiFlow.ts` + 相关测试 |
| 3 | 5 | executeXxx 文件 + 测试 |
| 4 | 4 | coordinator 相关 |
| 5 | 5 | Application Service + ViewModel |
| 6 | 7 | Replay 相关 |
| 7 | 1 | UI 组件 |

## 预检查任务：验证 contracts.ts 类型

在开始前，先验证 Domain contracts 中已有所需类型：

- [ ] **Step 0: 验证 AiPerformanceMetrics 和 PartialAnswer 类型存在**

```bash
grep -n "AiPerformanceMetrics\|PartialAnswer" src/renderer/domain/ai/contracts.ts | head -10
```

Expected: 应看到类型定义，包括 `fieldStatus` 字段

如果类型缺失，先更新 contracts.ts：

```typescript
// src/renderer/domain/ai/contracts.ts 确保有以下类型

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

export interface AiPerformanceMetrics {
  totalDurationMs: number;
  firstTokenLatencyMs?: number;
  streamDeltaCount: number;
  streamFallbackOccurred: boolean;
  promptTokens?: number;
}
```

---

### Task 1: AnswerAggregator 类

**Files:**
- Create: `src/renderer/domain/ai/AnswerAggregator.ts`
- Test: `src/renderer/domain/ai/__tests__/AnswerAggregator.test.ts`

- [ ] **Step 1: 写测试 - 构造函数初始状态**

```typescript
import { describe, it, expect } from 'vitest';
import { AnswerAggregator } from '../AnswerAggregator';

describe('AnswerAggregator', () => {
  it('should initialize with empty partial answer', () => {
    const aggregator = new AnswerAggregator();
    const partial = aggregator.getPartialAnswer();
    
    expect(partial.summary).toBe('');
    expect(partial.keyPoints).toEqual([]);
    expect(partial.explanation).toBe('');
    expect(partial.fieldStatus.summary).toBe('pending');
    expect(partial.fieldStatus.keyPoints).toBe('pending');
    expect(partial.fieldStatus.explanation).toBe('pending');
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
cd ai-interviewer && pnpm test src/renderer/domain/ai/__tests__/AnswerAggregator.test.ts --run
```
Expected: FAIL - "AnswerAggregator not defined"

- [ ] **Step 3: 实现 AnswerAggregator 构造函数**

```typescript
// src/renderer/domain/ai/AnswerAggregator.ts
import type { PartialAnswer, AiAnswerDelta } from './contracts';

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
      },
    };
  }

  getPartialAnswer(): PartialAnswer {
    return this.state;
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm test src/renderer/domain/ai/__tests__/AnswerAggregator.test.ts --run
```
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/renderer/domain/ai/AnswerAggregator.ts src/renderer/domain/ai/__tests__/AnswerAggregator.test.ts
git commit -m "feat(domain): add AnswerAggregator with initial state"
```

- [ ] **Step 6: 写测试 - applyDelta 方法**

```typescript
it('should apply delta to partial answer', () => {
  const aggregator = new AnswerAggregator();
  
  aggregator.applyDelta({
    summary: 'Test summary',
    fieldStatus: { summary: 'streaming' }
  });
  
  const partial = aggregator.getPartialAnswer();
  expect(partial.summary).toBe('Test summary');
  expect(partial.fieldStatus.summary).toBe('streaming');
});

it('should accumulate keyPoints from delta', () => {
  const aggregator = new AnswerAggregator();
  
  aggregator.applyDelta({
    keyPoints: ['Point 1', 'Point 2'],
    fieldStatus: { keyPoints: 'streaming' }
  });
  
  const partial = aggregator.getPartialAnswer();
  expect(partial.keyPoints).toEqual(['Point 1', 'Point 2']);
});
```

- [ ] **Step 7: 运行测试验证失败**

```bash
pnpm test src/renderer/domain/ai/__tests__/AnswerAggregator.test.ts --run
```
Expected: FAIL - "applyDelta not defined"

- [ ] **Step 8: 实现 applyDelta 方法**

```typescript
// 添加到 AnswerAggregator.ts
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
    this.state.fieldStatus.reasoning = delta.fieldStatus?.reasoning ?? 'streaming';
  }
  return this.state;
}
```

- [ ] **Step 9: 运行测试验证通过**

```bash
pnpm test src/renderer/domain/ai/__tests__/AnswerAggregator.test.ts --run
```
Expected: PASS

- [ ] **Step 10: 提交**

```bash
git add src/renderer/domain/ai/AnswerAggregator.ts src/renderer/domain/ai/__tests__/AnswerAggregator.test.ts
git commit -m "feat(domain): add AnswerAggregator.applyDelta method"
```

- [ ] **Step 11: 写测试 - hasMeaningfulAnswer 和 markComplete**

```typescript
it('should return false for empty partial', () => {
  const aggregator = new AnswerAggregator();
  expect(aggregator.hasMeaningfulAnswer()).toBe(false);
});

it('should return true when summary and keyPoints present', () => {
  const aggregator = new AnswerAggregator();
  aggregator.applyDelta({
    summary: 'Summary',
    keyPoints: ['Point'],
    fieldStatus: { summary: 'streaming', keyPoints: 'streaming' }
  });
  expect(aggregator.hasMeaningfulAnswer()).toBe(true);
});

it('should mark all fields as done on complete', () => {
  const aggregator = new AnswerAggregator();
  aggregator.applyDelta({
    summary: 'Summary',
    keyPoints: ['Point'],
    fieldStatus: { summary: 'streaming', keyPoints: 'streaming' }
  });
  
  aggregator.markComplete();
  
  const partial = aggregator.getPartialAnswer();
  expect(partial.fieldStatus.summary).toBe('done');
  expect(partial.fieldStatus.keyPoints).toBe('done');
  expect(partial.fieldStatus.explanation).toBe('done');
});
```

- [ ] **Step 12: 实现 hasMeaningfulAnswer 和 markComplete**

```typescript
// 添加到 AnswerAggregator.ts
hasMeaningfulAnswer(): boolean {
  return (
    this.state.summary.trim().length > 0 &&
    this.state.keyPoints.length > 0 &&
    this.state.keyPoints.some(kp => kp.trim().length > 0)
  );
}

hasContent(): boolean {
  return (
    this.state.summary.trim().length > 0 ||
    this.state.keyPoints.length > 0 ||
    this.state.explanation.trim().length > 0
  );
}

markComplete(): PartialAnswer {
  this.state.fieldStatus = {
    summary: 'done',
    keyPoints: 'done',
    explanation: 'done',
    ...(this.state.fieldStatus.reasoning && { reasoning: 'done' as const }),
  };
  return this.state;
}
```

- [ ] **Step 13: 运行测试验证通过**

```bash
pnpm test src/renderer/domain/ai/__tests__/AnswerAggregator.test.ts --run
```
Expected: PASS

- [ ] **Step 14: 提交**

```bash
git add src/renderer/domain/ai/AnswerAggregator.ts src/renderer/domain/ai/__tests__/AnswerAggregator.test.ts
git commit -m "feat(domain): complete AnswerAggregator with validation methods"
```

---

### Task 2: ErrorPolicy 类

**Files:**
- Create: `src/renderer/domain/ai/ErrorPolicy.ts`
- Test: `src/renderer/domain/ai/__tests__/ErrorPolicy.test.ts`

- [ ] **Step 1: 写测试 - shouldPreservePartial**

```typescript
import { describe, it, expect } from 'vitest';
import { ErrorPolicy } from '../ErrorPolicy';
import type { AiError } from '../contracts';

describe('ErrorPolicy', () => {
  it('should preserve partial on timeout', () => {
    const error: AiError = { type: 'timeout' };
    expect(ErrorPolicy.shouldPreservePartial(error)).toBe(true);
  });

  it('should preserve partial on network error', () => {
    const error: AiError = { type: 'network' };
    expect(ErrorPolicy.shouldPreservePartial(error)).toBe(true);
  });

  it('should preserve partial on cancelled', () => {
    const error: AiError = { type: 'cancelled' };
    expect(ErrorPolicy.shouldPreservePartial(error)).toBe(true);
  });

  it('should not preserve partial on validation error', () => {
    const error: AiError = { type: 'validation' };
    expect(ErrorPolicy.shouldPreservePartial(error)).toBe(false);
  });

  it('should not preserve partial on provider error', () => {
    const error: AiError = { type: 'provider' };
    expect(ErrorPolicy.shouldPreservePartial(error)).toBe(false);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm test src/renderer/domain/ai/__tests__/ErrorPolicy.test.ts --run
```
Expected: FAIL - "ErrorPolicy not defined"

- [ ] **Step 3: 实现 ErrorPolicy**

```typescript
// src/renderer/domain/ai/ErrorPolicy.ts
import type { AiError } from './contracts';
import type { InterviewProductStatus } from '../../application/types/InterviewApplicationTypes';
import type { NotificationInput } from '../../application/domain/notification/contracts';

export class ErrorPolicy {
  static shouldPreservePartial(error: AiError): boolean {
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

  static toProductStatus(error: AiError): InterviewProductStatus {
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
        return 'validation_error';
      default:
        return 'unknown_error';
    }
  }

  static toNotification(error: AiError, context: 'interview' | 'replay'): NotificationInput {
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
          message: 'AI服务错误',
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

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm test src/renderer/domain/ai/__tests__/ErrorPolicy.test.ts --run
```
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/renderer/domain/ai/ErrorPolicy.ts src/renderer/domain/ai/__tests__/ErrorPolicy.test.ts
git commit -m "feat(domain): add ErrorPolicy with error handling strategies"
```

---

### Task 3: AiAnswerOrchestrator 类（核心）

**Files:**
- Create: `src/renderer/domain/ai/AiAnswerOrchestrator.ts`
- Test: `src/renderer/domain/ai/__tests__/AiAnswerOrchestrator.test.ts`

- [ ] **Step 1: 写测试 - 初始状态和 startRequest**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { AiAnswerOrchestrator } from '../AiAnswerOrchestrator';

describe('AiAnswerOrchestrator', () => {
  it('should start in idle state', () => {
    const orchestrator = new AiAnswerOrchestrator();
    expect(orchestrator.getState().status).toBe('idle');
  });

  it('should transition to requesting on startRequest', () => {
    const orchestrator = new AiAnswerOrchestrator();
    const result = orchestrator.startRequest('test question');
    
    expect(result).not.toBeNull();
    expect(result?.generation).toBe(1);
    expect(orchestrator.getState().status).toBe('requesting');
    expect(orchestrator.getState()).toMatchObject({
      status: 'requesting',
      generation: 1,
      question: 'test question',
    });
  });

  it('should reject new request when not idle', () => {
    const orchestrator = new AiAnswerOrchestrator();
    orchestrator.startRequest('first question');
    
    const result = orchestrator.startRequest('second question');
    expect(result).toBeNull();
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm test src/renderer/domain/ai/__tests__/AiAnswerOrchestrator.test.ts --run
```
Expected: FAIL - "AiAnswerOrchestrator not defined"

- [ ] **Step 3: 实现 AiAnswerOrchestrator 基础结构**

```typescript
// src/renderer/domain/ai/AiAnswerOrchestrator.ts
import type {
  AiAnswerState,
  AiAnswerDelta,
  AiAnswer,
  AiError,
  PartialAnswer,
  AiPerformanceMetrics,
} from './contracts';
import { AnswerAggregator } from './AnswerAggregator';

export type StateListener = (state: AiAnswerState) => void;

export class AiAnswerOrchestrator {
  private currentGeneration = 0;
  private state: AiAnswerState = { status: 'idle' };
  private aggregator: AnswerAggregator | null = null;
  private cancelHandler: (() => void) | null = null;
  private listeners = new Set<StateListener>();

  getState(): AiAnswerState {
    return this.state;
  }

  getCurrentGeneration(): number {
    return this.currentGeneration;
  }

  isCurrentGeneration(generation: number): boolean {
    return generation === this.currentGeneration;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    // 立即推送当前状态
    listener(this.state);
    
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach(listener => listener(this.state));
  }

  startRequest(question: string, cardId?: string): { generation: number } | null {
    if (this.state.status !== 'idle') {
      return null;
    }
    
    this.currentGeneration += 1;
    this.aggregator = new AnswerAggregator();
    this.state = {
      status: 'requesting',
      generation: this.currentGeneration,
      question,
      cardId,
    };
    this.notify();
    
    return { generation: this.currentGeneration };
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm test src/renderer/domain/ai/__tests__/AiAnswerOrchestrator.test.ts --run
```
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/renderer/domain/ai/AiAnswerOrchestrator.ts src/renderer/domain/ai/__tests__/AiAnswerOrchestrator.test.ts
git commit -m "feat(domain): add AiAnswerOrchestrator with state machine foundation"
```

- [ ] **Step 6: 写测试 - 流式状态转换和 generation 隔离**

```typescript
it('should transition to streaming on beginStreaming', () => {
  const orchestrator = new AiAnswerOrchestrator();
  const { generation } = orchestrator.startRequest('test')!;
  
  const result = orchestrator.beginStreaming(generation);
  
  expect(result).toBe(true);
  expect(orchestrator.getState().status).toBe('streaming');
});

it('should reject streaming for wrong generation', () => {
  const orchestrator = new AiAnswerOrchestrator();
  orchestrator.startRequest('test');
  
  const result = orchestrator.beginStreaming(999);
  expect(result).toBe(false);
});

it('should apply delta with correct generation', () => {
  const orchestrator = new AiAnswerOrchestrator();
  const { generation } = orchestrator.startRequest('test')!;
  orchestrator.beginStreaming(generation);
  
  const result = orchestrator.applyStreamDelta(
    { summary: 'Partial', fieldStatus: { summary: 'streaming' } },
    generation
  );
  
  expect(result).toBe(true);
  const state = orchestrator.getState();
  expect(state.status).toBe('streaming');
  if (state.status === 'streaming') {
    expect(state.partialAnswer.summary).toBe('Partial');
  }
});

it('should reject delta for stale generation', () => {
  const orchestrator = new AiAnswerOrchestrator();
  const { generation: gen1 } = orchestrator.startRequest('first')!;
  orchestrator.beginStreaming(gen1);
  
  // Start new request
  orchestrator.reset();
  const { generation: gen2 } = orchestrator.startRequest('second')!;
  orchestrator.beginStreaming(gen2);
  
  // Old generation delta should be rejected
  const result = orchestrator.applyStreamDelta(
    { summary: 'Old', fieldStatus: { summary: 'streaming' } },
    gen1
  );
  
  expect(result).toBe(false);
});
```

- [ ] **Step 7: 实现流式状态转换方法**

```typescript
// 添加到 AiAnswerOrchestrator.ts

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
    },
  };
  this.notify();
  return true;
}

applyStreamDelta(delta: AiAnswerDelta, generation: number): boolean {
  if (!this.isCurrentGeneration(generation)) return false;
  if (this.state.status !== 'streaming') return false;
  if (!this.aggregator) return false;
  
  const partial = this.aggregator.applyDelta(delta);
  this.state = {
    ...this.state,
    partialAnswer: partial,
    stream: {
      ...this.state.stream,
      partialAnswer: partial,
      deltaCount: this.state.stream.deltaCount + 1,
    },
  };
  this.notify();
  return true;
}

reset(): void {
  this.currentGeneration = 0;
  this.state = { status: 'idle' };
  this.aggregator = null;
  this.cancelHandler = null;
  this.notify();
}
```

- [ ] **Step 8: 运行测试验证通过**

```bash
pnpm test src/renderer/domain/ai/__tests__/AiAnswerOrchestrator.test.ts --run
```
Expected: PASS

- [ ] **Step 9: 提交**

```bash
git add src/renderer/domain/ai/AiAnswerOrchestrator.ts src/renderer/domain/ai/__tests__/AiAnswerOrchestrator.test.ts
git commit -m "feat(domain): add streaming state transitions with generation isolation"
```

- [ ] **Step 10: 写测试 - complete, stop, fail 方法**

```typescript
it('should complete with answer', () => {
  const orchestrator = new AiAnswerOrchestrator();
  const { generation } = orchestrator.startRequest('test')!;
  orchestrator.beginStreaming(generation);
  
  const answer: AiAnswer = {
    summary: 'Final',
    keyPoints: ['Point'],
    explanation: 'Exp',
  };
  const performance = { totalDurationMs: 1000, streamDeltaCount: 1, streamFallbackOccurred: false };
  
  const result = orchestrator.complete(answer, performance, generation);
  
  expect(result).toBe(true);
  expect(orchestrator.getState().status).toBe('completed');
});

it('should stop with partial answer', () => {
  const orchestrator = new AiAnswerOrchestrator();
  const { generation } = orchestrator.startRequest('test')!;
  orchestrator.beginStreaming(generation);
  orchestrator.applyStreamDelta(
    { summary: 'Partial', keyPoints: ['Point'], fieldStatus: { summary: 'streaming', keyPoints: 'streaming' } },
    generation
  );
  
  const partial = orchestrator.stop();
  
  expect(partial).not.toBeNull();
  expect(orchestrator.getState().status).toBe('stopped');
});

it('should fail with error', () => {
  const orchestrator = new AiAnswerOrchestrator();
  const { generation } = orchestrator.startRequest('test')!;
  orchestrator.beginStreaming(generation);
  
  const error: AiError = { type: 'timeout' };
  const result = orchestrator.fail(error, generation);
  
  expect(result).toBe(true);
  expect(orchestrator.getState().status).toBe('failed');
});
```

- [ ] **Step 11: 实现 complete, stop, fail 方法**

```typescript
// 添加到 AiAnswerOrchestrator.ts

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
  this.notify();
  return true;
}

stop(): PartialAnswer | null {
  if (this.state.status !== 'streaming') return null;
  
  const partial = this.aggregator?.getPartialAnswer();
  if (!partial || !this.aggregator?.hasMeaningfulAnswer()) {
    this.state = {
      status: 'stopped',
      generation: this.state.generation,
      stream: this.state.stream,
      performance: { totalDurationMs: 0, streamDeltaCount: 0, streamFallbackOccurred: false },
    };
    this.cancelHandler = null;
    this.notify();
    return null;
  }
  
  this.state = {
    status: 'stopped',
    generation: this.state.generation,
    answer: partial,
    stream: this.state.stream,
    performance: { totalDurationMs: 0, streamDeltaCount: 0, streamFallbackOccurred: false },
  };
  this.cancelHandler = null;
  this.notify();
  return partial;
}

stopWithPartial(): PartialAnswer | null {
  if (this.state.status !== 'streaming') return null;
  
  const partial = this.aggregator?.getPartialAnswer();
  if (!partial || !this.aggregator?.hasContent()) {
    this.state = {
      status: 'stopped',
      generation: this.state.generation,
      stream: this.state.stream,
      performance: { totalDurationMs: 0, streamDeltaCount: 0, streamFallbackOccurred: false },
    };
    this.cancelHandler = null;
    this.notify();
    return null;
  }
  
  this.state = {
    status: 'stopped',
    generation: this.state.generation,
    answer: partial,
    stream: this.state.stream,
    performance: { totalDurationMs: 0, streamDeltaCount: 0, streamFallbackOccurred: false },
  };
  this.cancelHandler = null;
  this.notify();
  return partial;
}

fail(error: AiError, generation: number): boolean {
  if (!this.isCurrentGeneration(generation)) return false;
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
  this.notify();
  return true;
}

markStreamFallback(reason: string, generation: number): boolean {
  if (!this.isCurrentGeneration(generation)) return false;
  if (this.state.status !== 'streaming') return false;
  
  this.state = {
    ...this.state,
    stream: {
      ...this.state.stream,
      phase: 'fallback_batch',
      fallbackReason: reason,
    },
  };
  this.notify();
  return true;
}
```

- [ ] **Step 12: 运行全部测试验证通过**

```bash
pnpm test src/renderer/domain/ai/__tests__/AiAnswerOrchestrator.test.ts --run
```
Expected: PASS

- [ ] **Step 13: 提交**

```bash
git add src/renderer/domain/ai/AiAnswerOrchestrator.ts src/renderer/domain/ai/__tests__/AiAnswerOrchestrator.test.ts
git commit -m "feat(domain): complete AiAnswerOrchestrator with all state transitions"
```

---

## 批次2：AiSessionController 改造

### Task 4: 改造 AiSessionController

**Files:**
- Modify: `src/renderer/application/controllers/AiSessionController.ts`
- Modify: `src/renderer/application/__test__/AiSessionController.test.ts`

- [ ] **Step 1: 分析现有测试，确保测试覆盖场景完整**

阅读现有测试文件，列出所有需要保持的行为：

```bash
cat src/renderer/application/__test__/AiSessionController.test.ts
```

- [ ] **Step 2: 改造 AiSessionController 使用 Domain Orchestrator**

```typescript
// src/renderer/application/controllers/AiSessionController.ts (改造后)
import type { AiAnswerDelta } from 'lib/ai/types';
import type { AnswerViewModel } from '../types/InterviewApplicationTypes';
import { hasMeaningfulAnswer } from '../domain/ai/answerSemantics';
import { AiAnswerOrchestrator } from '../../domain/ai/AiAnswerOrchestrator';
import type { AiAnswerState } from '../../domain/ai/contracts';

export class AiSessionController {
  // 内部使用新的 Domain Orchestrator
  private orchestrator = new AiAnswerOrchestrator();

  /**
   * Exposes the current AI state for view model assembly.
   */
  public getState(): AiAnswerState {
    return this.orchestrator.getState();
  }

  /**
   * Registers a new answer request and moves into waiting.
   */
  public requestAnswer(question: string, cardId?: string): boolean {
    const result = this.orchestrator.startRequest(question, cardId);
    return result !== null;
  }

  /**
   * Marks the AI generation as started for the active question.
   */
  public beginGenerating(): boolean {
    const state = this.orchestrator.getState();
    if (state.status !== 'requesting') {
      return false;
    }
    return this.orchestrator.beginStreaming(state.generation);
  }

  /**
   * Applies partial stream updates while generation is active.
   */
  public applyStreamDelta(delta: AiAnswerDelta): boolean {
    const state = this.orchestrator.getState();
    if (state.status !== 'streaming') {
      return false;
    }
    return this.orchestrator.applyStreamDelta(delta, state.generation);
  }

  /**
   * Marks current generation as downgraded to one-shot mode.
   */
  public markStreamFallback(reason?: string): boolean {
    const state = this.orchestrator.getState();
    if (state.status !== 'streaming') {
      return false;
    }
    return this.orchestrator.markStreamFallback(reason ?? 'stream_unavailable', state.generation);
  }

  /**
   * Completes the AI generation with the final answer.
   */
  public completeAnswer(answer: AnswerViewModel): boolean {
    const state = this.orchestrator.getState();
    if (state.status !== 'streaming') {
      return false;
    }
    
    // Convert AnswerViewModel to AiAnswer
    const aiAnswer = {
      summary: answer.summary,
      keyPoints: answer.keyPoints,
      explanation: answer.explanation,
      reasoning: answer.reasoning,
      usage: answer.usage,
      provider: answer.provider,
    };
    
    const performance = answer.performance ?? {
      totalDurationMs: 0,
      streamDeltaCount: 0,
      streamFallbackOccurred: false,
    };
    
    return this.orchestrator.complete(aiAnswer, performance, state.generation);
  }

  /**
   * Records an error for the current AI request.
   */
  public setError(): boolean {
    const state = this.orchestrator.getState();
    if (state.status !== 'requesting' && state.status !== 'streaming') {
      return false;
    }
    
    const error = { type: 'provider' as const };
    return this.orchestrator.fail(error, state.generation);
  }

  /**
   * Cancels an active request and returns to idle.
   */
  public cancel(): boolean {
    const state = this.orchestrator.getState();
    if (state.status === 'idle') {
      return false;
    }
    this.orchestrator.reset();
    return true;
  }

  /**
   * Stops generation but keeps any streamed partial answer as final output.
   */
  public stopWithPartialAnswer(): boolean {
    const partial = this.orchestrator.stopWithPartial();
    return partial !== null;
  }

  /**
   * Clears to the idle baseline.
   */
  public reset(): void {
    this.orchestrator.reset();
  }

  /**
   * Subscribe to state changes (new API for React hooks).
   */
  public subscribe(listener: (state: AiAnswerState) => void): () => void {
    return this.orchestrator.subscribe(listener);
  }
}
```

- [ ] **Step 3: 运行测试验证通过**

```bash
pnpm test src/renderer/application/__test__/AiSessionController.test.ts --run
```
Expected: PASS

- [ ] **Step 4: 提交**

```bash
git add src/renderer/application/controllers/AiSessionController.ts src/renderer/application/__test__/AiSessionController.test.ts
git commit -m "refactor(application): AiSessionController delegates to Domain Orchestrator"
```

---

### Task 5: 创建 useAiAnswerState Hook（供UI使用）

**Files:**
- Create: `src/renderer/hooks/useAiAnswerState.ts`
- Test: `src/renderer/hooks/__tests__/useAiAnswerState.test.ts`

- [ ] **Step 1: 实现 Hook**

```typescript
// src/renderer/hooks/useAiAnswerState.ts
import { useState, useEffect } from 'react';
import type { AiAnswerOrchestrator } from '../domain/ai/AiAnswerOrchestrator';
import type { AiAnswerState } from '../domain/ai/contracts';

export function useAiAnswerState(orchestrator: AiAnswerOrchestrator): AiAnswerState {
  const [state, setState] = useState<AiAnswerState>(orchestrator.getState());

  useEffect(() => {
    // 订阅状态变化
    return orchestrator.subscribe(setState);
  }, [orchestrator]);

  return state;
}
```

- [ ] **Step 2: 写测试**

```typescript
// src/renderer/hooks/__tests__/useAiAnswerState.test.ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAiAnswerState } from '../useAiAnswerState';
import { AiAnswerOrchestrator } from '../../domain/ai/AiAnswerOrchestrator';

describe('useAiAnswerState', () => {
  it('should return current orchestrator state', () => {
    const orchestrator = new AiAnswerOrchestrator();
    const { result } = renderHook(() => useAiAnswerState(orchestrator));
    
    expect(result.current.status).toBe('idle');
  });

  it('should update when orchestrator state changes', () => {
    const orchestrator = new AiAnswerOrchestrator();
    const { result } = renderHook(() => useAiAnswerState(orchestrator));
    
    act(() => {
      orchestrator.startRequest('test');
    });
    
    expect(result.current.status).toBe('requesting');
  });
});
```

- [ ] **Step 3: 运行测试**

```bash
pnpm test src/renderer/hooks/__tests__/useAiAnswerState.test.ts --run
```
Expected: PASS

- [ ] **Step 4: 提交**

```bash
git add src/renderer/hooks/
git commit -m "feat(hooks): add useAiAnswerState for orchestrator subscription"
```

---

### Task 6: 改造 aiFlow 使用新 Domain API

**Files:**
- Modify: `src/renderer/application/flows/ai/aiFlow.ts`
- Modify: `src/renderer/application/flows/ai/__test__/aiFlow.test.ts`
- Modify: `src/renderer/application/flows/ai/__test__/aiFlow.timeout.test.ts`
- Modify: `src/renderer/application/flows/ai/__test__/aiFlow.retry.test.ts`
- Modify: `src/renderer/application/flows/ai/__test__/aiFlow.error.test.ts`
- Modify: `src/renderer/application/flows/ai/__test__/aiFlow.shortTermMemory.test.ts`
- Modify: `src/renderer/application/flows/ai/__test__/aiFlow.fixtures.ts`

- [ ] **Step 1: 更新 aiFlow.ts 使用 ErrorPolicy 并添加缺失导入**

```typescript
// 在 aiFlow.ts 顶部添加导入
import { ErrorPolicy } from '../../../domain/ai/ErrorPolicy';
import { normalizeError } from '../../../utils/errorUtils';  // 根据实际路径调整
import { emitAiNotification } from '../../domain/notification/notificationUtils';  // 根据实际路径调整

// 改造错误处理部分
catch (error) {
  if (!deps.isAiRequestActive(requestId)) {
    return null;
  }
  
  const aiError = normalizeError(error);
  
  if (aiError.type === 'cancelled' && deps.aiController.stopWithPartialAnswer()) {
    deps.setProductStatusOverride(undefined);
    deps.notify();
    return null;
  }
  
  // 使用 ErrorPolicy 判断是否保留 partial
  if (ErrorPolicy.shouldPreservePartial(aiError)) {
    if (deps.aiController.stopWithPartialAnswer()) {
      deps.setProductStatusOverride(undefined);
      emitAiNotification(deps.notificationCenter, error, deps.logger);
      deps.notify();
      return null;
    }
  }
  
  deps.aiController.setError();
  deps.setProductStatusOverride(ErrorPolicy.toProductStatus(aiError));
  emitAiNotification(deps.notificationCenter, error, deps.logger);
  deps.notify();
  return null;
}
```

**注意：** 如果 `normalizeError` 或 `emitAiNotification` 不存在，需要在对应文件中创建或调整导入路径。

- [ ] **Step 2: 运行测试验证通过**

```bash
pnpm test src/renderer/application/flows/ai/__test__/aiFlow --run
```
Expected: PASS (可能需要调整测试以匹配新实现)

- [ ] **Step 3: 提交**

```bash
git add src/renderer/application/flows/ai/aiFlow.ts src/renderer/application/flows/ai/__test__/
git commit -m "refactor(flow): aiFlow uses ErrorPolicy for error handling"
```

---

### Task 7: 改造 executeInterviewAnswerTask.ts

**Files:**
- Modify: `src/renderer/application/flows/ai/executeInterviewAnswerTask.ts`
- Modify: `src/renderer/application/flows/ai/__test__/executeInterviewAnswerTask.test.ts`

- [ ] **Step 1: 移除 inline stream tracking，使用 AnswerAggregator**

当前代码（line 34-79）有 inline 的 stream tracking：
```typescript
// 旧代码 - 移除这些 inline tracking
let streamDeltaCount = 0;
let streamFirstDeltaAt: number | undefined;
// ... 更多 tracking 变量

const trackDelta = (...) => { /* inline logic */ };
const trackFallback = (...) => { /* inline logic */ };
```

新代码 - 使用 AiAnswerOrchestrator（已注入在 deps 中）：
```typescript
// 在 executeInterviewAnswerTask.ts 中
// 移除所有 inline tracking，改为使用 orchestrator

export const executeInterviewAnswerTask = async (input: {
  deps: AiRequestDeps & { orchestrator?: AiAnswerOrchestrator };
  aiRequestStart: number;
} & InterviewAnswerTaskInput) => {
  const { deps } = input;
  
  // 使用 orchestrator 的 subscribe 监听 delta（如果需要 metrics）
  // 或者直接移除 tracking，让 orchestrator 处理
  
  const answer = await executeAiTask({
    spec: createInterviewAnswerTaskSpec(),
    input: input.structuredInput,
    execute: async () =>
      await executeTimedAiRequest({
        deps,
        input: input.structuredInput,
        // 移除 onStreamDelta/onStreamFallback callbacks
        // tracking 由 orchestrator 处理
      }),
  });
  
  // 从 orchestrator 获取 metrics（如果需要）
  const state = deps.orchestrator?.getState();
  if (state?.status === 'completed' || state?.status === 'stopped') {
    const performance = state.performance;
    deps.logger.info('ai.request.end', {
      ...input.requestLogBase,
      ...performance,
      status: 'success',
    });
  }
  
  return answer;
};
```

- [ ] **Step 2: 更新测试验证 stream tracking 通过 orchestrator**

```typescript
// executeInterviewAnswerTask.test.ts
it('should use orchestrator for stream tracking', () => {
  // 验证 orchestrator 被调用，而非 inline tracking
  const mockOrchestrator = {
    getState: vi.fn().mockReturnValue({
      status: 'completed',
      performance: { totalDurationMs: 1000, streamDeltaCount: 5, streamFallbackOccurred: false }
    }),
  };
  
  // 测试逻辑...
});
```

- [ ] **Step 3: 运行测试**

```bash
pnpm test src/renderer/application/flows/ai/__test__/executeInterviewAnswerTask.test.ts --run
```

- [ ] **Step 4: 提交**

```bash
git add src/renderer/application/flows/ai/executeInterviewAnswerTask.ts src/renderer/application/flows/ai/__test__/executeInterviewAnswerTask.test.ts
git commit -m "refactor(execute): InterviewAnswerTask uses orchestrator for tracking"
```

---

### Task 8: 改造 executeExtractionRequest.ts

**Files:**
- Modify: `src/renderer/application/flows/ai/executeExtractionRequest.ts`
- Modify: `src/renderer/application/flows/ai/__test__/executeExtractionRequest.test.ts`

- [ ] **Step 1: 类似改造 - 移除 inline tracking**

提取请求也有类似的 inline stream handling（line 62-85）：

```typescript
// 旧代码 - 移除
const settleResolve = (value) => { /* inline logic */ };
const settleReject = (error) => { /* inline logic */ };
```

新代码 - 委托给 orchestrator：
```typescript
// 简化 executeExtractionRequest，移除 manual state management
// 状态由外部 orchestrator 管理
```

- [ ] **Step 2: 更新测试**

```bash
pnpm test src/renderer/application/flows/ai/__test__/executeExtractionRequest.test.ts --run
```

- [ ] **Step 3: 提交**

```bash
git add src/renderer/application/flows/ai/executeExtractionRequest.ts
git commit -m "refactor(execute): ExtractionRequest uses orchestrator"
```

---

### Task 9: 改造 executeTimedAiRequest.ts

**Files:**
- Modify: `src/renderer/application/flows/ai/executeTimedAiRequest.ts`

- [ ] **Step 1: 简化 - 移除 timeout tracking duplication**

当前有重复的 timeout tracking 逻辑。改造为：

```typescript
// executeTimedAiRequest.ts
// 简化为纯 timeout wrapper，不管理 stream state
export const executeTimedAiRequest = async (input: {
  deps: AiRequestDeps;
  input: AiGenerateAnswerInput;
  // 移除 callbacks - 由 orchestrator 处理
}): Promise<AiAnswer> => {
  const aiTimeoutMs = input.deps.getAiRequestTimeoutMs();
  
  // 只处理 timeout，不处理 stream tracking
  // ... timeout logic
  
  return requestAiAnswer(input.deps, input.input);
};
```

- [ ] **Step 2: 提交**

```bash
git add src/renderer/application/flows/ai/executeTimedAiRequest.ts
git commit -m "refactor(execute): simplify TimedAiRequest, remove duplicate tracking"
```

---

## 批次4：Coordinator 相关文件（4个文件）

### Task 10: 改造 interviewAiCoordinator.ts

**Files:**
- Modify: `src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts`

- [ ] **Step 1: 分析现有代码中使用 AiState 的部分**

```bash
grep -n "AiState\|aiController\|aiSession" src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts | head -20
```

- [ ] **Step 2: 查看当前 coordinator 如何处理 AI 状态**

```bash
cat src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts | head -100
```

- [ ] **Step 3: 改造为使用 AiAnswerOrchestrator 订阅模式**

假设当前 coordinator 直接访问 aiController.getState()：

```typescript
// 改造前：
// const state = aiController.getState();

// 改造后：
// 在 coordinator 构造函数或 init 中订阅
export class InterviewAiCoordinator {
  private orchestrator: AiAnswerOrchestrator;
  private currentAiState: AiAnswerState = { status: 'idle' };
  
  constructor(deps: { orchestrator: AiAnswerOrchestrator }) {
    this.orchestrator = deps.orchestrator;
    
    // 订阅状态变化
    this.orchestrator.subscribe((state) => {
      this.currentAiState = state;
      this.handleStateChange(state);
    });
  }
  
  private handleStateChange(state: AiAnswerState): void {
    // 根据新状态触发 coordinator 行为
    switch (state.status) {
      case 'requesting':
        // 准备请求
        break;
      case 'streaming':
        // 更新 UI 或触发其他效果
        break;
      case 'completed':
        // 处理完成
        break;
      case 'failed':
        // 处理错误
        break;
    }
  }
}
```

- [ ] **Step 4: 提交**

```bash
git add src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts
git commit -m "refactor(coordinator): interviewAiCoordinator uses orchestrator subscription"
```

---

### Task 11: 更新 coordinator 类型定义

**Files:**
- Modify: `src/renderer/application/domain/coordinator/state/interviewCoordinator.types.ts`
- Modify: `src/renderer/application/domain/coordinator/core/interviewCoordinator.ts`

- [ ] **Step 1: 更新类型使用 AiAnswerState 替代 AiState**

```typescript
// interviewCoordinator.types.ts
import type { AiAnswerState } from '../../../../domain/ai/contracts';

export interface CoordinatorState {
  aiState: AiAnswerState;  // 替代 AiState
  // ...
}
```

- [ ] **Step 2: 更新 publicApi.ts 暴露新类型**

```typescript
// publicApi.ts
export type { AiAnswerState } from '../../../domain/ai/contracts';
```

- [ ] **Step 3: 提交**

```bash
git add src/renderer/application/domain/coordinator/
git commit -m "refactor(coordinator): update types to use AiAnswerState"
```

---

## 批次5：Application Service 和 ViewModel（5个文件）

### Task 12: 改造 InterviewApplicationService.ts

**Files:**
- Modify: `src/renderer/application/domain/interview/InterviewApplicationService.ts`

- [ ] **Step 1: 更新依赖注入使用 AiAnswerOrchestrator**

```typescript
// 更新构造函数或工厂函数以接受 orchestrator
export interface InterviewApplicationServiceDeps {
  aiOrchestrator: AiAnswerOrchestrator;  // 新增
  // ...
}
```

- [ ] **Step 2: 提交**

```bash
git add src/renderer/application/domain/interview/InterviewApplicationService.ts
git commit -m "refactor(service): InterviewApplicationService uses AiAnswerOrchestrator"
```

---

### Task 13: 改造 interviewApplicationWiring.ts

**Files:**
- Modify: `src/renderer/application/domain/interview/interviewApplicationWiring.ts`

- [ ] **Step 1: 更新 wiring 注入新的 Domain 类**

```typescript
// 创建并注入 AiAnswerOrchestrator
const aiOrchestrator = new AiAnswerOrchestrator();

const service = createInterviewApplicationService({
  aiOrchestrator,
  // ...
});
```

- [ ] **Step 2: 提交**

```bash
git add src/renderer/application/domain/interview/interviewApplicationWiring.ts
git commit -m "refactor(wiring): inject AiAnswerOrchestrator in application wiring"
```

---

### Task 14: 改造 InterviewViewModelAssembler.ts

**Files:**
- Modify: `src/renderer/application/mapping/InterviewViewModelAssembler.ts`
- Modify: `src/renderer/application/mapping/__test__/InterviewViewModelAssembler.test.ts`

- [ ] **Step 1: 更新使用 ErrorPolicy 替代 inline 错误映射**

```typescript
// InterviewViewModelAssembler.ts
import { ErrorPolicy } from '../../domain/ai/ErrorPolicy';

// 替换 inline 错误映射
const productStatus = ErrorPolicy.toProductStatus(error);
```

- [ ] **Step 2: 更新测试验证 ErrorPolicy 集成**

```typescript
// InterviewViewModelAssembler.test.ts
it('should use ErrorPolicy for error mapping', () => {
  const error = { type: 'timeout' };
  const result = assembler.mapError(error);
  expect(result.status).toBe('ai_timeout');
});
```

- [ ] **Step 3: 提交**

```bash
git add src/renderer/application/mapping/
git commit -m "refactor(mapping): InterviewViewModelAssembler uses ErrorPolicy"
```

---

## 批次6：Replay 相关文件（7个文件）

### Task 15: 统一 Replay 状态管理

**Files:**
- Modify: `src/renderer/features/replay/stream/aiStreamFlow.ts`
- Modify: `src/renderer/features/replay/hooks/replayAiState.ts`
- Modify: `src/renderer/features/replay/hooks/useReplayOverlayAiState.ts`

- [ ] **Step 1: 分析 Replay 当前状态管理方式**

```bash
head -50 src/renderer/features/replay/stream/aiStreamFlow.ts
grep -n "AiState\|aiController" src/renderer/features/replay/hooks/replayAiState.ts | head -10
```

- [ ] **Step 2: 改造 aiStreamFlow.ts 使用 Domain Orchestrator**

```typescript
// aiStreamFlow.ts 使用统一 Orchestrator
import { AiAnswerOrchestrator } from '../../../application/domain/ai/AiAnswerOrchestrator';

// 替换独立状态管理
const orchestrator = new AiAnswerOrchestrator();
```

- [ ] **Step 3: 改造 replayAiState.ts 使用订阅模式**

```typescript
// replayAiState.ts
export function useReplayAiState(orchestrator: AiAnswerOrchestrator) {
  const [state, setState] = useState(orchestrator.getState());
  
  useEffect(() => {
    return orchestrator.subscribe(setState);
  }, [orchestrator]);
  
  return state;
}
```

- [ ] **Step 4: 提交**

```bash
git add src/renderer/features/replay/stream/ src/renderer/features/replay/hooks/
git commit -m "refactor(replay): use unified AiAnswerOrchestrator for replay state"
```

---

### Task 16: 改造 Replay Actions 和 Dispatcher

**Files:**
- Modify: `src/renderer/features/replay/actions/replayOverlayActions.ts`
- Modify: `src/renderer/features/replay/actions/replayOverlayDispatcher.ts`
- Modify: `src/renderer/features/replay/actions/actionExecutors.ts`

- [ ] **Step 1: 更新 actions 使用新 Domain API**

```typescript
// replayOverlayActions.ts
import { ErrorPolicy } from '../../../application/domain/ai/ErrorPolicy';

// 替换错误处理
const shouldPreserve = ErrorPolicy.shouldPreservePartial(error);
```

- [ ] **Step 2: 更新 dispatcher 注入 orchestrator**

```typescript
// replayOverlayDispatcher.ts
export function createReplayDispatcher(orchestrator: AiAnswerOrchestrator) {
  return {
    dispatch(action: ReplayAction) {
      // 使用 orchestrator API
    }
  };
}
```

- [ ] **Step 3: 更新 actionExecutors 使用统一错误策略**

```typescript
// actionExecutors.ts
import { ErrorPolicy } from '../../../application/domain/ai/ErrorPolicy';

export const replayErrorExecutor = (error: AiError) => {
  if (ErrorPolicy.shouldPreservePartial(error)) {
    // 保留 partial answer
  }
};
```

- [ ] **Step 4: 提交**

```bash
git add src/renderer/features/replay/actions/
git commit -m "refactor(replay): actions use ErrorPolicy and unified orchestrator"
```

---

### Task 17: 更新 Replay 测试文件

**Files:**
- Modify: `src/renderer/features/replay/hooks/__test__/useReplayOverlayAiState.test.tsx`
- Modify: `src/renderer/features/replay/actions/__test__/replayOverlayDispatcher.test.ts`
- Modify: `src/renderer/features/replay/actions/__test__/actionExecutors.test.ts`

- [ ] **Step 1: 更新测试使用 AiAnswerOrchestrator 和 ErrorPolicy**

```typescript
// 更新测试以验证新 Domain 类集成
it('should handle errors using ErrorPolicy', () => {
  const error = { type: 'timeout' };
  // 验证 ErrorPolicy.shouldPreservePartial 逻辑
});
```

- [ ] **Step 2: 提交**

```bash
git add src/renderer/features/replay/hooks/__test__/ src/renderer/features/replay/actions/__test__/
git commit -m "test(replay): update replay tests for unified Domain layer"
```

---

## 批次7：UI 组件（1个文件）

### Task 18: 改造 InterviewOverlay.tsx

**Files:**
- Modify: `src/renderer/features/interview/ui/InterviewOverlay.tsx`

- [ ] **Step 1: 分析当前使用 AiState 的部分**

```bash
grep -n "AiState\|aiState\|aiController" src/renderer/features/interview/ui/InterviewOverlay.tsx | head -20
```

- [ ] **Step 2: 更新为使用 AiAnswerOrchestrator 订阅**

```typescript
// InterviewOverlay.tsx
import { AiAnswerOrchestrator } from '../../../application/domain/ai/AiAnswerOrchestrator';
import type { AiAnswerState } from '../../../application/domain/ai/contracts';

// 使用新 Hook
const aiState = useAiAnswerState(aiOrchestrator);

// 状态检查更新
if (aiState.status === 'streaming') {
  // 流式状态处理
}
```

- [ ] **Step 3: 提交**

```bash
git add src/renderer/features/interview/ui/InterviewOverlay.tsx
git commit -m "refactor(ui): InterviewOverlay uses AiAnswerOrchestrator subscription"
```

---

## 批次8：清理旧代码

### Task 19: 删除旧 AiState 类型

**Files:**
- Delete: `src/renderer/application/types/InterviewApplicationTypes.ts` 中的 `AiState` 类型（确认不再使用后）

- [ ] **Step 1: 验证 AiState 不再被使用**

```bash
grep -r "AiState" src/renderer --include="*.ts" --include="*.tsx" | grep -v "AiAnswerState" | grep -v ".test.ts" | grep -v "node_modules"
```

Expected: 无结果（表示 AiState 已完全替换）

- [ ] **Step 2: 从 InterviewApplicationTypes.ts 中移除 AiState**

```typescript
// 删除以下类型定义（确认不再使用后）
// export type AiState = ...
```

- [ ] **Step 3: 提交**

```bash
git add src/renderer/application/types/InterviewApplicationTypes.ts
git commit -m "chore(cleanup): remove deprecated AiState type"
```

---

### Task 20: 验证统一后的改动扩散

- [ ] **Step 1: 添加测试字段验证改动扩散**

```bash
# 临时添加字段到 AiAnswerState
echo "
export interface AiAnswerStateTest {
  testField?: string;
}" >> src/renderer/domain/ai/contracts.ts
```

- [ ] **Step 2: 运行测试确认失败范围**

```bash
pnpm test --run 2>&1 | grep -E "FAIL|PASS" | head -20
```

Expected: 失败数 < 5 个文件（证明改动已集中）

- [ ] **Step 3: 恢复 contracts.ts**

```bash
git checkout src/renderer/domain/ai/contracts.ts
```

---

## 验收验证

### 最终验证清单

- [ ] 所有 Domain 类测试通过（AnswerAggregator, ErrorPolicy, AiAnswerOrchestrator）
- [ ] 所有 Application 层测试通过
- [ ] 总测试数 ≥ 132，全部通过
- [ ] `AiState` 类型不再被使用（grep 确认）
- [ ] 新增功能验证：添加一个测试状态字段，确认改动文件数 < 5

### 改动扩散验证脚本

```bash
# 验证：添加新字段只需改少数文件
echo "// Adding testField to AiAnswerState" >> src/renderer/domain/ai/contracts.ts
# 运行测试，确认失败数 < 5 个文件
git checkout src/renderer/domain/ai/contracts.ts
```

---

**Plan complete and saved to `docs/superpowers/plans/2026-04-06-ai-technical-debt-cleanup.md`.**

**执行选项：**

1. **Subagent-Driven (推荐)** - 每 Task 一个子代理，快速迭代
2. **Inline Execution** - 本会话批量执行，适合持续监控

**建议：** 使用 Subagent-Driven，每批次完成后审查再进入下一批。
