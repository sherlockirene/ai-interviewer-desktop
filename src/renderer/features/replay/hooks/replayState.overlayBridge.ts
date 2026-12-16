// Overlay bridge helper for replay state hook.

import type { InterviewAnswerApplicationService } from 'renderer/application/ai/InterviewAnswerApplicationService';
import type { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';

import {
  type ReplayOverlayActionContext,
  handleReplayOverlayAction,
} from '../actions/replayOverlayActions';

export const runReplayOverlayAction = async (
  input: ReplayOverlayActionContext & {
    activeTaskController?: AiTaskRequestController | null;
    getTaskControllerForCard?: (cardId: string) => AiTaskRequestController;
    interviewAnswerApplicationService: InterviewAnswerApplicationService;
  }
) => {
  return await handleReplayOverlayAction(input);
};
