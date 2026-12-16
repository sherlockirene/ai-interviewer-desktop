# AI 问答统一架构设计文档

**版本**: 2.0
**日期**: 2025-04-04
**状态**: 已批准

---

## 1. 文档目标

### 1.1 背景

当前系统存在两条独立的 AI 问答数据流：
- **Interview 流程**: `aiFlow.ts` → `InterviewAiCoordinator` → `AiSessionController`
- **Replay 流程**: `aiStreamFlow.ts` → `replayAiService.ts` → `setAiStateForCard`

这种双轨制导致添加单个字段（如 `provider`）需要修改 46+ 个文件。

### 1.2 设计目标

1. **统一架构**: 合并 Interview 和 Replay 为单一数据流
2. **依赖倒置**: 核心业务逻辑不依赖外部框架/数据库
3. **单一职责**: 每个组件只负责一件事
4. **可测试性**: 核心逻辑可脱离 UI 和数据库单独测试
5. **防止漂移**: 通过编译时检查和契约防止字段遗漏

---

## 2. 架构设计

### 2.1 分层架构

```
┌─────────────────────────────────────────────────────────────────┐
│  UI Layer (React)                                               │
│  - InterviewView / ReplayView / TokenUsageDisplay               │
│  - 通过 subscribe 模式监听 Domain 状态                          │
└───────────────────────────┬─────────────────────────────────────┘
                            │ 订阅状态变化
┌───────────────────────────▼─────────────────────────────────────┐
│  Application Layer (Use Cases)                                  │
│  - GenerateAnswerUseCase  (Interview/Replay 共用)               │
│  - StopAnswerUseCase                                            │
│  - ResetAnswerUseCase                                           │
│                                                                 │
│  职责: 流程编排，协调 Domain + Ports，收集 Metrics              │
└───────────────────────────┬─────────────────────────────────────┘
                            │ 调用 Domain API
┌───────────────────────────▼─────────────────────────────────────┐
│  Domain Layer (核心业务)                                         │
│  - AiAnswerOrchestrator (状态机，世代号隔离)                    │
│  - AnswerAggregator (流式数据聚合)                              │
│  - PromptAssembly (分层 Prompt 结构)                            │
│  - ErrorPolicy (错误处理策略)                                   │
│                                                                 │
│  职责: 业务规则，无外部依赖，可纯单元测试                       │
└───────────────────────────┬─────────────────────────────────────┘
                            │ 通过 Port 接口
┌───────────────────────────▼─────────────────────────────────────┐
│  Adapter Layer (基础设施)                                        │
│  AI Provider Ports:        Persistence Port:    Config Port:    │
│  - OpenAIAdapter           - SQLiteAdapter       - SettingsPort │
│  - AnthropicAdapter        - MemoryAdapter                       │
│  - OllamaAdapter           - FileSystemAdapter                  │
│                                                                 │
│  Notification Port:        Logger Port:                         │
│  - NotificationCenter      - Logger                             │
│                                                                 │
│  职责: 外部交互，技术细节隔离                                   │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 核心设计原则

1. **世代号隔离**: 每个请求有唯一 generation，旧请求响应自动丢弃，防止覆盖
2. **严格串行**: 同一张卡片同时只能有一个请求，新请求必须先停止当前请求
3. **统一停止语义**: `stop()` 自动检测并保留有意义的 partial answer
4. **编译时检查**: TypeScript `satisfies` 确保 mapper 返回完整字段

---

## 3. 核心类型定义

### 3.1 基础类型

```typescript
// 核心 AI 回答（来自 lib/ai/types）
interface AiAnswer {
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

// Partial Answer：流式过程中累积的部分答案
interface PartialAnswer {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  // 字段完成状态
  fieldStatus: {
    summary: 'pending' | 'streaming' | 'done';
    keyPoints: 'pending' | 'streaming' | 'done';
    explanation: 'pending' | 'streaming' | 'done';
    reasoning?: 'pending' | 'streaming' | 'done';
  };
}

// 流式状态
interface AiStreamState {
  partialAnswer: PartialAnswer;
  phase: 'streaming' | 'fallback_batch' | 'cancelled_partial' | 'completed';
  fallbackReason?: string;
  deltaCount: number;
  firstDeltaAt?: number;
  lastDeltaAt?: number;
}

// AI Token 使用
interface AiUsage {
  unit: 'token';
  quantity: number;
  inputQuantity?: number;
  outputQuantity?: number;
}

// 性能指标
interface AiPerformanceMetrics {
  totalDurationMs: number;
  firstTokenLatencyMs?: number;
  streamDeltaCount: number;
  streamFallbackOccurred: boolean;
  promptTokens?: number;
}

// 流式增量
interface AiAnswerDelta {
  summary?: string;
  keyPoints?: string[];
  explanation?: string;
  reasoning?: string;
  fieldStatus?: Partial<PartialAnswer['fieldStatus']>;
}

// 错误类型
interface AiError {
  type: 'timeout' | 'cancelled' | 'provider' | 'network' | 'validation';
  phase?: 'first_token' | 'total';
  reason?: string;
  providerId?: string;
  code?: string;
  message?: string;
  retryable?: boolean;
  field?: string;
}

// 生成答案输入
interface GenerateAnswerInput {
  question: string;
  cardId?: string;  // Replay 时必须
  evidence?: Evidence[];  // 多模态证据
  source: 'interview' | 'replay';
}

// 卡片更新
interface CardUpdates {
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

// 通知输入
interface NotificationInput {
  level: 'info' | 'success' | 'warning' | 'error';
  code: string;
  message: string;
  reason?: string;
  ttlMs?: number;
  dedupeKey?: string;
}

// 预定义通知常量
const AI_STREAM_FALLBACK_NOTIFICATION: NotificationInput = {
  level: 'warning',
  code: 'ai_stream_fallback',
  message: '流式响应不稳定，已自动切换稳定模式。',
  ttlMs: 4000,
  dedupeKey: 'ai:stream_fallback',
};
```

### 3.1 状态机定义

```typescript
type AiAnswerState =
  | { status: 'idle' }
  | {
      status: 'requesting';
      generation: number;
      question: string;
    }
  | {
      status: 'streaming';
      generation: number;
      question: string;
      partialAnswer: PartialAnswer;
      stream: AiStreamState;
    }
  | {
      status: 'completed';
      generation: number;
      answer: AiAnswer;
      performance: AiPerformanceMetrics;
    }
  | {
      status: 'stopped';
      generation: number;
      answer?: AiAnswer;
      stream: AiStreamState; // stream.partialAnswer 已包含 partial
      performance: AiPerformanceMetrics;
    }
  | {
      status: 'failed';
      generation: number;
      error: AiError;
      stream?: AiStreamState; // stream.partialAnswer 已包含 partial
    };
```

### 3.2 状态转换规则

```
                            ┌─────────────┐
                            │    idle     │
                            └──────┬──────┘
                                   │ startRequest()
                                   ▼
                            ┌─────────────┐
                            │  requesting │
                            └──────┬──────┘
                                   │ beginStreaming()
                                   ▼
         ┌─────────────────────────┼─────────────────────────┐
         │                         │                         │
         ▼                         ▼                         ▼
  ┌─────────────┐          ┌─────────────┐          ┌─────────────┐
  │  streaming  │◄─────────│   (delta)   │          │   failed    │
  └──────┬──────┘          └─────────────┘          └─────────────┘
         │
    ┌────┴────┐
    │         │
    ▼         ▼
┌──────┐ ┌──────┐
│completed│ │stopped│
└─────────┘ └──────┘
```

**关键规则**:
- `generation` 每次 `startRequest()` 递增
- 只有 `generation === currentGeneration` 的操作才生效
- `stop()` 自动检查 partial，有意义则保留到 `stopped` 状态

### 3.3 世代号隔离机制

```typescript
class AiAnswerOrchestrator {
  private currentGeneration = 0;
  private state: AiAnswerState = { status: 'idle' };

