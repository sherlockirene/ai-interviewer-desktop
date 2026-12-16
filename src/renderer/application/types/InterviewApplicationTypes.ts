import type { NextQuestionGenerationIntent } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import type { NextQuestionDifficulty } from 'lib/ai/taskSpecs/nextQuestionContext';
import type { MemorySearchStatus } from 'lib/memory/contracts/MemoryProvider';
import type { CardReviewMetadata } from '../domain/replay/review/types';

/**
 * Answer model tailored for the renderer UI to display.
 */
export type AnswerViewModel = {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  /** Token usage from the AI response */
  usage?: {
    input: number;
    output: number;
    textInputTokens?: number;
    imageInputTokens?: number;
    audioInputTokens?: number;
    videoInputTokens?: number;
    cachedInputTokens?: number;
    rawUsagePayload?: unknown;
  };
  /** AI provider info for display (optional) */
  provider?: { id: string; displayName: string };
  /** AI model used for generation */
  model?: string;
  /** Performance metrics for AI generation */
  performance?: {
    totalDurationMs: number;
    firstTokenLatencyMs?: number;
    lastDeltaAt?: number;
    streamDeltaCount: number;
    streamFallbackOccurred: boolean;
    promptTokens?: number;
  };
  /** 中文：当前答案是否因长期检索降级而未使用知识资料。 */
  memorySearchStatus?: MemorySearchStatus;
  /** 中文：最终发送内容的上下文占比估算。 */
  contextUsage?: import('lib/ai/taskSpecs/interviewContextUsage').InterviewContextUsage;
};

/**
 * Pending question captured from STT before user acceptance.
 */
export type PendingQuestion = {
  text: string;
  source: 'stt' | 'user';
  timestamp: number;
};

/**
 * Card view model for UI rendering.
 */
export type CardViewModel = {
  cardId: string;
  questionText: string;
  answer?: AnswerViewModel;
  answerStatus?: 'done' | 'partial';
  /** 候选人实际回答文本；第一版来自手动录入，缺失时 UI 不展示表现优缺点评价。 */
  candidateAnswerText?: string;
  /** 单卡复盘结果；来源于 card.metadata.review，缺失时表示尚未生成复盘。 */
  review?: Partial<CardReviewMetadata> & {
    /** 单卡复盘状态；ready 可展示结果，stale 表示需要重新生成。 */
    status: 'idle' | 'generating' | 'ready' | 'stale' | 'error';
  };
  /** 面试官模式单题评分；来源于 card.metadata.interviewerAssessment。 */
  interviewerAssessment?: InterviewerAssessmentMetadata;
  /** 面试官模式下一题建议草稿；来源于 card.metadata.nextQuestionDraft。 */
  nextQuestionDraft?: NextQuestionDraft;
  /** 卡片已绑定的音频片段；用于提示本题是否已有问题/回答音频证据。 */
  audioBindings?: CardAudioBindings;
  isActive: boolean;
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
  performance?: {
    totalDurationMs: number;
    firstTokenLatencyMs?: number;
    lastDeltaAt?: number;
    streamDeltaCount: number;
    streamFallbackOccurred: boolean;
    promptTokens?: number;
  };
};

/**
 * Accepted pending question mapped to a newly created card.
 */
export type AcceptedPendingQuestion = {
  cardId: string;
  questionText: string;
  timestamp: number;
};

export type AiRetryContext = {
  source?: 'interview' | 'replay';
  sessionId?: string;
  clientTraceId?: string;
};

/**
 * Product-level UI status contract for stable rendering decisions.
 */
export type InterviewProductStatus =
  | 'idle'
  | 'capturing'
  | 'awaiting_ai'
  | 'generated'
  | 'permission_denied'
  | 'provider_not_configured'
  | 'retryable_error'
  | 'fatal_error'
  | 'ai_timeout'
  | 'provider_error'
  | 'unknown_error';

/**
 * STT track state for continuous listening and transcript updates.
 */
