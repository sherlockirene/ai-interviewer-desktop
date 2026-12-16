import type {
  RejectedContentPath,
  TaskResultQuality,
} from 'lib/ai/resultQuality/taskResultQualityTypes';
import type { MemorySearchStatus } from 'lib/memory/contracts/MemoryProvider';

/**
 * Core AI domain types
 * These types form the foundation of the AI domain layer.
 * They are used across the application and infrastructure layers.
 */

/**
 * Core AI answer structure
 */
export interface AiAnswer {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  inputImages?: string[];
  usage?: AiUsage;
  provider?: { id: string; displayName: string };
  /** AI model used for generation */
  model?: string;
  performance?: AiPerformanceMetrics;
  /** QA 任务的内容质量；partial 仍是可展示结果。 */
  quality?: TaskResultQuality;
  /** QA 字段清洗的接受与拒绝诊断，仅用于 Debug 和展示适配。 */
  qualityDiagnostics?: {
    /** 清洗后保留的有效字段路径。 */
    acceptedPaths: string[];
    /** 清洗时丢弃的字段及原因。 */
    rejectedPaths: RejectedContentPath[];
    /** 有效但未进入核心完整度计算的扩展字段。 */
    extensionPaths: string[];
  };
  /** 中文：本题长期检索降级状态；不保存原因正文或底层异常。 */
  memorySearchStatus?: MemorySearchStatus;
  /** 中文：最终发送内容的上下文占比估算。 */
  contextUsage?: import('lib/ai/taskSpecs/interviewContextUsage').InterviewContextUsage;
}

/**
 * Token usage information
 */
export interface AiUsage {
  unit: 'token';
  /** @deprecated Use inputQuantity + outputQuantity. Kept for providers that only report total. */
  quantity?: number;
  inputQuantity?: number;
  outputQuantity?: number;
  /** NEW: Modal-specific token fields for multimodal billing */
  textInputTokens?: number;
  imageInputTokens?: number;
  audioInputTokens?: number;
  videoInputTokens?: number;
  cachedInputTokens?: number;
  rawUsagePayload?: unknown;
}

/**
 * Performance metrics for AI generation
 */
export interface AiPerformanceMetrics {
  totalDurationMs: number;
  firstTokenLatencyMs?: number;
  lastDeltaAt?: number;
  streamDeltaCount: number;
  streamFallbackOccurred: boolean;
  promptTokens?: number;
}

/**
 * Streaming partial answer structure
 */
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

/**
 * 取消或超时收口时，部分回答需要一并保存的附加字段。
 * 这些字段只能通过唯一的部分结果持久化入口写入，禁止 UI 动作另行补写。
 */
export interface PartialAnswerPersistenceOptions {
  /** Provider 已观测到的 token 用量。 */
  usage?: AiUsage;
  /** 本次回答使用的输入图片引用。 */
  inputImages?: string[];
  /** 实际执行回答的 Provider。 */
  provider?: { id: string; displayName: string };
  /** 实际执行回答的模型名称。 */
  model?: string;
  /** 中文：本题长期检索降级状态；只保留安全枚举。 */
  memorySearchStatus?: MemorySearchStatus;
  /** 中文：最终发送内容的上下文占比估算。 */
  contextUsage?: import('lib/ai/taskSpecs/interviewContextUsage').InterviewContextUsage;
}

/**
 * State of an AI stream operation
 */
export interface AiStreamState {
  partialAnswer: PartialAnswer;
  phase: 'streaming' | 'fallback_batch' | 'cancelled_partial' | 'completed';
  fallbackReason?: string;
  deltaCount: number;
  firstDeltaAt?: number;
  lastDeltaAt?: number;
}

/**
 * AI error types
 */
export interface AiError {
  type: 'timeout' | 'cancelled' | 'provider' | 'network' | 'validation';
  /** 中文：公共计时内核报告的超时阶段。 */
  phase?: 'first_token' | 'total' | 'idle' | 'hard_deadline';
  reason?: string;
  providerId?: string;
  code?: string;
  message?: string;
  retryable?: boolean;
  field?: string;
}

/**
 * State machine states for AI answer orchestration
 */
export type AiAnswerState =
  | { status: 'idle' }
  | {
      status: 'requesting';
      generation: number;
      question: string;
      cardId?: string;
      inputImages?: string[];
    }
  | {
      status: 'streaming';
      generation: number;
      question: string;
      cardId?: string;
      inputImages?: string[];
      partialAnswer: PartialAnswer;
      stream: AiStreamState;
    }
  | {
      status: 'completed';
      generation: number;
      question: string;
      cardId?: string;
      inputImages?: string[];
      answer: AiAnswer;
      performance: AiPerformanceMetrics;
      /** 回答已经显示后，领域持久化失败时提供局部未保存状态。 */
      persistenceStatus?: 'failed';
    }
  | {
      status: 'stopped';
      generation: number;
      question: string;
      cardId?: string;
      inputImages?: string[];
      answer?: AiAnswer;
      stream: AiStreamState;
      performance: AiPerformanceMetrics;
      /** 部分回答已经显示后，领域持久化失败时提供局部未保存状态。 */
      persistenceStatus?: 'failed';
    }
  | {
      status: 'failed';
      generation: number;
      question: string;
      cardId?: string;
      inputImages?: string[];
      error: AiError;
      stream?: AiStreamState;
    };

/**
 * Evidence types for multimodal support
 */
export type Evidence =
  | {
      kind: 'image';
      mime: string;
      source: 'screenshot' | 'upload' | 'paste';
      ref: string;
    }
  | { kind: 'file_text'; mime: string; text: string };

/**
 * Memory block for long-term memory
 */
export interface MemoryBlock {
  id: string;
  content: string;
  relevanceScore: number;
  source: 'long_term' | 'short_term';
}

/**
 * Short-term message for conversation context
 */
export interface ShortTermMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

/**
 * Prompt assembly structure for AI generation
 */
export interface PromptAssembly {
  system: {
    baseInstruction: string;
    interviewContext?: { resumeInfo?: string; jobDescription?: string };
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
    memoryStats: { longTermCount: number; shortTermCount: number };
  };
}

/**
 * Callback interface for AI provider streaming adapters.
 */
export interface AiStreamCallbacks {
  onDelta: (delta: unknown, generation: number) => void;
  onComplete: (answer: AiAnswer, generation: number) => void;
  onError: (error: unknown, generation: number) => void;
  onStreamFallback?: (fallback: unknown, generation: number) => void;
}

/**
 * Generation config passed to AI provider adapters.
 */
export interface AiGenerationConfig {
  generation: number;
  timeoutMs: { firstToken?: number; total: number };
  signal?: AbortSignal;
}

/**
 * Unified input for AI request orchestration.
 */
export interface UnifiedAiRequestInput {
  question: string;
  cardId?: string;
  evidence?: Evidence[];
  source: 'interview' | 'replay';
  sessionId?: string;
  requestId?: string;
}

/**
 * Updates to apply to a card after AI generation
 */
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
  model?: string;
  metadata?: Record<string, unknown>;
}
