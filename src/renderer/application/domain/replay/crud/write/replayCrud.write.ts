import { invalidateSessionDocumentTasks } from 'renderer/application/domain/documents/sessionDocumentTasks';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
// Write/command operations for interview replay sessions and cards.
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewCardUpdate,
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';

import {
  createCardId,
  createDefaultTitle,
  createSessionId,
} from '../../core/read/interviewReplayIds';
import { reconcileReplayCardSnapshot } from '../../core/replayCardTaskMetadata';
import { loadSessions, selectSession } from '../read/replayCrud.read';
import { extractErrorMessage } from '../shared/replayCrud.mapper';
import type { ReplayCrudDeps } from '../shared/stateSync';

export type InterviewSessionDraft = {
  title?: string;
  description?: string;
  interviewer?: string;
  tags?: string[];
  /** 创建时需要保存的会话元数据。 */
  metadata?: Record<string, unknown>;
};

export const createSession = async ({
  facade,
  logger,
  state,
  draft = {},
}: ReplayCrudDeps & {
  draft?: InterviewSessionDraft;
}): Promise<InterviewSession | null> => {
  const startedAt = Date.now();
  const sessionId = createSessionId(startedAt);
  const title = draft.title?.trim() || createDefaultTitle(startedAt);
  try {
    const created = await facade.upsertSession({
      id: sessionId,
      title,
      description: draft.description ?? '',
      interviewer: draft.interviewer ?? '',
      startedAt,
      endedAt: null,
      tags: draft.tags ?? [],
      metadata: draft.metadata ?? {},
    });
    await loadSessions({ facade, logger, state });
    await selectSession({ facade, logger, state, sessionId });
    return created;
  } catch (error) {
    logger.warn('replay.session.create.failed', {
      module: 'replay',
      operation: 'create',
    });
    state.setViewState({
      status: 'error',
      errorMessage: extractErrorMessage(error),
    });
    return null;
  }
};

export const updateSession = async ({
  facade,
  logger,
  state,
  sessionId,
  patch,
  commitContext,
}: ReplayCrudDeps & {
  sessionId: string;
  patch: InterviewSessionUpdate;
  /** AI 结果提交身份；普通用户编辑不传入。 */
  commitContext?: AiTaskCommitContext;
}): Promise<void> => {
  try {
    const updated = commitContext
      ? await facade.updateSession(sessionId, patch, commitContext)
      : await facade.updateSession(sessionId, patch);
    if (!updated) {
      throw new Error('Failed to update interview session.');
    }
    const nextSessions = state
      .getViewState()
      .sessions.map(session => (session.id === sessionId ? updated : session));
    const viewState = state.getViewState();
    state.setViewState({
      sessions: nextSessions,
      selectedSession:
        viewState.selectedSessionId === sessionId ||
        viewState.selectedSession?.id === sessionId
          ? updated
          : viewState.selectedSession,
    });
  } catch (error) {
    logger.warn('replay.session.update.failed', {
      module: 'replay',
      operation: 'update',
    });
    state.setViewState({
      errorMessage: extractErrorMessage(error),
    });
    throw error;
  }
};

export const updateCard = async ({
  facade,
  logger,
  state,
  interviewId,
  cardId,
  patch,
  commitContext,
}: ReplayCrudDeps & {
  interviewId: string;
  cardId: string;
  patch: InterviewCardUpdate;
  /** AI 结果提交身份；普通用户编辑不传入。 */
  commitContext?: AiTaskCommitContext;
}): Promise<void> => {
  try {
    const updated = commitContext
      ? await facade.updateCard(interviewId, cardId, patch, commitContext)
      : await facade.updateCard(interviewId, cardId, patch);
    if (!updated) {
      throw new Error('Failed to update interview card.');
    }
    // Use functional update to avoid race conditions with concurrent card updates
    state.setViewState(prev => ({
      cards: prev.cards.map(card =>
        card.interviewId === interviewId && card.cardId === updated.cardId
          ? reconcileReplayCardSnapshot(card, updated)
          : card
      ),
    }));
  } catch (error) {
    logger.warn('replay.card.update.failed', {
      module: 'replay',
      operation: 'update-card',
    });
    state.setViewState({
      errorMessage: extractErrorMessage(error),
    });
    throw error;
  }
};

export const createCard = async ({
  facade,
  logger,
  state,
  interviewId,
  questionText,
}: ReplayCrudDeps & {
  interviewId: string;
  questionText: string;
}): Promise<InterviewCard | null> => {
  const createdAt = Date.now();
  const cardId = createCardId(createdAt);
  return createCardFromInput({
    facade,
    logger,
    state,
    input: {
      cardId,
      interviewId,
      questionText,
      createdAt,
    },
  });
};

/** 使用完整输入一次写入新卡片。 */
export const createCardFromInput = async ({
  facade,
  logger,
  state,
  input,
}: ReplayCrudDeps & {
  /** 已包含稳定卡片 ID、参考答案和来源 metadata 的完整输入。 */
  input: InterviewCardCreateInput;
}): Promise<InterviewCard | null> => {
  try {
    const created = await facade.upsertCard(input);
    // 稳定卡片 ID 重试时替换本地快照，避免同一持久化记录在 UI 中重复。
    state.setViewState(prev => {
      const existingIndex = prev.cards.findIndex(
        card =>
          card.interviewId === input.interviewId &&
          card.cardId === created.cardId
      );
      if (existingIndex < 0) {
        return { cards: [...prev.cards, created] };
      }
      const cards = [...prev.cards];
      cards[existingIndex] = created;
      return { cards };
    });
    return created;
  } catch (error) {
    logger.warn('replay.card.create.failed', {
      module: 'replay',
      operation: 'create-card',
    });
    state.setViewState({
      errorMessage: extractErrorMessage(error),
    });
    return null;
  }
};

export const deleteSessions = async ({
  facade,
  logger,
  state,
  sessionIds,
}: ReplayCrudDeps & { sessionIds: string[] }): Promise<boolean> => {
  if (sessionIds.length === 0) {
    return true;
  }
  let anyFailed = false;
  for (const sessionId of sessionIds) {
    try {
      const deleted = await facade.deleteSession(sessionId);
      if (!deleted) {
        anyFailed = true;
      } else {
        invalidateSessionDocumentTasks(sessionId);
      }
    } catch (error) {
      anyFailed = true;
      logger.warn('replay.session.delete.failed', {
        module: 'replay',
        operation: 'delete',
      });
      state.setViewState({
        errorMessage: extractErrorMessage(error),
      });
    }
  }
  const viewState = state.getViewState();
  const remainingSessions = viewState.sessions.filter(
    session => !sessionIds.includes(session.id)
  );
  const selectedDeleted = viewState.selectedSessionId
    ? sessionIds.includes(viewState.selectedSessionId)
    : false;
  state.setViewState({
    sessions: remainingSessions,
    selectedSessionId: selectedDeleted ? null : viewState.selectedSessionId,
    selectedSession: selectedDeleted ? null : viewState.selectedSession,
    cards: selectedDeleted ? [] : viewState.cards,
    cardsStatus: selectedDeleted ? 'idle' : viewState.cardsStatus,
  });
  return !anyFailed;
};
