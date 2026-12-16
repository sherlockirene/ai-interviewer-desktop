// Preload bridge for interview replay IPC calls.

import { ipcRenderer } from 'electron';

import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import { INTERVIEW_REPLAY_IPC_CHANNELS } from 'shared/interview-replay/ipc';
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewCardQuery,
  InterviewCardUpdate,
  InterviewListQuery,
  InterviewSessionCreateInput,
  InterviewSessionUpdate,
  ReplayCardDetail,
  ReplayCardListItem,
} from 'shared/interview-replay/types';

/**
 * Exposes interview replay persistence calls to the renderer.
 */
export const createInterviewReplayAPI = () => ({
  listSessions: (query?: InterviewListQuery) =>
    ipcRenderer.invoke(INTERVIEW_REPLAY_IPC_CHANNELS.listSessions, query),
  getSession: (id: string) =>
    ipcRenderer.invoke(INTERVIEW_REPLAY_IPC_CHANNELS.getSession, id),
  upsertSession: (input: InterviewSessionCreateInput) =>
    ipcRenderer.invoke(INTERVIEW_REPLAY_IPC_CHANNELS.upsertSession, input),
  updateSession: (
    id: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) =>
    commitContext
      ? ipcRenderer.invoke(
          INTERVIEW_REPLAY_IPC_CHANNELS.updateSession,
          id,
          patch,
          commitContext
        )
      : ipcRenderer.invoke(
          INTERVIEW_REPLAY_IPC_CHANNELS.updateSession,
          id,
          patch
        ),
  deleteSession: (id: string) =>
    ipcRenderer.invoke(INTERVIEW_REPLAY_IPC_CHANNELS.deleteSession, id),
  listCards: (interviewId: string, query?: InterviewCardQuery) =>
    ipcRenderer.invoke(
      INTERVIEW_REPLAY_IPC_CHANNELS.listCards,
      interviewId,
      query
    ),
  /** 中文：按当前请求卡片读取同会话此前的短期上下文。 */
  listContextCardsBefore: (
    /** 中文：面试会话标识。 */ interviewId: string,
    /** 中文：当前请求卡片标识。 */ cardId: string,
    /** 中文：读取的最大历史轮数。 */ limit: number
  ): Promise<InterviewCard[]> =>
    ipcRenderer.invoke(
      INTERVIEW_REPLAY_IPC_CHANNELS.listContextCardsBefore,
      interviewId,
      cardId,
      limit
    ),
  listCardsLite: (
    interviewId: string,
    query?: InterviewCardQuery
  ): Promise<ReplayCardListItem[]> =>
    ipcRenderer.invoke(
      INTERVIEW_REPLAY_IPC_CHANNELS.listCardsLite,
      interviewId,
      query
    ),
  getCardDetail: (
    interviewId: string,
    cardId: string,
    requestId?: string
  ): Promise<ReplayCardDetail | null> =>
    ipcRenderer.invoke(
      INTERVIEW_REPLAY_IPC_CHANNELS.getCardDetail,
      interviewId,
      cardId,
      requestId
    ),
  cancelCardDetail: (requestId: string): Promise<void> =>
    ipcRenderer.invoke(
      INTERVIEW_REPLAY_IPC_CHANNELS.cancelCardDetail,
      requestId
    ),
  upsertCard: (
    input: InterviewCardCreateInput,
    commitContext?: AiTaskCommitContext
  ) =>
    commitContext
      ? ipcRenderer.invoke(
          INTERVIEW_REPLAY_IPC_CHANNELS.upsertCard,
          input,
          commitContext
        )
      : ipcRenderer.invoke(INTERVIEW_REPLAY_IPC_CHANNELS.upsertCard, input),
  updateCard: (
    interviewId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    commitContext?: AiTaskCommitContext
  ) =>
    commitContext
      ? ipcRenderer.invoke(
          INTERVIEW_REPLAY_IPC_CHANNELS.updateCard,
          interviewId,
          cardId,
          patch,
          commitContext
        )
      : ipcRenderer.invoke(
          INTERVIEW_REPLAY_IPC_CHANNELS.updateCard,
          interviewId,
          cardId,
          patch
        ),
  deleteCard: (interviewId: string, cardId: string): Promise<boolean> =>
    ipcRenderer.invoke(
      INTERVIEW_REPLAY_IPC_CHANNELS.deleteCard,
      interviewId,
      cardId
    ),
  countCards: (interviewId: string) =>
    ipcRenderer.invoke(INTERVIEW_REPLAY_IPC_CHANNELS.countCards, interviewId),
  countSessions: (query?: InterviewListQuery) =>
    ipcRenderer.invoke(INTERVIEW_REPLAY_IPC_CHANNELS.countSessions, query),
});

export type InterviewReplayAPI = ReturnType<typeof createInterviewReplayAPI>;
