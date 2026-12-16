// Snapshot type for interview cards in the application layer.
import type { AiPerformanceMetrics } from '../../domain/ai/contracts';
import type { MemorySearchStatus } from 'lib/memory/contracts/MemoryProvider';

/**
 * Minimal stable representation of a card for memory/context assembly.
 */
export type InterviewCardSnapshot = {
  /** 中文：卡片所属的面试会话，用于隔离持久化上下文。 */
  interviewId?: string;
  cardId: string;
  questionText: string;
  answerText?: string;
  answerStatus?: 'done' | 'partial';
  summary?: string;
  keyPoints?: string[];
  explanation?: string;
  reasoning?: string;
  createdAt: number;
  /** Persisted input images for multimodal questions */
  inputImages?: string[];
  /** Final token usage from AI response */
  finalTokenUsage?: {
    input: number;
    output: number;
    textInputTokens?: number;
    imageInputTokens?: number;
    audioInputTokens?: number;
    videoInputTokens?: number;
    cachedInputTokens?: number;
    rawUsagePayload?: unknown;
  };
  /** AI provider used for generation */
  provider?: { id: string; displayName: string };
  /** AI model used for generation */
  model?: string;
  /** Performance metrics for AI generation */
  performance?: AiPerformanceMetrics;
  /** 中文：当前回答是否因长期检索降级而未使用知识资料。 */
  memorySearchStatus?: MemorySearchStatus;
  /** 中文：本次请求实际选择内容的文本用量估算。 */
  contextUsage?: import('lib/ai/taskSpecs/interviewContextUsage').InterviewContextUsage;
};
