import type { MemorySearchStatus } from 'lib/memory/contracts/MemoryProvider';
import { hasMeaningfulAnswer } from 'renderer/application/domain/ai/answerSemantics';
import type {
  CaptureDraft,
  InterviewMode,
} from 'renderer/application/domain/interviewMode/interviewModeTypes';
import {
  readAudioBindings,
  readUnboundAudioSegments,
} from 'renderer/application/domain/replay/audioBindings';
import { readInterviewerSessionReview } from 'renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata';
import type { SessionReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  AnswerViewModel,
  CardViewModel,
  InterviewProductStatus,
  InterviewViewState,
  PendingQuestion,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
// replayOverlayViewModel maps replay state into InterviewOverlay view state.
import type {
  InterviewCard,
  ReplayCardDetail,
} from 'shared/interview-replay/types';
import type { AiAnswerState } from '../../../domain/ai/contracts';
import { toFinalTokenUsage } from '../../../domain/ai/finalTokenUsage';

/** 复盘浮层 ViewState 构建参数；不携带任何组件实例或渲染副作用。 */
export type ReplayOverlayViewStateInput = {
  /** 当前会话及卡片的领域快照。 */
  replayViewState: InterviewReplayViewState;
  /** 当前选中的卡片 ID；为空时使用已加载卡片的最后一张。 */
  activeCardId: string | null;
  /** 当前待提交的用户问题。 */
  pendingQuestion: PendingQuestion | undefined;
  /** 当前远程 STT 捕获草稿。 */
  captureDraft?: CaptureDraft;
  /** 当前面试模式。 */
  interviewMode?: InterviewMode;
  /** 当前全局 AI 状态。 */
  aiState: AiAnswerState;
  /** 中文：并发卡片各自的任务生命周期状态；缺失时回退到当前任务状态。 */
  taskStateByCardId?: Map<string, AiAnswerState>;
  /** 当前全局错误状态。 */
  errorStatus: InterviewProductStatus | null;
};

/** 单张卡片 ViewModel 的来源快照；用于复用未受影响卡片的对象引用。 */
type CardViewModelCacheEntry = {
  /** 生成该 ViewModel 时使用的原始卡片引用。 */
  sourceCard: InterviewCard;
  /** 与该卡片真正相关的 AI 状态；不相关的全局状态记为 undefined。 */
  sourceAiState: AiAnswerState | undefined;
  /** 该卡片是否是当前活动卡片。 */
  isActive: boolean;
  /** 仅活动卡片使用的详情引用。 */
  activeCardDetail: ReplayCardDetail | null | undefined;
  /** 可直接交给 UI 的卡片 ViewModel。 */
  viewModel: CardViewModel;
};

/** 复盘 ViewModel 构建器的请求级缓存；只缓存引用，不改变领域数据。 */
type ReplayOverlayViewModelCache = {
  /** 按卡片 ID 保存上一轮可复用的 ViewModel。 */
  cards: Map<string, CardViewModelCacheEntry>;
  /** 上一次投影使用的 session metadata 引用。 */
  metadata?: Record<string, unknown>;
  /** 与 metadata 引用对应的会话级 UI 投影。 */
  metadataProjection?: ReturnType<typeof projectReplaySessionMetadata>;
};

/** 复盘 ViewModel 构建器；让高频 AI 增量只重建真正变化的卡片。 */
export type ReplayOverlayViewModelBuilder = {
  /** 根据最新领域快照生成可供浮层渲染的 ViewState。 */
  build: (input: ReplayOverlayViewStateInput) => InterviewViewState;
};

const resolveCardAiStateForCache = (
  /** 当前卡片 ID。 */
  cardId: string,
  /** 当前卡片解析到的 AI 状态。 */
  aiState: AiAnswerState
): AiAnswerState | undefined => {
  const stateCardId = 'cardId' in aiState ? aiState.cardId : undefined;
  return stateCardId && stateCardId !== cardId ? undefined : aiState;
};

const buildReplayOverlayViewStateInternal = (
  /** 当前 ViewState 构建参数。 */
  input: ReplayOverlayViewStateInput,
  /** 可选请求级缓存；无缓存时保持原有纯函数行为。 */
  cache?: ReplayOverlayViewModelCache
): InterviewViewState => {
  const {
    replayViewState,
    activeCardId,
    pendingQuestion,
    captureDraft,
    interviewMode = 'interviewee',
    aiState,
    taskStateByCardId,
    errorStatus,
  } = input;
  const cards = replayViewState.cards;
  const activeCardDetail = replayViewState.activeCardDetail;
  const fallbackCardId =
    cards.length > 0 ? cards[cards.length - 1].cardId : null;
  const resolvedActiveCardId = activeCardId ?? fallbackCardId;
  const nextCardCache = new Map<string, CardViewModelCacheEntry>();
  const cardModels = cards.map(card => {
    const cardAiState = taskStateByCardId?.get(card.cardId) ?? aiState;
    const sourceAiState = resolveCardAiStateForCache(card.cardId, cardAiState);
    const isActive = card.cardId === resolvedActiveCardId;
    const cardDetail = isActive ? activeCardDetail : undefined;
    const previous = cache?.cards.get(card.cardId);
    if (
      previous &&
      previous.sourceCard === card &&
      previous.sourceAiState === sourceAiState &&
      previous.isActive === isActive &&
      previous.activeCardDetail === cardDetail
    ) {
      nextCardCache.set(card.cardId, previous);
      return previous.viewModel;
    }
    const viewModel = toCardViewModel(
      card,
      resolvedActiveCardId,
      activeCardDetail,
      cardAiState,
      previous?.sourceCard === card
        ? previous.viewModel.audioBindings
        : undefined,
      previous?.sourceCard === card
    );
    nextCardCache.set(card.cardId, {
      sourceCard: card,
      sourceAiState,
      isActive,
      activeCardDetail: cardDetail,
      viewModel,
    });
    return viewModel;
  });
  if (cache) {
    cache.cards = nextCardCache;
  }

  // Compute overlay status from ALL cards, not just active one.
  // This ensures concurrent multi-card streaming shows correct status.
  const overallStatus = resolveOverallStatus(
    aiState,
    taskStateByCardId,
    errorStatus
  );
  const metadata = replayViewState.selectedSession?.metadata;
  const sessionMetadataProjection =
    cache?.metadataProjection && cache.metadata === metadata
      ? cache.metadataProjection
      : projectReplaySessionMetadata(metadata);
  if (cache && (!cache.metadataProjection || cache.metadata !== metadata)) {
    cache.metadata = metadata;
    cache.metadataProjection = sessionMetadataProjection;
  }
  return {
    status: overallStatus,
    stt: { status: 'idle' },
    ai: aiState,
    pendingQuestion,
    interviewMode,
    captureDraft,
    boundAudioTranscription: replayViewState.boundAudioTranscription,
    ...sessionMetadataProjection,
    cards: {
      all: cardModels,
      activeCardId: resolvedActiveCardId,
      totalCount: replayViewState.cardsTotalCount,
      hasMore: replayViewState.cardsHasMore,
    },
    taskStateByCardId,
  };
};

/** 保持对外纯函数 API；需要引用复用时由生产 Hook 使用请求级构建器。 */
export const buildReplayOverlayViewState = (
  /** 当前 ViewState 构建参数。 */
  input: ReplayOverlayViewStateInput
): InterviewViewState => buildReplayOverlayViewStateInternal(input);

/** 创建与单个 Replay 页面生命周期绑定的 ViewModel 缓存。 */
export const createReplayOverlayViewModelBuilder =
  (): ReplayOverlayViewModelBuilder => {
    const cache: ReplayOverlayViewModelCache = {
      cards: new Map(),
    };
    return {
      build: input => buildReplayOverlayViewStateInternal(input, cache),
    };
  };

const resolveSessionReview = (
  metadata: Record<string, unknown> | undefined
): SessionReviewMetadata | undefined => {
  const value = metadata?.review;
  return value && typeof value === 'object'
    ? (value as SessionReviewMetadata)
    : undefined;
};

/** 将 session 持久化 metadata 一次性投影为 UI 可消费字段。 */
export const projectReplaySessionMetadata = (
  metadata: Record<string, unknown> | undefined
): Pick<
  InterviewViewState,
  'sessionReview' | 'interviewerSessionReview' | 'unboundAudioSegments'
> => ({
  sessionReview: resolveSessionReview(metadata),
  interviewerSessionReview: readInterviewerSessionReview(metadata),
  unboundAudioSegments: readUnboundAudioSegments(metadata),
});

const toCardViewModel = (
  /** 当前原始卡片快照。 */
  card: InterviewCard,
  /** 当前浮层活动卡片 ID。 */
  activeCardId: string | null,
  /** 活动卡片的详情快照。 */
  activeCardDetail: ReplayCardDetail | null | undefined,
  /** 当前卡片应使用的 AI 状态。 */
  aiState: AiAnswerState,
  /** 上一轮相同原始卡片的音频绑定引用。 */
  previousAudioBindings?: CardViewModel['audioBindings'],
  /** 是否可以安全复用上一轮音频绑定引用。 */
  reusePreviousAudioBindings = false
): CardViewModel => ({
  cardId: card.cardId,
  questionText: card.questionText,
  answer: toAnswerFromCard(card, activeCardId, activeCardDetail, aiState),
  ...(resolveReplayCardAnswerStatus(card)
    ? { answerStatus: resolveReplayCardAnswerStatus(card) }
    : {}),
  ...(resolveCandidateAnswerText(card)
    ? { candidateAnswerText: resolveCandidateAnswerText(card) }
    : {}),
  ...(resolveCardReview(card) ? { review: resolveCardReview(card) } : {}),
  ...(resolveInterviewerAssessment(card)
    ? { interviewerAssessment: resolveInterviewerAssessment(card) }
    : {}),
  ...(resolveInterviewerNextQuestionDraft(card)
    ? { nextQuestionDraft: resolveInterviewerNextQuestionDraft(card) }
    : {}),
  audioBindings: reusePreviousAudioBindings
    ? previousAudioBindings
    : readAudioBindings(card.metadata),
  isActive: card.cardId === activeCardId,
  ...(card.inputImages ? { inputImages: card.inputImages } : {}),
  ...(card.finalTokenUsage ? { finalTokenUsage: card.finalTokenUsage } : {}),
  ...(card.provider ? { provider: card.provider } : {}),
  ...(card.performance ? { performance: card.performance } : {}),
});

const resolveReplayCardAnswerStatus = (
  card: InterviewCard
): CardViewModel['answerStatus'] | undefined => {
  const metadata = card.metadata;
  if (!metadata || typeof metadata !== 'object') {
    return undefined;
  }
  const status = (metadata as Record<string, unknown>).answerStatus;
  if (status === 'partial') {
    return 'partial';
  }
  if (status === 'done') {
    return 'done';
  }
  return undefined;
};

const resolveCandidateAnswerText = (
  card: InterviewCard
): string | undefined => {
  const metadata = card.metadata;
  if (!metadata || typeof metadata !== 'object') {
    return undefined;
  }
  const value = (metadata as Record<string, unknown>).candidateAnswerText;
  return typeof value === 'string' && value.trim().length > 0
    ? value
    : undefined;
};

const resolveCardReview = (
  card: InterviewCard
): CardViewModel['review'] | undefined => {
  const metadata = card.metadata;
  if (!metadata || typeof metadata !== 'object') {
    return undefined;
  }
  const review = (metadata as Record<string, unknown>).review;
  if (!review || typeof review !== 'object') {
    return undefined;
  }
  const record = review as Record<string, unknown>;
  const status = record.status;
  if (
    status !== 'idle' &&
    status !== 'generating' &&
    status !== 'ready' &&
    status !== 'stale' &&
    status !== 'error'
  ) {
    return undefined;
  }
  return review as CardViewModel['review'];
};

const resolveInterviewerAssessment = (
  card: InterviewCard
): CardViewModel['interviewerAssessment'] | undefined => {
  const metadata = card.metadata;
  if (!metadata || typeof metadata !== 'object') {
    return undefined;
  }
  const assessment = (metadata as Record<string, unknown>)
    .interviewerAssessment;
  if (!assessment || typeof assessment !== 'object') {
    return undefined;
  }
  const status = (assessment as Record<string, unknown>).status;
  if (
    status !== 'generating' &&
    status !== 'ready' &&
    status !== 'stale' &&
    status !== 'error'
  ) {
    return undefined;
  }
  return assessment as CardViewModel['interviewerAssessment'];
};

const resolveInterviewerNextQuestionDraft = (
  card: InterviewCard
): CardViewModel['nextQuestionDraft'] | undefined => {
  const metadata = card.metadata;
  if (!metadata || typeof metadata !== 'object') {
    return undefined;
  }
  const draft = (metadata as Record<string, unknown>).nextQuestionDraft;
  if (!draft || typeof draft !== 'object') {
    return undefined;
  }
  const status = (draft as Record<string, unknown>).status;
  if (
    status !== 'generating' &&
    status !== 'ready' &&
    status !== 'confirmed' &&
    status !== 'error'
  ) {
    return undefined;
  }
  return draft as CardViewModel['nextQuestionDraft'];
};

const toAnswerFromCard = (
  card: InterviewCard,
  activeCardId: string | null,
  activeCardDetail: ReplayCardDetail | null | undefined,
  aiState: AiAnswerState
): AnswerViewModel | undefined => {
  /**
   * 【ViewModel防御性检查】
   * 如果aiState包含cardId，确保它与当前卡片匹配。
   * 这防止了fallback到错误aiState时的数据错位。
   */
  const stateCardId = 'cardId' in aiState ? aiState.cardId : undefined;
  if (stateCardId !== undefined && stateCardId !== card.cardId) {
    // aiState属于不同卡片，忽略它
    // 继续检查卡片的持久化数据
    const hasStructuredFields =
      typeof card.summary === 'string' ||
      Array.isArray(card.keyPoints) ||
      typeof card.explanation === 'string';
    const summary = hasStructuredFields
      ? (card.summary ?? '')
      : (card.summary ?? card.answerText ?? '');
    const keyPoints = card.keyPoints ?? [];
    const explanation = card.explanation ?? '';
    const reasoning = card.reasoning ?? '';
    const answer = { summary, keyPoints, explanation, reasoning };
    if (!hasMeaningfulAnswer(answer)) {
      return undefined;
    }
    return {
      ...answer,
      ...resolveContextUsage(card.metadata),
      ...(card.finalTokenUsage ? { usage: card.finalTokenUsage } : {}),
      ...(card.provider ? { provider: card.provider } : {}),
      ...(card.performance ? { performance: card.performance } : {}),
      ...(resolveMemorySearchStatus(card.metadata)
        ? { memorySearchStatus: resolveMemorySearchStatus(card.metadata) }
        : {}),
    };
  }

  // For ANY card in streaming state, show the partial answer
  // This supports concurrent multi-card streaming where non-active cards still stream
  if (aiState.status === 'streaming') {
    const partial = aiState.partialAnswer;
    return {
      summary: partial.summary ?? '',
      keyPoints: partial.keyPoints ?? [],
      explanation: partial.explanation ?? '',
      reasoning: partial.reasoning ?? '',
      ...(resolveMemorySearchStatus(card.metadata)
        ? { memorySearchStatus: resolveMemorySearchStatus(card.metadata) }
        : {}),
    };
  }

  // For stopped state with partial answer, show it
  if (aiState.status === 'stopped' && aiState.answer) {
    const answer = aiState.answer;
    return {
      summary: answer.summary ?? '',
      keyPoints: answer.keyPoints ?? [],
      explanation: answer.explanation ?? '',
      reasoning: answer.reasoning ?? '',
      ...(answer.contextUsage ? { contextUsage: answer.contextUsage } : resolveContextUsage(card.metadata)),
      ...(answer.memorySearchStatus || resolveMemorySearchStatus(card.metadata)
        ? {
            memorySearchStatus:
              answer.memorySearchStatus ??
              resolveMemorySearchStatus(card.metadata),
          }
        : {}),
    };
  }

  // For completed state, use the final answer
  if (aiState.status === 'completed') {
    const answer = aiState.answer;
    return {
      summary: answer.summary ?? '',
      keyPoints: answer.keyPoints ?? [],
      explanation: answer.explanation ?? '',
      reasoning: answer.reasoning ?? '',
      ...(answer.contextUsage ? { contextUsage: answer.contextUsage } : resolveContextUsage(card.metadata)),
      ...(answer.memorySearchStatus || resolveMemorySearchStatus(card.metadata)
        ? {
            memorySearchStatus:
              answer.memorySearchStatus ??
              resolveMemorySearchStatus(card.metadata),
          }
        : {}),
      ...(answer.usage
        ? {
            usage: toFinalTokenUsage(answer.usage),
          }
        : {}),
      ...(answer.provider ? { provider: answer.provider } : {}),
      ...(answer.performance ? { performance: answer.performance } : {}),
    };
  }
  if (card.cardId === activeCardId && activeCardDetail) {
    const answer = {
      summary: activeCardDetail.summary ?? '',
      keyPoints: activeCardDetail.keyPoints ?? [],
      explanation: activeCardDetail.explanation ?? '',
      reasoning: activeCardDetail.reasoning ?? '',
    };
    if (hasMeaningfulAnswer(answer)) {
      return {
        ...answer,
        ...resolveContextUsage(activeCardDetail.metadata ?? card.metadata),
        ...(activeCardDetail.finalTokenUsage
          ? { usage: activeCardDetail.finalTokenUsage }
          : {}),
        ...(activeCardDetail.provider
          ? { provider: activeCardDetail.provider }
          : {}),
        ...(activeCardDetail.performance
          ? { performance: activeCardDetail.performance }
          : {}),
        ...(resolveMemorySearchStatus(
          activeCardDetail.metadata ?? card.metadata
        )
          ? {
              memorySearchStatus: resolveMemorySearchStatus(
                activeCardDetail.metadata ?? card.metadata
              ),
            }
          : {}),
      };
    }
  }
  const hasStructuredFields =
    typeof card.summary === 'string' ||
    Array.isArray(card.keyPoints) ||
    typeof card.explanation === 'string';
  const summary = hasStructuredFields
    ? (card.summary ?? '')
    : (card.summary ?? card.answerText ?? '');
  const keyPoints = card.keyPoints ?? [];
  const explanation = card.explanation ?? '';
  const reasoning = card.reasoning ?? '';
  const answer = { summary, keyPoints, explanation, reasoning };
  if (!hasMeaningfulAnswer(answer)) {
    return undefined;
  }
  return {
    ...answer,
    ...resolveContextUsage(card.metadata),
    ...(card.finalTokenUsage ? { usage: card.finalTokenUsage } : {}),
    ...(card.provider ? { provider: card.provider } : {}),
    ...(card.performance ? { performance: card.performance } : {}),
    ...(resolveMemorySearchStatus(card.metadata)
      ? { memorySearchStatus: resolveMemorySearchStatus(card.metadata) }
      : {}),
  };
};

const resolveMemorySearchStatus = (
  /** 中文：持久化卡片的 metadata 外部输入。 */
  metadata: unknown
): MemorySearchStatus | undefined => {
  if (!metadata || typeof metadata !== 'object') {
    return undefined;
  }
  return (metadata as Record<string, unknown>).memorySearchStatus === 'degraded'
    ? 'degraded'
    : undefined;
};

const resolveOverlayStatus = (
  aiState: AiAnswerState,
  errorStatus: InterviewProductStatus | null
): InterviewProductStatus => {
  if (errorStatus) {
    return errorStatus;
  }
  if (aiState.status === 'requesting' || aiState.status === 'streaming') {
    return 'awaiting_ai';
  }
  if (aiState.status === 'completed' || aiState.status === 'stopped') {
    return 'generated';
  }
  return 'idle';
};

/**
 * Resolves overall overlay status considering ALL cards, not just active one.
 * This is critical for concurrent multi-card streaming where any card may be streaming.
 * Priority: error > streaming > completed > idle
 */
const resolveOverallStatus = (
  activeAiState: AiAnswerState,
  taskStateByCardId: Map<string, AiAnswerState> | undefined,
  errorStatus: InterviewProductStatus | null
): InterviewProductStatus => {
  // First check for errors
  if (errorStatus) {
    return errorStatus;
  }

  // Check all cards' states
  // 中文：优先使用每张卡片的任务状态；没有卡片状态时再看当前任务。
  let allStates: AiAnswerState[];
  if (taskStateByCardId && taskStateByCardId.size > 0) {
    allStates = Array.from(taskStateByCardId.values());
  } else if (activeAiState.status !== 'idle') {
    // 中文：当前任务状态用于刚创建卡片、状态表尚未同步的短暂窗口。
    allStates = [activeAiState];
  } else {
    // Both are idle - check for edge case where card was just created
    // 中文：当前任务和卡片任务状态表都为空。
    return 'idle';
  }

  // Priority 1: If any card is streaming/requesting, show awaiting_ai (blue)
  // This is the most important state for concurrent streaming
  const anyStreaming = allStates.some(
    s => s.status === 'requesting' || s.status === 'streaming'
  );
  if (anyStreaming) {
    return 'awaiting_ai';
  }

  // Priority 2: If any card has error, show error
  const anyFailed = allStates.some(s => s.status === 'failed');
  if (anyFailed) {
    return 'retryable_error';
  }

  // Priority 3: If any card is completed/stopped, show generated
  const anyCompleted = allStates.some(
    s => s.status === 'completed' || s.status === 'stopped'
  );
  if (anyCompleted) {
    return 'generated';
  }

  return 'idle';
};

/** 中文：旧卡片无上下文统计时保持未知，不从当前设置推测。 */
const resolveContextUsage = (metadata: unknown): Partial<AnswerViewModel> => {
  if (!metadata || typeof metadata !== 'object') return {};
  const value = (metadata as Record<string, unknown>).contextUsage;
  if (!value || typeof value !== 'object') return {};
  const item = value as AnswerViewModel['contextUsage'];
  if (!item || typeof item.interviewContext !== 'boolean' || typeof item.shortTermTurns !== 'number' || typeof item.knowledgeChunks !== 'number' || !item.estimatedTokens) return {};
  return { contextUsage: item };
};
