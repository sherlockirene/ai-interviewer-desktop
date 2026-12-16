// coordinatorReset centralizes coordinator reset operations.
import type { SttListenConfig } from 'shared/stt/types';

import type { InterviewAiCoordinator } from '../handlers/interviewAiCoordinator';
import type { InterviewSttCoordinator } from '../handlers/interviewSttCoordinator';
import type { InterviewPendingQuestionManager } from '../handlers/interviewPendingQuestion';
import { resetCoordinatorFlow } from './coordinatorTransitions';

export const runCoordinatorReset = async (input: {
  aiCoordinator: InterviewAiCoordinator;
  pendingQuestionManager: InterviewPendingQuestionManager;
  sttCoordinator: InterviewSttCoordinator;
}) => {
  await resetCoordinatorFlow({
    aiCoordinator: input.aiCoordinator,
    pendingQuestionManager: input.pendingQuestionManager,
    sttCoordinator: input.sttCoordinator,
  });
};

export const clearCoordinatorSttTranscript = async (input: {
  pendingQuestionManager: InterviewPendingQuestionManager;
  sttCoordinator: InterviewSttCoordinator;
}) => {
  input.pendingQuestionManager.clearSttAppendContext();
  await input.sttCoordinator.handleClearTranscript();
};

export const undoCoordinatorSttAppend = (input: {
  pendingQuestionManager: InterviewPendingQuestionManager;
  sttCoordinator: InterviewSttCoordinator;
}) => {
  input.pendingQuestionManager.undoLastSttAppend();
  void input.sttCoordinator.handleClearTranscript();
};

export const updateCoordinatorSttConfig = async (input: {
  sttCoordinator: InterviewSttCoordinator;
  config: SttListenConfig;
}) => {
  await input.sttCoordinator.updateSttConfig(input.config);
};
