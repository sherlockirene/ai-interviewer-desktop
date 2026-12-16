// Shared system-prompt resolution for AI request envelope builders.

/** Resolves the effective task system prompt without selecting a response parser. */
export const resolveAiRequestSystemPrompt = (input: {
  requestSystemPrompt?: string;
  defaultSystemPrompt: string;
}): string => {
  if (input.requestSystemPrompt !== undefined) {
    return input.requestSystemPrompt;
  }

  return input.defaultSystemPrompt;
};
