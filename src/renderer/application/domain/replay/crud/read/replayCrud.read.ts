// Read/query operations for interview replay sessions and cards.
import type { InterviewCard } from 'shared/interview-replay/types';
import { mergeReplayCardTaskMetadata } from '../../core/replayCardTaskMetadata';
import { extractErrorMessage } from '../shared/replayCrud.mapper';
import type { ReplayCrudDeps } from '../shared/stateSync';

// 仅跟踪读取顺序，不保存会话数据；旧请求不能覆盖新的选择。
const selectionRequests = new WeakMap<ReplayCrudDeps['state'], object>();

export const loadSessions = async ({
  facade,
  logger,
  state,
}: ReplayCrudDeps): Promise<void> => {
  state.setViewState({ status: 'loading', errorMessage: undefined });
  try {
    const query = state.getViewState().sessionQuery;
    const [sessions, totalCount] = await Promise.all([
      facade.listSessions({
        order: 'desc',
        limit: 50,
        offset: 0,
        query,
      }),
      facade.countSessions({
        query,
      }),
    ]);
    state.setViewState({
      status: 'ready',
      sessions,
      sessionsTotalCount: totalCount,
      sessionsHasMore: totalCount > sessions.length,
    });
  } catch (error) {
    logger.warn('replay.session.list.failed', {
      module: 'replay',
      operation: 'list',
    });
    state.setViewState({
      status: 'error',
      errorMessage: extractErrorMessage(error),
    });
  }
};

export const selectSession = async ({
  facade,
  logger,
  state,
  sessionId,
}: ReplayCrudDeps & { sessionId: string }): Promise<void> => {
  const request = {};
  selectionRequests.set(state, request);
  const isCurrent = () =>
    selectionRequests.get(state) === request &&
    state.getViewState().selectedSessionId === sessionId;
  state.setViewState({
    selectedSessionId: sessionId,
    cardsStatus: 'loading',
    errorMessage: undefined,
  });
  try {
    const viewState = state.getViewState();
    const [session, cardsLite, totalCount] = await Promise.all([
      facade.getSession(sessionId),
      facade.listCardsLite(sessionId, {
        limit: 50,
        offset: 0,
        query: viewState.cardQuery,
      }),
      facade.countCards(sessionId),
    ]);
    if (!isCurrent()) return;
    if (!session) {
      state.setViewState({
        selectedSessionId: null,
        selectedSession: null,
        cards: [],
        cardsTotalCount: 0,
        cardsHasMore: false,
        activeCardDetail: null,
        activeCardDetailStatus: 'error',
        cardsStatus: 'error',
        errorMessage: 'Session not found.',
      });
      return;
    }
    const cards: InterviewCard[] = cardsLite
      .slice()
      .reverse()
      .map(card => {
        const metadata = {
          ...(card.metadata ?? {}),
          ...(card.answerStatus ? { answerStatus: card.answerStatus } : {}),
        };
        return {
          cardId: card.cardId,
          interviewId: card.interviewId,
          questionText: card.questionText,
          createdAt: card.createdAt,
          ...(card.inputImages?.length
            ? { inputImages: card.inputImages }
            : {}),
          ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
        };
      });
    const hasMore = totalCount > cards.length;
    const activeCardId =
      cards.length > 0 ? cards[cards.length - 1].cardId : null;
    let activeCardDetail = null;
    if (activeCardId && facade.getCardDetail) {
      activeCardDetail = await facade.getCardDetail(sessionId, activeCardId);
    }
    if (!isCurrent()) return;
    state.setViewState(previous => {
      // 中文：读取返回的是数据库/lite快照，不能抹掉同会话仍在运行的本地任务态。
      const previousCardsById = new Map(
        previous.cards
          .filter(card => card.interviewId === sessionId)
          .map(card => [card.cardId, card])
      );
      const reconciledCards = cards.map(card => {
        const previousCard = previousCardsById.get(card.cardId);
        if (!previousCard) return card;
        const metadata = mergeReplayCardTaskMetadata(
          previousCard.metadata,
          card.metadata
        );
        return metadata ? { ...card, metadata } : card;
      });
      return {
        selectedSession: session,
        cards: reconciledCards,
        cardsTotalCount: totalCount,
        cardsHasMore: hasMore,
        activeCardDetail,
        activeCardDetailStatus: activeCardId
          ? activeCardDetail
            ? 'ready'
            : 'error'
          : 'idle',
        cardsStatus: 'ready',
      };
    });
  } catch (error) {
    if (!isCurrent()) return;
    logger.warn('replay.session.select.failed', {
      module: 'replay',
      operation: 'select',
    });
    state.setViewState({
      activeCardDetail: null,
      activeCardDetailStatus: 'error',
      cardsStatus: 'error',
      errorMessage: extractErrorMessage(error),
    });
  }
};

