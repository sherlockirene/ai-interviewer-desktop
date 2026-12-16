// Command wrappers and utilities for InterviewReplayService.
import type { Logger } from 'lib/logger/Logger';
import type { MemoryWriteService } from 'renderer/application/domain/memory/MemoryWriteService';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewCardUpdate,
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';

import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import { exportReplaySessionToMemory } from '../core/facade/replayMemoryExportService';
import type { ReplayStateStore } from '../core/read/interviewReplayState';
import {
  createCard,
  createCardFromInput,
  deleteReplayCard,
  updateCard,
} from '../crud/write/cardCrud';
import {
  type InterviewSessionDraft,
  createSession,
  deleteSessions,
  updateSession,
} from '../crud/write/replayCrud.write';

type ReplayCommandDeps = {
  facade: InterviewReplayFacade;
  logger: Logger;
  state: ReplayStateStore;
};

export const replayCreateSession = async (
  deps: ReplayCommandDeps,
  draft: InterviewSessionDraft = {}
): Promise<InterviewSession | null> => {
  return createSession({ ...deps, draft });
};

export const replayUpdateSession = async (
  deps: ReplayCommandDeps,
  sessionId: string,
  patch: InterviewSessionUpdate,
  /** AI 结果提交身份；普通用户编辑不传入。 */
  commitContext?: AiTaskCommitContext
) => {
  await updateSession({ ...deps, sessionId, patch, commitContext });
};

export const replayUpdateCard = async (
  deps: ReplayCommandDeps,
  interviewId: string,
  cardId: string,
  patch: InterviewCardUpdate,
  /** AI 结果提交身份；普通用户编辑不传入。 */
  commitContext?: AiTaskCommitContext
) => {
  await updateCard({ ...deps, interviewId, cardId, patch, commitContext });
};

export const replayCreateCard = async (
  deps: ReplayCommandDeps,
  interviewId: string,
  questionText: string
): Promise<InterviewCard | null> => {
  return createCard({ ...deps, interviewId, questionText });
};

export const replayCreateCardFromInput = async (
  /** 写模型公共依赖。 */
  deps: ReplayCommandDeps,
  /** 新卡片完整持久化输入。 */
  input: InterviewCardCreateInput
): Promise<InterviewCard | null> => {
  return createCardFromInput({ ...deps, input });
};

export const replayDeleteCard = async (
  deps: ReplayCommandDeps,
  interviewId: string,
  cardId: string
): Promise<boolean> => {
  return deleteReplayCard({ ...deps, interviewId, cardId });
};

export const replayDeleteSessions = async (
  deps: ReplayCommandDeps,
  sessionIds: string[]
) => {
  return deleteSessions({ ...deps, sessionIds });
};

export const replayExportSessionToMemory = async (input: {
  viewState: InterviewReplayViewState;
  logger: Logger;
  memoryWriteService?: MemoryWriteService;
}) => {
  await exportReplaySessionToMemory(input);
};

export const createFallbackLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});
