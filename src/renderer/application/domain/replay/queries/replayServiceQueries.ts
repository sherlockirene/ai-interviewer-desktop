// Query wrappers for InterviewReplayService.
import {
  loadMoreSessions,
  loadSessions,
  selectSession,
  setSessionQuery,
} from '../crud/read/replayCrud.read';
import { setCardQuery } from '../crud/write/cardCrud';
import type { Logger } from 'lib/logger/Logger';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type { ReplayStateStore } from '../core/read/interviewReplayState';

type ReplayQueryDeps = {
  facade: InterviewReplayFacade;
  logger: Logger;
  state: ReplayStateStore;
};

export const replayLoadSessions = async (deps: ReplayQueryDeps) => {
  await loadSessions(deps);
};

export const replayLoadMoreSessions = async (deps: ReplayQueryDeps) => {
  await loadMoreSessions(deps);
};

export const replaySelectSession = async (
  deps: ReplayQueryDeps,
  sessionId: string
) => {
  await selectSession({ ...deps, sessionId });
};

export const replaySetSessionQuery = async (
  deps: ReplayQueryDeps,
  query: string
) => {
  await setSessionQuery({ ...deps, query });
};

export const replaySetCardQuery = async (
  deps: ReplayQueryDeps,
  query: string
) => {
  await setCardQuery({ ...deps, query });
};