const MIN_LOADING_DISPLAY_MS = 300;

export const loadMoreCards = async ({
  facade,
  logger,
  state,
}: ReplayCrudDeps): Promise<void> => {
  const viewState = state.getViewState();
  const sessionId = viewState.selectedSessionId;
  if (
    !sessionId ||
    !viewState.cardsHasMore ||
    viewState.cardsStatus === 'loadingMore'
  )
    return;

  const nextOffset = viewState.cards.length;
  const startTime = Date.now();
  state.setViewState({ cardsStatus: 'loadingMore' });
  try {
    const moreCards = await facade.listCardsLite(sessionId, {
      limit: 10,
      offset: nextOffset,
      query: viewState.cardQuery,
    });
    const elapsed = Date.now() - startTime;
    if (elapsed < MIN_LOADING_DISPLAY_MS) {
      await new Promise(r => setTimeout(r, MIN_LOADING_DISPLAY_MS - elapsed));
    }
    if (moreCards.length === 0) {
      state.setViewState({ cardsHasMore: false, cardsStatus: 'ready' });
      return;
    }
    const orderedMore = moreCards.slice().reverse();
    const newCards: InterviewCard[] = [
      ...orderedMore.map(card => {
        const metadata = {
          ...(card.metadata ?? {}),
          ...(card.answerStatus ? { answerStatus: card.answerStatus } : {}),
        };
        return {
          cardId: card.cardId,
          interviewId: card.interviewId,
          questionText: card.questionText,
          createdAt: card.createdAt,
          ...(card.inputImages?.length
            ? { inputImages: card.inputImages }
            : {}),
          ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
        };
      }),
      ...viewState.cards,
    ];
    const newHasMore = viewState.cardsTotalCount > newCards.length;
    state.setViewState({
      cards: newCards,
      cardsHasMore: newHasMore,
      cardsStatus: 'ready',
    });
  } catch (error) {
    logger.warn('replay.cards.loadMore.failed', {
      module: 'replay',
      operation: 'loadMore',
    });
    state.setViewState({
      cardsStatus: 'error',
      errorMessage: extractErrorMessage(error),
    });
  }
};

export const loadMoreSessions = async ({
  facade,
  logger,
  state,
}: ReplayCrudDeps): Promise<void> => {
  const viewState = state.getViewState();
  if (!viewState.sessionsHasMore || viewState.status === 'loadingMore') return;

  const nextOffset = viewState.sessions.length;
  const startTime = Date.now();
  state.setViewState({ status: 'loadingMore' });
  try {
    const moreSessions = await facade.listSessions({
      order: 'desc',
      limit: 10,
      offset: nextOffset,
      query: viewState.sessionQuery,
    });
    const elapsed = Date.now() - startTime;
    if (elapsed < MIN_LOADING_DISPLAY_MS) {
      await new Promise(r => setTimeout(r, MIN_LOADING_DISPLAY_MS - elapsed));
    }
    if (moreSessions.length === 0) {
      state.setViewState({ sessionsHasMore: false, status: 'ready' });
      return;
    }
    const newSessions = [...viewState.sessions, ...moreSessions];
    const newHasMore = viewState.sessionsTotalCount > newSessions.length;
    state.setViewState({
      sessions: newSessions,
      sessionsHasMore: newHasMore,
      status: 'ready',
    });
  } catch (error) {
    logger.warn('replay.sessions.loadMore.failed', {
      module: 'replay',
      operation: 'loadMore',
    });
    state.setViewState({
      status: 'error',
      errorMessage: extractErrorMessage(error),
    });
  }
};

export const setSessionQuery = async ({
  facade,
  logger,
  state,
  query,
}: ReplayCrudDeps & { query: string }): Promise<void> => {
  state.setViewState({ sessionQuery: query });
  await loadSessions({ facade, logger, state });
};

export const setCardQuery = async ({
  facade,
  logger,
  state,
  query,
}: ReplayCrudDeps & { query: string }): Promise<void> => {
  state.setViewState({ cardQuery: query });
  const sessionId = state.getViewState().selectedSessionId;
  if (sessionId) {
    await selectSession({ facade, logger, state, sessionId });
  }
};
