// Replay AI runtime dependency contract for replay screens.
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import type { MemoryConfig } from 'renderer/application/state/interviewState';

export type ReplayAiRuntime = {
  aiFacade: AiServiceFacade;
  contextAssembler: ContextAssembler;
  memoryProvider: MemoryProvider;
  getMemoryConfig: () => MemoryConfig;
  getAiRequestTimeoutMs: () => number;
  getInterviewContext?: () => { enabled: boolean; promptContext?: string };
};
