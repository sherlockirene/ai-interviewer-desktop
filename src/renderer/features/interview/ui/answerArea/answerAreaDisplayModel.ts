// Adapts AnswerArea payloads into the shared DisplayModel contract.

import type { AiAnswer } from 'renderer/domain/ai/contracts';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import { mapAiAnswerToDisplayModel } from 'renderer/domain/display/adapters/mapAiAnswerToDisplayModel';
import type { AnswerPayload } from './AnswerArea.types';

type AnswerAreaDisplayContent = {
  displayModel: DisplayModel;
};

const toAiAnswer = (answer?: AnswerPayload): AiAnswer => {
  const usage = answer?.finalTokenUsage;

  return {
    summary: answer?.summary ?? '',
    keyPoints: answer?.keyPoints ?? [],
    explanation: answer?.explanation ?? '',
    ...(answer?.reasoning ? { reasoning: answer.reasoning } : {}),
    ...(usage
      ? {
          usage: {
            unit: 'token',
            inputQuantity: usage.input,
            outputQuantity: usage.output,
          },
        }
      : {}),
    ...(answer?.provider ? { provider: answer.provider } : {}),
    ...(answer?.model ? { model: answer.model } : {}),
  };
};

export const buildAnswerAreaDisplayContent = (
  answer?: AnswerPayload
): AnswerAreaDisplayContent => {
  const displayModel = mapAiAnswerToDisplayModel(toAiAnswer(answer));
  return { displayModel };
};
