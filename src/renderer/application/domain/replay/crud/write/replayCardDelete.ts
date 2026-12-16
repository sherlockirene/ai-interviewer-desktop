// Card deletion helper for replay state updates.
import type { ReplayCrudDeps } from '../shared/stateSync';
import { extractErrorMessage } from '../shared/replayCrud.mapper';

export const deleteReplayCard = async ({
  facade,
  logger,
  state,
  interviewId,
  cardId,
}: ReplayCrudDeps & {
  interviewId: string;
  cardId: string;
}): Promise<boolean> => {
  const previous = state.getViewState();
  try {
    await facade.deleteCard(interviewId, cardId);
    const wasVisible = previous.cards.some(
      card => card.interviewId === interviewId && card.cardId === cardId
    );
    const nextCards = previous.cards.filter(
      card => !(card.interviewId === interviewId && card.cardId === cardId)
    );
    const deletedActiveDetail =
      previous.activeCardDetail?.interviewId === interviewId &&
      previous.activeCardDetail.cardId === cardId;
    state.setViewState({
      cards: nextCards,
      cardsTotalCount: wasVisible
        ? Math.max(previous.cardsTotalCount - 1, 0)
        : previous.cardsTotalCount,
      activeCardDetail: deletedActiveDetail ? null : previous.activeCardDetail,
      activeCardDetailStatus: deletedActiveDetail
        ? 'idle'
        : previous.activeCardDetailStatus,
      errorMessage: undefined,
    });
    return true;
  } catch (error) {
    logger.warn('replay.card.delete.failed', {
      module: 'replay',
      operation: 'delete-card',
    });
    state.setViewState({
      cards: previous.cards,
      cardsTotalCount: previous.cardsTotalCount,
      errorMessage: extractErrorMessage(error),
    });
    return false;
  }
};
