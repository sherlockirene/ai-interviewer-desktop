// Structured-answer interpreter that centralizes answer validation.

import type { AiAnswer } from '../types';
import { validateStructuredAiAnswer } from '../aiAnswerValidator';

/**
 * Validates and returns the canonical structured-answer result.
 */
export const interpretStructuredAnswerResult = (
  answer: AiAnswer
): AiAnswer => {
  return validateStructuredAiAnswer(answer);
};
