// replayServiceFacades splits session/card facade operations.
import type { Logger } from 'lib/logger/Logger';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewCardUpdate,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { InterviewSessionDraft } from '../../crud/write/replayCrud.write';
import type { ReplayStateStore } from '../read/interviewReplayState';

import {
  loadMoreReplaySessions,
  loadReplaySessions,
  selectReplaySession,
  setReplayCardQuery,
  setReplaySessionQuery,
} from '../read/replayReadModel';
import {
  createReplayCard,
  createReplayCardFromInput,
  createReplaySession,
  deleteReplayCard,
  deleteReplaySessions,
  updateReplayCard,
  updateReplaySession,
} from '../write/replayWriteModel';

export const createReplaySessionFacade = (deps: {
  facade: InterviewReplayFacade;
  logger: Logger;
  state: ReplayStateStore;
}) => {
  return {
    loadSessions: async () => {
      await loadReplaySessions(deps);
    },
    createSession: async (draft: InterviewSessionDraft = {}) => {
      return createReplaySession(deps, draft);
    },
    selectSession: async (sessionId: string) => {
      await selectReplaySession(deps, sessionId);
    },
    updateSession: async (
      sessionId: string,
      patch: InterviewSessionUpdate,
      /** AI 结果提交身份；普通用户编辑不传入。 */
      commitContext?: AiTaskCommitContext
    ): Promise<void> => {
      await updateReplaySession(deps, sessionId, patch, commitContext);
    },
    deleteSession: async (sessionId: string): Promise<boolean> => {
      return deleteReplaySessions(deps, [sessionId]);
    },
    deleteSessions: async (sessionIds: string[]): Promise<boolean> => {
      return deleteReplaySessions(deps, sessionIds);
    },
    setSessionQuery: async (query: string): Promise<void> => {
      await setReplaySessionQuery(deps, query);
    },
    loadMoreSessions: async () => {
      await loadMoreReplaySessions(deps);
    },
  };
};

export const createReplayCardFacade = (deps: {
  facade: InterviewReplayFacade;
  logger: Logger;
  state: ReplayStateStore;
}) => {
  return {
    updateCard: async (
      interviewId: string,
      cardId: string,
      patch: InterviewCardUpdate,
      /** AI 结果提交身份；普通用户编辑不传入。 */
      commitContext?: AiTaskCommitContext
    ): Promise<void> => {
      await updateReplayCard(
        deps,
        interviewId,
        cardId,
        patch,
        commitContext
      );
    },
    createCard: async (
      interviewId: string,
      questionText: string
    ): Promise<InterviewCard | null> => {
      return createReplayCard(deps, interviewId, questionText);
    },
    createCardFromInput: async (
      /** 新卡片完整持久化输入。 */
      input: InterviewCardCreateInput
    ): Promise<InterviewCard | null> => {
      return createReplayCardFromInput(deps, input);
    },
    deleteCard: async (
      interviewId: string,
      cardId: string
    ): Promise<boolean> => {
      return deleteReplayCard(deps, interviewId, cardId);
    },
    setCardQuery: async (query: string): Promise<void> => {
      await setReplayCardQuery(deps, query);
    },
  };
};
