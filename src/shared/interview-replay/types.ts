// Shared types for interview replay persistence and IPC contracts.

export type InterviewListOrder = 'asc' | 'desc';

export type InterviewSession = {
  id: string;
  title: string;
  description: string;
  interviewer: string;
  startedAt: number;
  endedAt: number | null;
  tags: string[];
  metadata: Record<string, unknown>;
};

export type InterviewCard = {
  cardId: string;
  interviewId: string;
  questionText: string;
  answerText?: string;
  summary?: string;
  keyPoints?: string[];
  explanation?: string;
  reasoning?: string;
  createdAt: number;
  tags?: string[];
  metadata?: Record<string, unknown>;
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
  /** 中文：生成该卡片结果时实际使用的模型。 */
  model?: string;
  /** 中文：生成该卡片结果的公共性能统计。 */
  performance?: {
    totalDurationMs: number;
    firstTokenLatencyMs?: number;
    lastDeltaAt?: number;
    streamDeltaCount: number;
    streamFallbackOccurred: boolean;
    promptTokens?: number;
  };
};

export type ReplayCardListItem = {
  cardId: string;
  interviewId: string;
  questionText: string;
  createdAt: number;
  answerStatus?: 'done' | 'partial';
  /** 卡片列表渲染所需的持久化元数据；包含复盘、回答状态和候选人实际回答。 */
  metadata?: Record<string, unknown>;
  /** Persisted input images for multimodal question previews. */
  inputImages?: string[];
};

export type ReplayCardDetail = {
  cardId: string;
  interviewId: string;
  summary?: string;
  keyPoints?: string[];
  explanation?: string;
  reasoning?: string;
  metadata?: Record<string, unknown>;
  inputImages?: string[];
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
  provider?: { id: string; displayName: string };
  /** 中文：生成该卡片结果时实际使用的模型。 */
  model?: string;
  /** 中文：生成该卡片结果的公共性能统计。 */
  performance?: {
    totalDurationMs: number;
    firstTokenLatencyMs?: number;
    lastDeltaAt?: number;
    streamDeltaCount: number;
    streamFallbackOccurred: boolean;
    promptTokens?: number;
  };
};

export type InterviewListQuery = {
  limit?: number;
  offset?: number;
  order?: InterviewListOrder;
  query?: string;
  tags?: string[];
};

export type InterviewCardQuery = {
  offset?: number;
  limit?: number;
  query?: string;
  tags?: string[];
};

export type InterviewSessionCreateInput = {
  id: string;
  title: string;
  description?: string;
  interviewer?: string;
  startedAt: number;
  endedAt?: number | null;
  tags?: string[];
  metadata?: Record<string, unknown>;
};

export type InterviewSessionUpdate = Partial<
  Pick<
    InterviewSession,
    'title' | 'description' | 'interviewer' | 'tags' | 'metadata' | 'endedAt'
  >
>;

export type InterviewCardCreateInput = {
  cardId: string;
  interviewId: string;
  questionText: string;
  createdAt: number;
  answerText?: string;
  summary?: string;
  keyPoints?: string[];
  explanation?: string;
  reasoning?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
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
  /** 中文：生成该卡片结果时实际使用的模型。 */
  model?: string;
  /** 中文：生成该卡片结果的公共性能统计。 */
  performance?: {
    totalDurationMs: number;
    firstTokenLatencyMs?: number;
    lastDeltaAt?: number;
    streamDeltaCount: number;
    streamFallbackOccurred: boolean;
    promptTokens?: number;
  };
};

export type InterviewCardUpdate = Partial<
  Pick<
    InterviewCard,
    | 'questionText'
    | 'answerText'
    | 'summary'
    | 'keyPoints'
    | 'explanation'
    | 'reasoning'
    | 'tags'
    | 'metadata'
    | 'inputImages'
    | 'finalTokenUsage'
    | 'provider'
    | 'model'
    | 'performance'
  >
>;
