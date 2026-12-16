// Shared replay CRUD dependency contracts.
import type { Logger } from 'lib/logger/Logger';
import type { InterviewReplayFacade } from
  'renderer/facade/domain/InterviewReplayFacade';

import type { ReplayStateStore } from '../../core/read/interviewReplayState';

export type ReplayCrudDeps = {
  facade: InterviewReplayFacade;
  logger: Logger;
  state: ReplayStateStore;
};
