// Registers IPC handlers for interview replay storage operations.

import { ipcMain } from 'electron';

import type { Logger } from 'lib/logger/Logger';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import { INTERVIEW_REPLAY_IPC_CHANNELS } from 'shared/interview-replay/ipc';
import type {
  InterviewCardCreateInput,
  InterviewCardQuery,
  InterviewCardUpdate,
  InterviewListQuery,
  InterviewSessionCreateInput,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';
import { createInterviewReplayStore } from './InterviewReplayStore';

/**
 * Wires interview replay IPC handlers backed by a local store.
 */
export const registerInterviewReplayIpc = (logger: Logger) => {
  const store = createInterviewReplayStore({ logger });

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.listSessions,
    async (_event, query?: InterviewListQuery) => {
      return store.listSessions(query);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.getSession,
    async (_event, id: string) => {
      return store.getSession(id);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.upsertSession,
    async (_event, input: InterviewSessionCreateInput) => {
      return store.upsertSession(input);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.updateSession,
    async (
      _event,
      id: string,
      patch: InterviewSessionUpdate,
      commitContext?: AiTaskCommitContext
    ) => {
      return store.updateSession(id, patch, commitContext);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.deleteSession,
    async (_event, id: string) => {
      return store.deleteSession(id);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.listCards,
    async (_event, interviewId: string, query?: InterviewCardQuery) => {
      return store.listCards(interviewId, query);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.listCardsLite,
    async (_event, interviewId: string, query?: InterviewCardQuery) => {
      return store.listCardsLite(interviewId, query);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.listContextCardsBefore,
    async (_event, interviewId: string, cardId: string, limit: number) =>
      store.listContextCardsBefore(interviewId, cardId, limit)
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.getCardDetail,
    async (_event, interviewId: string, cardId: string, requestId?: string) => {
      return store.getCardDetail(interviewId, cardId, requestId);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.cancelCardDetail,
    async (_event, requestId: string) => {
      await store.cancelCardDetail(requestId);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.upsertCard,
    async (
      _event,
      input: InterviewCardCreateInput,
      commitContext?: AiTaskCommitContext
    ) => {
      return store.upsertCard(input, commitContext);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.updateCard,
    async (
      _event,
      interviewId: string,
      cardId: string,
      patch: InterviewCardUpdate,
      commitContext?: AiTaskCommitContext
    ) => {
      return store.updateCard(interviewId, cardId, patch, commitContext);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.deleteCard,
    async (_event, interviewId: string, cardId: string) => {
      return store.deleteCard(interviewId, cardId);
    }
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.countCards,
    async (_event, interviewId: string) => store.countCards(interviewId)
  );

  ipcMain.handle(
    INTERVIEW_REPLAY_IPC_CHANNELS.countSessions,
    async (_event, query?: InterviewListQuery) => store.countSessions(query)
  );
};
