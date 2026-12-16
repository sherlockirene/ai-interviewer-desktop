// Converts provider AI usage into the persisted/display token usage shape.
import type { AnswerViewModel } from 'renderer/application/types/InterviewApplicationTypes';
import type { AiUsage } from './contracts';

export type FinalTokenUsage = NonNullable<AnswerViewModel['usage']>;

export const toFinalTokenUsage = (
  usage: AiUsage | undefined
): FinalTokenUsage | undefined => {
  if (!usage) {
    return undefined;
  }
  return {
    input: usage.inputQuantity ?? 0,
    output: usage.outputQuantity ?? 0,
    ...(typeof usage.textInputTokens === 'number'
      ? { textInputTokens: usage.textInputTokens }
      : {}),
    ...(typeof usage.imageInputTokens === 'number'
      ? { imageInputTokens: usage.imageInputTokens }
      : {}),
    ...(typeof usage.audioInputTokens === 'number'
      ? { audioInputTokens: usage.audioInputTokens }
      : {}),
    ...(typeof usage.videoInputTokens === 'number'
      ? { videoInputTokens: usage.videoInputTokens }
      : {}),
    ...(typeof usage.cachedInputTokens === 'number'
      ? { cachedInputTokens: usage.cachedInputTokens }
      : {}),
    ...(usage.rawUsagePayload !== undefined
      ? { rawUsagePayload: usage.rawUsagePayload }
      : {}),
  };
};