  startRequest(question: string): { generation: number } | null {
    if (this.state.status !== 'idle') {
      return null; // 必须先停止当前请求
    }
    this.currentGeneration += 1;
    this.state = {
      status: 'requesting',
      generation: this.currentGeneration,
      question
    };
    return { generation: this.currentGeneration };
  }

  isCurrentGeneration(generation: number): boolean {
    return generation === this.currentGeneration;
  }

  // 所有回调方法都检查 generation
  applyStreamDelta(delta: AiAnswerDelta, generation: number): boolean {
    if (!this.isCurrentGeneration(generation)) return false;
    // ... 应用 delta
    return true;
  }
}
```

### 3.4 AnswerAggregator

负责将流式 delta 聚合成 partial answer。

```typescript
class AnswerAggregator {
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

  // 应用 delta，返回更新后的 partial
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

  // 标记完成
  markComplete(): PartialAnswer {
    this.state.fieldStatus = {
      summary: 'done',
      keyPoints: 'done',
      explanation: 'done',
      ...(this.state.fieldStatus.reasoning && { reasoning: 'done' as const }),
    };
    return this.state;
  }

  getPartialAnswer(): PartialAnswer {
    return this.state;
  }
}
```

### 3.5 "有意义"的 Partial Answer 标准

```typescript
function hasMeaningfulAnswer(partial: PartialAnswer | null): boolean {
  if (!partial) return false;
  // 标准：summary 非空且至少有一个 keyPoint
  return (
    partial.summary.trim().length > 0 &&
    partial.keyPoints.length > 0 &&
    partial.keyPoints.some(kp => kp.trim().length > 0)
  );
}

// 是否有任何内容（比 meaningful 更宽松）
function hasContent(partial: PartialAnswer | null): boolean {
  if (!partial) return false;
  return (
    partial.summary.trim().length > 0 ||
    partial.keyPoints.length > 0 ||
    partial.explanation.trim().length > 0
  );
}
```

### 3.6 完整的 AiAnswerOrchestrator API

```typescript
class AiAnswerOrchestrator {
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

