// Read model operations for InterviewReplayService.

import { replayLoadMoreSessions, replayLoadSessions, replaySelectSession, replaySetCardQuery, replaySetSessionQuery } from '../../queries/replayServiceQueries';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type { Logger } from 'lib/logger/Logger';
import type { ReplayStateStore } from './interviewReplayState';

type ReplayReadDeps = {
  facade: InterviewReplayFacade;
  logger: Logger;
  state: ReplayStateStore;
};

export const loadReplaySessions = async (
  deps: ReplayReadDeps
): Promise<void> => {
  await replayLoadSessions(deps);
};

export const loadMoreReplaySessions = async (
  deps: ReplayReadDeps
): Promise<void> => {
  await replayLoadMoreSessions(deps);
};

export const selectReplaySession = async (
  deps: ReplayReadDeps,
  sessionId: string
): Promise<void> => {
  await replaySelectSession(deps, sessionId);
};

export const setReplaySessionQuery = async (
  deps: ReplayReadDeps,
  query: string
): Promise<void> => {
  await replaySetSessionQuery(deps, query);
};

export const setReplayCardQuery = async (
  deps: ReplayReadDeps,
  query: string
): Promise<void> => {
  await replaySetCardQuery(deps, query);
};
