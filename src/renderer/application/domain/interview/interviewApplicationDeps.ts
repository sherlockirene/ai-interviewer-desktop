// InterviewApplicationService dependency assembly helpers.

import { DefaultContextAssembler } from 'lib/memory/context/DefaultContextAssembler';
import { DefaultMemoryProvider } from 'lib/memory/providers/DefaultMemoryProvider';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { Logger } from 'lib/logger/Logger';

import { CompositeInterviewCardRepository } from '../../cards/CompositeInterviewCardRepository';
import type { InterviewCardRepository } from '../../cards/InterviewCardRepository';
import { SessionInterviewCardSource } from '../../cards/SessionInterviewCardSource';
import type { SessionInterviewCardSource as SessionSource } from '../../cards/SessionInterviewCardSource';
import type { InterviewApplicationServiceOptions } from '../../state/interviewState';

export type InterviewApplicationResources = {
  memoryProvider: MemoryProvider;
  contextAssembler: ContextAssembler;
  sessionCardSource: SessionSource;
  interviewCardRepository: InterviewCardRepository;
};

/**
 * Builds shared dependencies for InterviewApplicationService.
 */
export const createInterviewApplicationResources = (
  options: InterviewApplicationServiceOptions,
  logger: Logger
): InterviewApplicationResources => {
  const memoryProvider =
    options.memoryProvider ?? new DefaultMemoryProvider({ logger });
  const contextAssembler =
    options.contextAssembler ?? new DefaultContextAssembler({ logger });
  const sessionCardSource =
    options.sessionCardSource ?? new SessionInterviewCardSource();
  const interviewCardRepository =
    options.interviewCardRepository ??
    new CompositeInterviewCardRepository({
      historySource: options.historyCardSource,
      sessionSource: sessionCardSource,
    });

  return {
    memoryProvider,
    contextAssembler,
    sessionCardSource,
    interviewCardRepository,
  };
};