  // ========== 状态查询 ==========
  getState(): AiAnswerState { return this.state; }
  isCurrentGeneration(generation: number): boolean { return generation === this.currentGeneration; }
  getCurrentGeneration(): number { return this.currentGeneration; }

  // ========== 请求生命周期 ==========
  startRequest(question: string): { generation: number } | null {
    if (this.state.status !== 'idle') return null;
    this.currentGeneration += 1;
    this.requestStartTime = Date.now();
    this.aggregator = new AnswerAggregator();
    this.streamMetrics = { firstDeltaAt: undefined, deltaCount: 0, fallbackOccurred: false, fallbackReason: undefined };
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
      },
    };
    return true;
  }

  applyStreamDelta(delta: AiAnswerDelta): boolean {
    if (this.state.status !== 'streaming') return false;
    if (!this.aggregator) return false;

    // 记录首 delta 时间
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

  markStreamFallback(reason: string): boolean {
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

  complete(answer: AiAnswer, performance: AiPerformanceMetrics): boolean {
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
      // partial 在这里被类型收窄为 NonNullable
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

  // 强制保留 partial（错误处理用）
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
    // 重置 generation 为 0，使所有旧回调失效
    this.currentGeneration = 0;
    this.state = { status: 'idle' };
    this.aggregator = null;
    this.cancelHandler = null;
    this.requestStartTime = undefined;
    this.streamMetrics = { firstDeltaAt: undefined, deltaCount: 0, fallbackOccurred: false, fallbackReason: undefined };
    // 通知所有订阅者状态已重置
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

  // 带 generation 验证的取消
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
    return this.streamMetrics.firstDeltaAt !== undefined && this.state.status !== 'idle'
      ? this.streamMetrics.firstDeltaAt - this.getRequestStartTime()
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
      totalDurationMs: Date.now() - this.getRequestStartTime(),
      firstTokenLatencyMs: this.getFirstTokenLatency(),
      streamDeltaCount: this.streamMetrics.deltaCount,
      streamFallbackOccurred: this.streamMetrics.fallbackOccurred,
    };
  }

  private getRequestStartTime(): number {
    return this.requestStartTime ?? Date.now();
  }
}

// Partial Answer 转换为 AiAnswer
function partialToAnswer(partial: PartialAnswer): AiAnswer {
  return {
    summary: partial.summary,
    keyPoints: partial.keyPoints,
    explanation: partial.explanation,
    reasoning: partial.reasoning,
  };
}
```

---

## 4. 端口接口

### 4.1 AI Provider Port

```typescript
interface AiProviderPort {
  generateAnswer(
    prompt: PromptAssembly,
    callbacks: {
      onDelta: (delta: AiAnswerDelta, generation: number) => void;
      onComplete: (answer: AiAnswer, generation: number) => void;
      onError: (error: AiError, generation: number) => void;
      onStreamFallback?: (reason: string, generation: number) => void;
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

interface AiProviderAdapterConfig {
  baseURL: string;
  transformPrompt?: (prompt: PromptAssembly) => PromptAssembly;
  transformResponse?: (raw: unknown) => AiAnswer;
}
```

### 4.2 Persistence Port

```typescript
interface PersistencePort {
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

### 4.3 Notification Port

```typescript
interface NotificationPort {
  notify(notification: NotificationInput): void;
  notifyError(error: AiError, context: 'interview' | 'replay'): void;
}
```

### 4.4 Logger Port

```typescript
interface LoggerPort {
  debug(event: string, meta: Record<string, unknown>): void;
  info(event: string, meta: Record<string, unknown>): void;
  warn(event: string, meta: Record<string, unknown>): void;
  error(event: string, meta: Record<string, unknown>): void;
}
```

### 4.5 Memory Provider Port

```typescript
interface MemoryBlock {
  id: string;
  content: string;
  relevanceScore: number;
  source: 'long_term' | 'short_term';
}

interface MemoryProviderPort {
  // 搜索长期记忆
  search(query: string, options?: { limit?: number }): Promise<MemoryBlock[]>;
  // 加载短期记忆（多轮对话）
  loadShortTerm(sessionId: string): Promise<ShortTermMessage[]>;
}

interface ShortTermMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

interface MemoryConfig {
  enabled: boolean;
  longTermLimit: number;
  shortTermLimit: number;
}
```

### 4.6 Config Port

```typescript
interface ConfigPort {
  getRequestTimeoutMs(): {
    firstToken?: number;  // 默认 30s
    total: number;        // 默认 120s
  };
  getMemoryConfig(): MemoryConfig;
  getInterviewContext(): { enabled: boolean; promptContext?: string };
  getMaxConcurrentRequests(): number;  // 默认 3
}
```

---

## 5. UseCase 实现

### 5.1 GenerateAnswerUseCase

```typescript
class GenerateAnswerUseCase {
  constructor(
    private orchestrator: AiAnswerOrchestrator,
    private provider: AiProviderPort,
    private persistence: PersistencePort,
    private notifier: NotificationPort,
    private logger: LoggerPort,
    private config: ConfigPort,
    private promptBuilder: PromptBuilder,
    private cardStrategy: CardStrategy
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
      });

      // 4. 调用 AI Provider
      const { cancel } = this.provider.generateAnswer(
        prompt,
        {
          onDelta: (delta, gen) => {
            if (!this.orchestrator.isCurrentGeneration(gen)) return;
            this.orchestrator.applyStreamDelta(delta);
          },
          onComplete: async (answer, gen) => {
            if (!this.orchestrator.isCurrentGeneration(gen)) return;

            const performance = this.buildMetrics(requestStart);
            this.orchestrator.complete(answer, performance);
            await this.persistence.saveAnswer(cardId, answer, performance);

            this.logger.info('ai.request.end', {
              cardId, generation, ...performance
            });
          },
          onError: (error, gen) => {
            if (!this.orchestrator.isCurrentGeneration(gen)) return;
            this.handleError(error, cardId, generation);
          },
          onStreamFallback: (reason, gen) => {
            if (!this.orchestrator.isCurrentGeneration(gen)) return;
            this.orchestrator.markStreamFallback(reason);
            this.notifier.notify(AI_STREAM_FALLBACK_NOTIFICATION);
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
        throw error; // 重新抛出意外错误
      }
    }
  }

  private isAiError(error: unknown): error is AiError {
    return (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      ['timeout', 'cancelled', 'provider', 'network', 'validation'].includes((error as AiError).type)
    );
  }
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

    this.notifier.notifyError(error, 'interview');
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
```

### 5.2 卡片策略

```typescript
interface CardStrategy {
  resolveCardId(input: GenerateAnswerInput): Promise<string>;
}

// Interview：总是创建新卡片
class InterviewCardStrategy implements CardStrategy {
  constructor(private persistence: PersistencePort) {}

  async resolveCardId(input: GenerateAnswerInput): Promise<string> {
    return this.persistence.createCard(input.question);
  }
}

// Replay：使用现有卡片
class ReplayCardStrategy implements CardStrategy {
  async resolveCardId(input: GenerateAnswerInput): Promise<string> {
    if (!input.cardId) throw new Error('Replay requires cardId');
    return input.cardId;
  }
}
```

---

## 6. Prompt 组装

### 6.1 分层结构

```typescript
interface PromptAssembly {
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

type Evidence =
  | { kind: 'image'; mime: string; source: 'screenshot' | 'upload' | 'paste'; ref: string }
  | { kind: 'file_text'; mime: string; text: string };
```

### 6.2 组装流程

```typescript
class PromptBuilder {
  async build(config: PromptBuildConfig): Promise<PromptAssembly> {
    const [longTerm, shortTerm] = await Promise.all([
      this.memoryProvider.search(config.question),
      this.loadShortTermMemory(),
    ]);

    return {
      system: {
        baseInstruction: await this.loadBaseInstruction(),
        interviewContext: config.interviewContext.enabled
          ? await this.loadInterviewContext()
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
          longTermCount: longTerm?.length ?? 0,
          shortTermCount: shortTerm?.length ?? 0,
        },
      },
    };
  }
}
```

---

## 7. 错误处理

### 7.1 错误处理策略（Domain）

```typescript
// Domain 层：错误处理策略
class ErrorPolicy {
  // 什么错误可以保留 partial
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
}
```

### 7.2 错误映射（Application）

```typescript
class ErrorMapper {
  toProductStatus(error: AiError): InterviewProductStatus {
    switch (error.type) {
      case 'timeout': return 'ai_timeout';
      case 'cancelled': return 'idle';
      case 'network': return 'retryable_error';
      case 'provider': return 'provider_error';
      default: return 'unknown_error';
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
      // ...
    }
  }
}
```

---

## 8. React 集成

### 8.1 订阅模式

```typescript
// Domain 层提供订阅接口
class AiAnswerOrchestrator {
  private listeners = new Map<string, Set<StateListener>>();

  subscribe(cardId: string, listener: StateListener): Unsubscribe {
    if (!this.listeners.has(cardId)) {
      this.listeners.set(cardId, new Set());
    }
    this.listeners.get(cardId)!.add(listener);

    // 立即推送当前状态
    listener(this.state);

    return () => {
      const cardListeners = this.listeners.get(cardId);
      if (cardListeners) {
        cardListeners.delete(listener);
        if (cardListeners.size === 0) {
          this.listeners.delete(cardId); // 清理空集合
        }
      }
    };
  }

  // 通知特定卡片的所有监听器
  private notify(cardId: string, state: AiAnswerState): void {
    this.listeners.get(cardId)?.forEach(listener => listener(state));
  }

  // 通知所有监听器（reset 时使用）
  private notifyAll(reason: string): void {
    this.listeners.forEach((listeners, cardId) => {
      listeners.forEach(listener => listener(this.state));
    });
  }
}

// React Hook
export function useAiAnswerState(cardId: string): AiAnswerState {
  const [state, setState] = useState<AiAnswerState>({ status: 'idle' });

  useEffect(() => {
    const unsubscribe = aiAnswerOrchestrator.subscribe(cardId, setState);
    return unsubscribe;
  }, [cardId]);

  return state;
}
```

### 8.2 ViewModel Mapper（唯一）

```typescript
export const AnswerMapper = {
  toViewModel(answer: AiAnswer): AnswerViewModel {
    return {
      summary: answer.summary,
      keyPoints: answer.keyPoints,
      explanation: answer.explanation,
      reasoning: answer.reasoning,
      usage: answer.usage ? {
        input: answer.usage.inputQuantity ?? 0,
        output: answer.usage.outputQuantity ?? 0,
        total: answer.usage.quantity ?? 0,
      } : undefined,
      provider: answer.provider,
      performance: answer.performance ? {
        firstTokenLatencyMs: answer.performance.firstTokenLatencyMs,
        totalDurationMs: answer.performance.totalDurationMs,
        streamDeltaCount: answer.performance.streamDeltaCount,
        streamFallbackOccurred: answer.performance.streamFallbackOccurred,
      } : undefined,
    } satisfies AnswerViewModel;
  }
};
```

### 8.3 UI 状态灯颜色

```typescript
function getStatusLightColor(state: AiAnswerState): 'blue' | 'green' | 'yellow' | 'red' {
  switch (state.status) {
    case 'requesting':
    case 'streaming':
      return 'blue';  // 呼吸效果
    case 'completed':
      return 'green';
    case 'stopped':
      return state.answer ? 'yellow' : 'red';
    case 'failed':
      return 'red';
    default:
      return 'blue';
  }
}
```

---

## 9. 性能指标

### 9.1 默认配置（可设置页自定义）

```typescript
const DEFAULT_CONFIG = {
  timeoutMs: {
    firstToken: 30000,  // 30s
    total: 120000,      // 2min
  },
  memoryAssemblyTimeoutMs: 5000,  // 5s
  maxConcurrentRequests: 3,
};
```

### 9.2 收集的指标

```typescript
interface AiPerformanceMetrics {
  totalDurationMs: number;
  firstTokenLatencyMs?: number;
  streamDeltaCount: number;
  streamFallbackOccurred: boolean;
  promptTokens?: number;
}
```

---

## 10. 文件结构

```
src/renderer/
├── domain/                    # 业务核心
│   ├── ai/
│   │   ├── orchestrator.ts    # AiAnswerOrchestrator
│   │   ├── aggregator.ts      # AnswerAggregator
│   │   ├── contracts.ts       # 类型定义
│   │   └── errorPolicy.ts     # 错误处理策略
│   ├── ports/
│   │   ├── aiProvider.ts      # AiProviderPort
│   │   ├── persistence.ts     # PersistencePort
│   │   ├── notification.ts    # NotificationPort
│   │   ├── logger.ts          # LoggerPort
│   │   └── config.ts          # ConfigPort
│   └── mappers/
│       └── answer.ts          # AnswerMapper（唯一）
├── application/               # Use Cases
│   └── ai/
│       ├── generateAnswer.ts  # GenerateAnswerUseCase
│       ├── stopAnswer.ts      # StopAnswerUseCase
│       ├── resetAnswer.ts     # ResetAnswerUseCase
│       ├── strategies.ts      # CardStrategy
│       ├── promptBuilder.ts   # PromptBuilder
│       ├── errorMapper.ts     # ErrorMapper
│       └── index.ts
├── infrastructure/            # 适配器实现
│   ├── ai/
│   │   ├── openai.ts
│   │   ├── anthropic.ts
│   │   └── ollama.ts
│   ├── persistence/
│   │   ├── sqlite.ts
│   │   └── memory.ts
│   └── config/
│       └── settings.ts
└── hooks/                     # React 集成
    └── useAiAnswerState.ts
```

---

## 11. 删除的冗余代码

| 代码 | 原因 | 替换方案 |
|------|------|---------|
| `InterviewViewModelAssembler.toAnswerViewModel()` | 重复实现 | `domain/mappers/answer.ts` |
| `replayAiService.ts:toAnswerViewModel()` | 重复实现 | `domain/mappers/answer.ts` |
| `AiSessionController` | 状态管理分散 | `AiAnswerOrchestrator` |
| `setAiStateForCard` | Replay 特有状态 | 统一使用 `AiAnswerOrchestrator` |
| `aiStreamFlow.ts` | 与 `aiFlow.ts` 重复 | `GenerateAnswerUseCase` |
| `InterviewAiCoordinator.handleAiRequest()` | 被 UseCase 替代 | `GenerateAnswerUseCase.execute()` |

---

## 12. 测试策略

### 12.1 测试层级

| 层级 | 覆盖率目标 | 重点测试场景 |
|------|-----------|-------------|
| Domain 单元测试 | >90% | 状态机转换、世代号隔离、partial 保留逻辑 |
| UseCase 集成测试 | >80% | 完整流程、错误处理、并发控制 |
| E2E 测试 | 关键路径 | Interview 和 Replay 完整流程 |

### 12.2 关键测试场景

```typescript
// Domain 层示例测试
describe('AiAnswerOrchestrator', () => {
  it('should reject new request when not idle', () => {
    const orchestrator = new AiAnswerOrchestrator();
    orchestrator.startRequest('q1');

    const result = orchestrator.startRequest('q2');
    expect(result).toBeNull();
  });

  it('should discard stale generation callbacks', () => {
    const orchestrator = new AiAnswerOrchestrator();
    const { generation: gen1 } = orchestrator.startRequest('q1')!;

    // 新请求覆盖
    orchestrator.stop();
    const { generation: gen2 } = orchestrator.startRequest('q2')!;

    // 旧回调应被忽略
    expect(orchestrator.applyStreamDelta(delta, gen1)).toBe(false);
    expect(orchestrator.applyStreamDelta(delta, gen2)).toBe(true);
  });

  it('should preserve partial on stop when meaningful', () => {
    const orchestrator = new AiAnswerOrchestrator();
    orchestrator.startRequest('q');
    orchestrator.applyStreamDelta({ summary: 'partial' }, 1);

    const partial = orchestrator.stop();
    expect(partial).not.toBeNull();
    expect(orchestrator.state.status).toBe('stopped');
  });
});
```

---

## 13. 成功标准

1. **架构指标**
   - 只有一处 `toAnswerViewModel` 实现
   - 只有一处状态管理逻辑
   - 新增字段修改文件数 < 10 个

2. **测试指标**
   - Domain 层单元测试覆盖率 > 90%
   - UseCase 层单元测试覆盖率 > 80%
   - E2E 测试覆盖 Interview 和 Replay 流程

3. **代码质量指标**
   - 删除代码行数 > 新增代码行数
   - 无重复 mapper 逻辑
   - 通过所有 TypeScript strict 检查

---

**文档结束**
