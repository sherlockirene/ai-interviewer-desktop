import type { AiAnswerState } from '../../domain/ai/contracts';
import type {
  InterviewProductStatus,
  InterviewViewState,
  SttState,
  PendingQuestion,
  AcceptedPendingQuestion,
  CardViewModel,
} from '../types/InterviewApplicationTypes';
import { toProductStatus } from '../../domain/ai/ErrorPolicy';

/**
 * Maps STT and AI states to product-level UI status.
 * Priority: productStatusOverride > AI completed/failed > AI streaming > STT listening > idle
 */
export function mapToProductStatus(
  stt: SttState,
  ai: AiAnswerState,
  productStatusOverride?: InterviewProductStatus
): InterviewProductStatus {
  // Apply override if provided
  if (productStatusOverride) {
    return productStatusOverride;
  }

  // AI state takes precedence over STT (except for streaming/requesting which yields to STT)
  switch (ai.status) {
    case 'completed':
    case 'stopped':
      return 'generated';
    case 'failed':
      if (ai.error) {
        return toProductStatus(ai.error);
      }
      return 'unknown_error';
    case 'requesting':
    case 'streaming':
      // During AI streaming, STT listening can still take precedence
      if (stt.status === 'listening') {
        return 'capturing';
      }
      return 'awaiting_ai';
    default:
      // STT listening takes precedence when AI is idle
      if (stt.status === 'listening') {
        return 'capturing';
      }
      return 'idle';
  }
}

/**
 * Build InterviewViewState from component states.
 * Replaces InterviewViewModelAssembler.toViewState functionality.
 */
export function buildViewState(input: {
  stt: SttState;
  ai: AiAnswerState;
  productStatusOverride?: InterviewProductStatus;
  pendingQuestion?: PendingQuestion;
  acceptedPendingQuestion?: AcceptedPendingQuestion;
  cards?: {
    all: CardViewModel[];
    activeCardId: string | null;
  };
}): InterviewViewState {
  const status = mapToProductStatus(input.stt, input.ai, input.productStatusOverride);

  return {
    status,
    stt: input.stt,
    ai: input.ai,
    pendingQuestion: input.pendingQuestion,
    acceptedPendingQuestion: input.acceptedPendingQuestion,
    cards: input.cards
      ? {
          ...input.cards,
          totalCount: input.cards.all.length,
          hasMore: false,
        }
      : undefined,
  };
}
