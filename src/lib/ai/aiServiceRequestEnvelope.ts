// Builds AiService request envelopes while keeping system-prompt precedence explicit.
import { createAiRequestEnvelope } from './aiRequestEnvelope';
import { resolveAiRequestSystemPrompt } from './aiRequestEnvelopeSystemPrompt';
import type { AiMessage, AiQuestionInput } from './types';

/**
 * Resolves the effective system prompt and envelope for one AiService request.
 */
export const buildAiServiceRequestEnvelope = (input: {
  input: AiQuestionInput;
  defaultSystemPrompt: string;
  messagesOverride?: AiMessage[];
}) => {
  const systemPrompt = resolveAiRequestSystemPrompt({
    requestSystemPrompt: input.input.systemPrompt,
    defaultSystemPrompt: input.defaultSystemPrompt,
  });
  const envelope = createAiRequestEnvelope({
    input: input.input,
    systemPrompt,
    messagesOverride: input.messagesOverride,
  });
  return {
    systemPrompt,
    envelope,
  };
};
