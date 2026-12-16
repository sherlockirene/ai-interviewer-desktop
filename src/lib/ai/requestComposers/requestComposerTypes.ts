// Shared types for scene-specific AI request composers.

import type { AiMessage, AiQuestionInput } from '../types';

export type ComposedAiRequest = {
  renderedPrompt: string;
  normalizedMessages: AiMessage[];
};

export type ComposeAiRequestInput = {
  input: AiQuestionInput;
  systemPrompt: string;
  messagesOverride?: AiMessage[];
};
