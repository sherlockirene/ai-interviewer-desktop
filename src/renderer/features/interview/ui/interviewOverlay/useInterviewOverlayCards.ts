// Hook that derives card display data from the application view state.
import { useCallback, useMemo, useRef } from 'react';

import type { AiUsage } from 'lib/ai/types';
import { hasMeaningfulAnswer } from 'renderer/application/domain/ai/answerSemantics';
import type {
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { AiAnswerState } from 'renderer/domain/ai/contracts';
import type { AnswerPayload } from '../AnswerArea';

const mapUsageToFinalTokenUsage = (
  usage: AiUsage | undefined
): { input: number; output: number } | undefined => {
  if (!usage) return undefined;
  return {
    input: usage.inputQuantity ?? 0,
    output: usage.outputQuantity ?? 0,
  };
};

export type UseInterviewOverlayCardsInput = {
  viewState: InterviewViewState;
  onUserAction: (action: InterviewUserAction) => void;
  aiState?: AiAnswerState | null;
  /** 中文：每张卡片的任务生命周期；流式正文不在这里保存。 */
  taskStateByCardId?: Map<string, AiAnswerState>;
};

export type UseInterviewOverlayCardsResult = {
  cardCount: number;
  totalCount: number;
  isSingleCard: boolean;
  activeCardIndex: number;
  activeCardId: string | null;
  activeQuestionText: string;
  activeAnswer: AnswerPayload | undefined;
  timelineItems: Array<{
    cardId: string;
    status: 'idle' | 'generating' | 'partial' | 'done' | 'error';
    absoluteIndex: number;
  }>;
  handleQuestionChange: (value: string) => void;
  handleNavigatePrevCard: () => void;
  handleNavigateNextCard: () => void;
  handleSelectCardByIndex: (index: number) => void;
};

const getActiveCardId = (cards: InterviewViewState['cards']): string | null =>
  cards?.activeCardId ?? null;

export const useInterviewOverlayCards = ({
  viewState,
  onUserAction,
  aiState,
  taskStateByCardId,
}: UseInterviewOverlayCardsInput): UseInterviewOverlayCardsResult => {
  const cards = viewState.cards?.all ?? [];
  const totalCount = Math.max(viewState.cards?.totalCount ?? 0, cards.length);
  const fallbackCardId =
    cards.length > 0 ? cards[cards.length - 1].cardId : null;
  const activeCardId = getActiveCardId(viewState.cards) ?? fallbackCardId;
  const rawIndex = cards.findIndex(card => card.cardId === activeCardId);
  const activeCardIndex =
    rawIndex >= 0 ? rawIndex : cards.length > 0 ? cards.length - 1 : 0;
  const activeCard = cards[activeCardIndex];
  /**
   * 中文：保存最新卡片命令上下文；稳定回调执行时读取最新卡片和列表，
   * 避免 QA 流式投影重建 ViewModel 后击穿下游 memo。
   */
  const latestCommandInputRef = useRef<{
    /** 中文：当前活动卡片 ID。 */
    activeCardId: string | null;
    /** 中文：当前时间线卡片列表。 */
    cards: typeof cards;
    /** 中文：业务层统一动作入口。 */
    onUserAction: (action: InterviewUserAction) => void;
  }>({ activeCardId, cards, onUserAction });
  latestCommandInputRef.current = { activeCardId, cards, onUserAction };

  // 中文：AI 状态由调用方传入的当前卡片作用域提供；本 Hook 不读取主屏 AI 对象。
  const aiQuestion = aiState?.status !== 'idle' ? aiState?.question : undefined;
  const aiCardId = aiState?.status !== 'idle' ? aiState?.cardId : undefined;
  const aiStatus = aiState?.status;

  const activeQuestionText = activeCard?.questionText ?? aiQuestion ?? '';

  const activeAnswer = useMemo(() => {
    // Return answer payload if we have answer data OR inputImages (for multimodal display)
    if (!activeCard?.answer && !activeCard?.inputImages) return undefined;
    return {
      ...(activeCard?.answer ?? {
        summary: '',
        keyPoints: [],
        explanation: '',
      }),
      inputImages: activeCard?.inputImages,
      finalTokenUsage: activeCard?.answer?.usage,
      // Prefer provider from latest answer payload, fallback to persisted card provider.
      provider: activeCard?.answer?.provider ?? activeCard?.provider,
      performance: activeCard?.answer?.performance ?? activeCard?.performance,
    };
  }, [activeCard]);

  const requestCardId = aiCardId ?? null;
  const resolvedRequestCardId = requestCardId ?? activeCard?.cardId ?? null;

  // Unified AI state uses 'failed' for all error rendering.
  const isAiError = aiStatus === 'failed';

  const isRequestCardWithError = isAiError && requestCardId;

  const hasPartialStreamContent = (cardId: string) => {
    if (resolvedRequestCardId !== cardId) {
      return false;
    }
    // Check for partialAnswer in streaming, stopped (cancelled), or failed states
    const partialAnswer = (() => {
      if (aiState?.status === 'streaming') {
        return aiState.partialAnswer;
      }
      if (aiState?.status === 'stopped' || aiState?.status === 'failed') {
        return aiState.stream?.partialAnswer;
      }
      return undefined;
    })();
    return hasMeaningfulAnswer(partialAnswer);
  };

  const isCancelledPartialStream = (cardId: string) => {
    if (resolvedRequestCardId !== cardId) {
      return false;
    }
    // Legacy 'done' status replaced by 'completed' or 'stopped'
    const isDone =
      aiState?.status === 'completed' || aiState?.status === 'stopped';
    // Get stream phase from stopped or failed states
    const streamPhase = (() => {
      if (aiState?.status === 'stopped') {
        return aiState.stream?.phase;
      }
      if (aiState?.status === 'failed') {
        return aiState.stream?.phase;
      }
      return undefined;
    })();
    return (
      isDone &&
      streamPhase === 'cancelled_partial' &&
      hasPartialStreamContent(cardId)
    );
  };

  const timelineItems = useMemo(
    () => {
      const timelineTotalCount = Math.max(
        viewState.cards?.totalCount ?? 0,
        cards.length
      );
      const result = cards.map((card, index) => {
        const absoluteIndex = timelineTotalCount - cards.length + index + 1;
        // 中文：只读取本卡片任务的低频状态，不订阅其他卡片正文。
        const cardAiState = taskStateByCardId?.get(card.cardId);

        const isCardGenerating =
          cardAiState?.status === 'requesting' ||
          cardAiState?.status === 'streaming';
        const isCardFailed = cardAiState?.status === 'failed';
        const isCardCompleted = cardAiState?.status === 'completed';
        const isCardStopped = cardAiState?.status === 'stopped';

        // Priority 1: If this card is generating (streaming/requesting), show generating
        if (isCardGenerating) {
          return {
            cardId: card.cardId,
            absoluteIndex,
            status: 'generating' as const,
          };
        }

        // Priority 2: If this card has error, show error or partial
        if (isCardFailed) {
          // Check if it has partial content from stream
          const partialAnswer = cardAiState?.stream?.partialAnswer;
          const hasPartial = hasMeaningfulAnswer(partialAnswer);
          return {
            cardId: card.cardId,
            absoluteIndex,
            status: hasPartial ? ('partial' as const) : ('error' as const),
          };
        }

        // Priority 3: If this card is stopped with partial content
        if (
          isCardStopped &&
          cardAiState?.stream?.phase === 'cancelled_partial'
        ) {
          const partialAnswer = cardAiState?.stream?.partialAnswer;
          if (hasMeaningfulAnswer(partialAnswer)) {
            return {
              cardId: card.cardId,
              absoluteIndex,
              status: 'partial' as const,
            };
          }
        }

        // 中文：状态表尚未完成首帧同步时，只使用当前调用方传入的作用域状态。
        if (resolvedRequestCardId === card.cardId) {
          const effectiveAiState = aiState;
          const isGenerating =
            effectiveAiState?.status === 'requesting' ||
            effectiveAiState?.status === 'streaming';
          const isFailed = effectiveAiState?.status === 'failed';
          const isStopped = effectiveAiState?.status === 'stopped';

          if (isGenerating) {
            return {
              cardId: card.cardId,
              absoluteIndex,
              status: 'generating' as const,
            };
          }

          if (isFailed) {
            const partialAnswer =
              effectiveAiState?.status === 'failed'
                ? (effectiveAiState.stream?.partialAnswer ?? undefined)
                : undefined;
            const hasPartial = hasMeaningfulAnswer(partialAnswer);
            return {
              cardId: card.cardId,
              absoluteIndex,
              status: hasPartial ? ('partial' as const) : ('error' as const),
            };
          }

          // Handle stopped state with cancelled_partial phase
          if (
            isStopped &&
            effectiveAiState?.stream?.phase === 'cancelled_partial'
          ) {
            const partialAnswer = effectiveAiState?.stream?.partialAnswer;
            if (hasMeaningfulAnswer(partialAnswer)) {
              return {
                cardId: card.cardId,
                absoluteIndex,
                status: 'partial' as const,
              };
            }
          }
        }

        // Check for complete answer before answerStatus: regenerate with complete answer should show 'done'
        // A complete answer has non-empty explanation (historical partial answers have empty explanation)
        if (card.answer?.explanation?.trim()) {
          return {
            cardId: card.cardId,
            absoluteIndex,
            status: 'done' as const,
          };
        }
        if (card.answerStatus === 'partial') {
          return {
            cardId: card.cardId,
            absoluteIndex,
            status: 'partial' as const,
          };
        }
        if (card.answerStatus === 'done') {
          return {
            cardId: card.cardId,
            absoluteIndex,
            status: 'done' as const,
          };
        }
        if (card.answer) {
          return {
            cardId: card.cardId,
            absoluteIndex,
            status: 'done' as const,
          };
        }
        // No answer yet and no AI state - show idle or generating based on context
        // This handles newly created cards before AI request starts or during request
        // If this is the active card and we're awaiting AI, show generating
        if (card.isActive && viewState.status === 'awaiting_ai') {
          return {
            cardId: card.cardId,
            absoluteIndex,
            status: 'generating' as const,
          };
        }
        return {
          cardId: card.cardId,
          absoluteIndex,
          status: 'idle' as const,
        };
      });
      return result;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      cards,
      taskStateByCardId,
      aiState,
      viewState.status,
      viewState.cards,
    ]
  );

  const handleQuestionChange = useCallback((value: string) => {
    const currentInput = latestCommandInputRef.current;
    if (!currentInput.activeCardId) {
      return;
    }
    currentInput.onUserAction({
      type: 'UPDATE_CARD',
      cardId: currentInput.activeCardId,
      questionText: value,
    });
  }, []);

  const handleNavigatePrevCard = useCallback(() => {
    latestCommandInputRef.current.onUserAction({
      type: 'NAVIGATE_PREV_CARD',
    });
  }, []);

  const handleNavigateNextCard = useCallback(() => {
    latestCommandInputRef.current.onUserAction({
      type: 'NAVIGATE_NEXT_CARD',
    });
  }, []);
  const handleSelectCardByIndex = useCallback((index: number) => {
    if (!Number.isFinite(index)) {
      return;
    }
    const currentInput = latestCommandInputRef.current;
    const currentCards = currentInput.cards;
    const normalizedIndex = Math.max(
      0,
      Math.min(currentCards.length - 1, Math.floor(index))
    );
    const card = currentCards[normalizedIndex];
    if (!card) {
      return;
    }
    currentInput.onUserAction({
      type: 'SELECT_CARD',
      cardId: card.cardId,
    });
  }, []);

  const derived = useMemo(
    () => ({
      cardCount: cards.length,
      totalCount,
      isSingleCard: cards.length <= 1,
      activeCardIndex,
      activeCardId,
      activeQuestionText,
      activeAnswer,
      timelineItems,
    }),
    [
      cards.length,
      totalCount,
      activeCardIndex,
      activeCardId,
      activeQuestionText,
      activeAnswer,
      timelineItems,
    ]
  );

  return {
    ...derived,
    handleQuestionChange,
    handleNavigatePrevCard,
    handleNavigateNextCard,
    handleSelectCardByIndex,
  };
};