export type SttState = {
  /** Stable: STT state identifier for UI rendering. */
  status: 'idle' | 'listening';
  /** 当前启停操作；用于在音频 IO 完成前锁定重复操作。 */
  operation?: 'idle' | 'starting' | 'stopping';
  /** Extensible: optional partial transcript for live display. */
  partialText?: string;
  /** Extensible: most recent finalized transcript snippet. */
  finalText?: string;
  /** Extensible: formatted transcript for alternate display. */
  formattedFinalText?: string;
  /** Stable: preferred question display mode. */
  questionDisplayMode?: 'raw' | 'formatted';
  /** Sentence-mode window size in seconds. */
  windowDurationSec?: number;
  /** Current buffered seconds in the sentence window. */
  windowBufferedSec?: number;
  /** True while commit-window request is in flight. */
  commitInFlight?: boolean;
  /** True when the last explicit commit-window attempt failed. */
  commitFailed?: boolean;
  /** Last successful commit timestamp (epoch ms). */
  lastCommitAt?: number;
};

/**
 * Stream phase model for AI generation lifecycle.
 */
export type AiStreamPhase =
  | 'streaming'
  | 'fallback_batch'
  | 'cancelled_partial'
  | 'completed';

import type { AiQuestionInput } from 'lib/ai/types';
import type { AiAnswerState } from '../../domain/ai/contracts';
import type {
  CaptureDraft,
  InterviewMode,
} from '../domain/interviewMode/interviewModeTypes';
import type {
  AudioBindingSegment,
  AudioBindingSlot,
  BoundAudioTranscriptionState,
  CardAudioBindings,
  LocalAudioSegmentInput,
  ReplayAudioSegment,
  UnboundAudioSegment,
} from '../domain/replay/audioBindings';
import type {
  InterviewerAssessmentMetadata,
  InterviewerSessionReviewMetadata,
  NextQuestionDraft,
} from '../domain/replay/interviewerReview/types';
import type { SessionReviewMetadata } from '../domain/replay/review/types';

/**
 * UI-facing view state that combines STT and AI tracks.
 */
export type InterviewViewState = {
  /** Stable: product-level UI status contract. */
  status: InterviewProductStatus;
  /** Stable: STT track view state. */
  stt: SttState;
  /** Stable: AI track view state using unified Domain type. */
  ai: AiAnswerState;
  /** Optional: pending STT question waiting for acceptance. */
  pendingQuestion?: PendingQuestion;
  /** 当前面试模式；默认 interviewee，决定音频语义和提交行为。 */
  interviewMode?: InterviewMode;
  /** remote STT 形成的中性待提交草稿；兼容期可映射为 pendingQuestion。 */
  captureDraft?: CaptureDraft;
  /** 绑定音频文件转写任务；UI 仅消费状态，不直接访问领域服务。 */
  boundAudioTranscription?: BoundAudioTranscriptionState;
  /** 当前会话的候选人整轮复盘展示模型。 */
  sessionReview?: SessionReviewMetadata;
  /** 当前会话的面试官整轮评价展示模型。 */
  interviewerSessionReview?: InterviewerSessionReviewMetadata;
  /** 当前会话尚未绑定到卡片的音频片段。 */
  unboundAudioSegments?: UnboundAudioSegment[];
  /** Optional: newly accepted pending question card info. */
  acceptedPendingQuestion?: AcceptedPendingQuestion;
  /** Card list and active card from repository. */
  cards?: {
    all: CardViewModel[];
    activeCardId: string | null;
    totalCount: number;
    hasMore: boolean;
  };
  /**
   * Optional: Per-card AI state for concurrent multi-card streaming.
   * When provided, enables independent status tracking for each card's timeline.
   */
  /** 中文：各卡片独立的 AI 任务生命周期；正文由对应 Presentation Store 提供。 */
  taskStateByCardId?: Map<string, AiAnswerState>;
};

/**
 * User intents that the UI sends to the application layer.
 */
