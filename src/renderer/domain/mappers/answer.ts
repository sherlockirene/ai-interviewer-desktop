import type { AnswerViewModel } from '../../application/types/InterviewApplicationTypes';
import type { AiAnswer } from '../ai/contracts';
import { toFinalTokenUsage } from '../ai/finalTokenUsage';

export const AnswerMapper = {
  toViewModel(answer: AiAnswer): AnswerViewModel {
    return {
      summary: answer.summary,
      keyPoints: answer.keyPoints,
      explanation: answer.explanation,
      reasoning: answer.reasoning,
      usage: toFinalTokenUsage(answer.usage),
      provider: answer.provider,
      performance: answer.performance,
      ...(answer.contextUsage ? { contextUsage: answer.contextUsage } : {}),
      ...(answer.memorySearchStatus
        ? { memorySearchStatus: answer.memorySearchStatus }
        : {}),
    } satisfies AnswerViewModel;
  },
};
