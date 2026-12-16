// Write model operations for InterviewReplayService.

import type { Logger } from 'lib/logger/Logger';
import type { MemoryWriteService } from 'renderer/application/domain/memory/MemoryWriteService';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewCardUpdate,
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import {
  replayCreateCard,
  replayCreateCardFromInput,
  replayCreateSession,
  replayDeleteCard,
  replayDeleteSessions,
  replayExportSessionToMemory,
  replayUpdateCard,
  replayUpdateSession,
} from '../../commands/replayServiceCommands';
import type { InterviewSessionDraft } from '../../crud/write/replayCrud.write';
import type { ReplayStateStore } from '../read/interviewReplayState';

type ReplayWriteDeps = {
  facade: InterviewReplayFacade;
  logger: Logger;
  state: ReplayStateStore;
};

export const createReplaySession = async (
  deps: ReplayWriteDeps,
  draft: InterviewSessionDraft = {}
): Promise<InterviewSession | null> => {
  return replayCreateSession(deps, draft);
};

export const updateReplaySession = async (
  deps: ReplayWriteDeps,
  sessionId: string,
  patch: InterviewSessionUpdate,
  /** AI 结果提交身份；普通用户编辑不传入。 */
  commitContext?: AiTaskCommitContext
): Promise<void> => {
  await replayUpdateSession(deps, sessionId, patch, commitContext);
};

export const updateReplayCard = async (
  deps: ReplayWriteDeps,
  interviewId: string,
  cardId: string,
  patch: InterviewCardUpdate,
  /** AI 结果提交身份；普通用户编辑不传入。 */
  commitContext?: AiTaskCommitContext
): Promise<void> => {
  await replayUpdateCard(deps, interviewId, cardId, patch, commitContext);
};

export const createReplayCard = async (
  deps: ReplayWriteDeps,
  interviewId: string,
  questionText: string
): Promise<InterviewCard | null> => {
  return replayCreateCard(deps, interviewId, questionText);
};

export const createReplayCardFromInput = async (
  /** 写模型公共依赖。 */
  deps: ReplayWriteDeps,
  /** 新卡片完整持久化输入。 */
  input: InterviewCardCreateInput
): Promise<InterviewCard | null> => {
  return replayCreateCardFromInput(deps, input);
};

export const deleteReplayCard = async (
  deps: ReplayWriteDeps,
  interviewId: string,
  cardId: string
): Promise<boolean> => {
  return replayDeleteCard(deps, interviewId, cardId);
};

export const deleteReplaySessions = async (
  deps: ReplayWriteDeps,
  sessionIds: string[]
): Promise<boolean> => {
  return replayDeleteSessions(deps, sessionIds);
};

export const exportReplaySessionToMemory = async (input: {
  viewState: InterviewReplayViewState;
  logger: Logger;
  memoryWriteService?: MemoryWriteService;
}): Promise<void> => {
  await replayExportSessionToMemory(input);
};