export type InterviewUserAction =
  | { type: 'STT_START' }
  | { type: 'STT_STOP' }
  | { type: 'STT_WINDOW_COMMIT' }
  | { type: 'STT_WINDOW_DEBUG_REFINE' }
  | {
      type: 'STT_WINDOW_PREVIEW';
      mode?: 'play' | 'pause';
      startSeconds?: number;
    }
  | { type: 'RESET_STT' }
  | { type: 'CLEAR_STT_TRANSCRIPT' }
  | { type: 'TOGGLE_QUESTION_FORMAT' }
  | { type: 'CAPTURE_SCREENSHOT_FOR_QUESTION' }
  | {
      type: 'SET_INTERVIEW_MODE';
      /** 目标面试模式；切换时不得复用上一模式的草稿语义。 */
      mode: InterviewMode;
    }
  | {
      type: 'SET_CAPTURE_DRAFT';
      /** remote STT 或用户编辑形成的中性捕获草稿。 */
      draft: CaptureDraft;
    }
  | { type: 'DISMISS_CAPTURE_DRAFT' }
  | {
      type: 'SUBMIT_CAPTURE_DRAFT';
      /** 需要提交的草稿；缺失时由 action 层读取当前草稿状态。 */
      draft?: CaptureDraft;
    }
  | {
      type: 'BIND_LOCAL_AUDIO_SEGMENT';
      /** 已完成的本地音频片段引用；由音频捕获链路产出，不包含原始音频内容。 */
      segment: LocalAudioSegmentInput;
      /** 可选目标卡片 ID；缺失时使用当前 activeCardId。 */
      cardId?: string;
    }
  | {
      type: 'REBIND_UNBOUND_AUDIO_SEGMENT';
      /** session metadata 中待恢复片段的 ID。 */
      segmentId: string;
      /** 用户明确选择的目标卡片 ID。 */
      cardId: string;
    }
  | {
      type: 'PLAY_AUDIO_BINDING';
      /** 可播放的已绑定或待绑定音频引用；播放时只读取 storageRef。 */
      segment: ReplayAudioSegment;
    }
  | {
      type: 'PAUSE_AUDIO_BINDING';
      /** 需要暂停的音频片段；用于避免误停其他片段。 */
      segment: ReplayAudioSegment;
    }
  | {
      type: 'DELETE_AUDIO_BINDING';
      /** 被删除音频所在的卡片 ID。 */
      cardId: string;
      /** 被删除音频所在的 metadata.audioBindings 槽位。 */
      slot: AudioBindingSlot;
      /** 被删除的音频片段引用；删除文件时只使用 storageRef。 */
      segment: AudioBindingSegment;
    }
  | {
      type: 'TRANSCRIBE_BOUND_AUDIO_SEGMENT';
      /** 目标卡片 ID。 */
      cardId: string;
      /** 当前片段所属的业务槽。 */
      slot: AudioBindingSlot;
      /** 用户明确选择的片段 ID；动作不携带文件路径。 */
      segmentId: string;
    }
  | {
      type: 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT';
      /** 目标卡片 ID。 */
      cardId: string;
      /** 当前片段所属的业务槽。 */
      slot: AudioBindingSlot;
      /** 需要忽略已有缓存并重新识别的片段 ID。 */
      segmentId: string;
    }
  | {
      type: 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT';
      /** 目标卡片 ID。 */
      cardId: string;
      /** 需要串行处理剩余片段的业务槽。 */
      slot: AudioBindingSlot;
    }
  | { type: 'CANCEL_BOUND_AUDIO_TRANSCRIPTION' }
  | {
      type: 'DELETE_UNBOUND_AUDIO_SEGMENT';
      /** 待从 session metadata 和磁盘中删除的未绑定音频。 */
      segment: UnboundAudioSegment;
    }
  | { type: 'SET_PENDING_QUESTION'; text: string; source: 'user' }
  // AI question input is provided by the UI; STT is only a candidate source.
  | {
      type: 'AI_REQUEST_ANSWER';
      question: string;
      cardId?: string;
      forceCreateCard?: boolean;
      /** 中文：自动定稿问题在 AI 并发满载时排队，保持题目不丢失。 */
      queueWhenBusy?: boolean;
      /** 中文：自动语音问题要求取得确认后的当前轮转写才能请求 AI。 */
      requireFinalizedStt?: boolean;
      /** 中文：失败重试沿用原问题 ID，隔离同一 STT 会话内的其他录音轮次。 */
      replayEvidenceRecoveryId?: string;
      /** 中文：失败重试的录音会话身份；不随 STT 停止重开而改变。 */
      replayEvidenceSttSessionIdentity?: string | null;
      /** 中文：失败录音原来所在的活动卡片；切换目标时不得重绑。 */
      replayEvidenceCardId?: string | null;
      aiInput?: AiQuestionInput;
      retryContext?: AiRetryContext;
    }
  | {
      /** 中文：用户放弃失败问题时释放该轮暂存的音频证据。 */
      type: 'DISCARD_REPLAY_AUDIO_EVIDENCE';
      /** 中文：需要清理的失败问题 ID。 */
      recoveryId: string;
    }
  | { type: 'AI_CANCEL_ANSWER' }
  | { type: 'RESET_AI' }
  | {
      type: 'ACCEPT_PENDING_QUESTION';
      mode?: 'create' | 'reuse';
      /** 中文：发送开始时捕获的 Pending 时间戳；不匹配当前草稿时忽略旧动作。 */
      expectedTimestamp?: number;
    }
  | {
      type: 'DISMISS_PENDING_QUESTION';
      /** 中文：发送开始时捕获的 Pending 时间戳；不匹配当前草稿时忽略旧动作。 */
      expectedTimestamp?: number;
    }
  | {
      type: 'PREPARE_PENDING_QUESTION_SEND';
      /** 中文：发送瞬间捕获的 Pending 时间戳；用于保护并发产生的新草稿。 */
      expectedTimestamp?: number;
    }
  | { type: 'UNDO_STT_APPEND' }
  | { type: 'RESET_ALL' }
  // Card CRUD intents.
  | { type: 'CREATE_CARD'; questionText: string }
  | { type: 'DELETE_CARD'; cardId: string }
  | {
      type: 'UPDATE_CANDIDATE_ANSWER';
      /** 被录入实际回答的卡片 ID；缺失卡片时由 replay service 跳过。 */
      cardId: string;
      /** 候选人实际回答文本；第一版来源于用户手动输入。 */
      text: string;
    }
  | {
      type: 'GENERATE_CARD_REVIEW';
      /** 需要独立生成复盘评价的卡片 ID。 */
      cardId: string;
      /** true 表示用户显式重新生成，必须绕过已有 ready 结果。 */
      force?: boolean;
    }
  | {
      /** 取消当前卡片正在执行的单卡复盘或评分 AI 请求。 */
      type: 'CANCEL_CARD_REVIEW';
      /** 当前生成中的卡片 ID。 */
      cardId: string;
    }
  | {
      /** 基于本轮已完成单卡复盘结果生成整场复盘。 */
      type: 'GENERATE_SESSION_REVIEW';
    }
  | {
      /** 取消当前本轮复盘生成流程；无进行中任务时为幂等空操作。 */
      type: 'CANCEL_REVIEW_GENERATION';
    }
  | {
      /** 确认面试官模式下一题草稿，并用草稿题目创建下一张卡。 */
      type: 'CONFIRM_NEXT_QUESTION_DRAFT';
    }
  | {
      /** 按用户选择生成追问或换题草稿。 */
      type: 'REGENERATE_NEXT_QUESTION_DRAFT';
      /** 用户明确选择的草稿生成方向。 */
      nextQuestionIntent: NextQuestionGenerationIntent;
      /** 用户选择的面试难度。 */
      difficulty?: NextQuestionDifficulty;
    }
  | {
      /** 取消当前卡片正在执行的下一题换题 AI 请求。 */
      type: 'CANCEL_NEXT_QUESTION_DRAFT_GENERATION';
    }
  | {
      type: 'UPDATE_CARD';
      cardId: string;
      questionText?: string;
      answerText?: string;
    }
  // Card navigation intents.
  | { type: 'NAVIGATE_PREV_CARD' }
  | { type: 'NAVIGATE_NEXT_CARD' }
  | { type: 'SELECT_CARD'; cardId: string };
