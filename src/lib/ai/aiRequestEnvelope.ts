import type {
  AiMessage,
  AiQuestionInput,
  AiRequestEnvelope,
} from './types';

import { composeRawExtractionRequest } from './requestComposers/composeRawExtractionRequest';

export const createAiRequestEnvelope = (input: {
  input: AiQuestionInput;
  systemPrompt: string;
  messagesOverride?: AiMessage[];
}): AiRequestEnvelope => {
  const composedRequest = composeRawExtractionRequest({
    input: input.input,
    systemPrompt: input.systemPrompt,
    messagesOverride: input.messagesOverride,
  });
  return {
    systemInstruction: input.systemPrompt,
    userQuestion: input.input.question,
    context: input.input.context,
    renderedPrompt: composedRequest.renderedPrompt,
    normalizedMessages: composedRequest.normalizedMessages,
    resourcePolicy: input.input.resourcePolicy,
    outputJsonSchema: input.input.outputJsonSchema,
  };
};
