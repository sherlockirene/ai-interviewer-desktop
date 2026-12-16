import type { AiAnswerState } from '../../../../domain/ai/contracts';
import type { AiAnswer } from '../../../../domain/ai/contracts';
import { toFinalTokenUsage } from '../../../../domain/ai/finalTokenUsage';
import type { InterviewCardSnapshot } from '../../../cards/InterviewCardSnapshot';
import type { SessionInterviewCardSource } from '../../../cards/SessionInterviewCardSource';
import type { AnswerViewModel } from '../../../types/InterviewApplicationTypes';
import {
  formatAnswerText,
  hasMeaningfulAnswer,
  resolveAnswerStatusFromStreamPhase,
} from '../../ai/answerSemantics';

type InterviewAiSnapshotServiceDeps = {
  sessionCardSource: SessionInterviewCardSource;
  notify: () => void;
};

/**
 * Converts AiAnswer to AnswerViewModel for compatibility with existing functions.
 */
function toAnswerViewModel(answer: AiAnswer): AnswerViewModel {
  return {
    summary: answer.summary,
    keyPoints: answer.keyPoints,
    explanation: answer.explanation,
    reasoning: answer.reasoning,
    usage: toFinalTokenUsage(answer.usage),
    provider: answer.provider,
    model: answer.model,
    performance: answer.performance,
    ...(answer.contextUsage ? { contextUsage: answer.contextUsage } : {}),
    ...(answer.memorySearchStatus
      ? { memorySearchStatus: answer.memorySearchStatus }
      : {}),
  };
}

export class InterviewAiSnapshotService {
  private readonly sessionCardSource: SessionInterviewCardSource;
  private readonly notify: () => void;

  constructor(deps: InterviewAiSnapshotServiceDeps) {
    this.sessionCardSource = deps.sessionCardSource;
    this.notify = deps.notify;
  }

  public recordQuestionSnapshot(
    question: string,
    cardId?: string,
    inputImages?: string[]
  ): void {
    if (!cardId) {
      return;
    }
    const existing = this.sessionCardSource.getById(cardId);
    const createdAt = existing?.createdAt ?? Date.now();
    const snapshot: InterviewCardSnapshot = {
      cardId,
      questionText: existing?.questionText ?? question,
      answerText: existing?.answerText,
      summary: existing?.summary,
      ...(inputImages?.length
        ? { inputImages }
        : existing?.inputImages
          ? { inputImages: existing.inputImages }
          : {}),
      createdAt,
    };
    this.sessionCardSource.upsert(snapshot);
  }

  public recordCompletedAnswerSnapshot(state: AiAnswerState): void {
    if (state.status !== 'completed' && state.status !== 'stopped') {
      return;
    }
    if (!state.cardId) {
      return;
    }
    const existing = this.sessionCardSource.getById(state.cardId);
    if (!existing) {
      return;
    }
    const answer = state.status === 'completed' ? state.answer : state.answer;
    if (!answer) {
      return;
    }
    const performance =
      state.status === 'completed' || state.status === 'stopped'
        ? state.performance
        : undefined;
    const finalTokenUsage = toFinalTokenUsage(answer.usage);
    const answerViewModel = {
      ...toAnswerViewModel(answer),
      ...(finalTokenUsage
        ? {
            usage: {
              input: finalTokenUsage.input,
              output: finalTokenUsage.output,
              ...(finalTokenUsage.textInputTokens !== undefined
                ? { textInputTokens: finalTokenUsage.textInputTokens }
                : {}),
              ...(finalTokenUsage.imageInputTokens !== undefined
                ? { imageInputTokens: finalTokenUsage.imageInputTokens }
                : {}),
              ...(finalTokenUsage.audioInputTokens !== undefined
                ? { audioInputTokens: finalTokenUsage.audioInputTokens }
                : {}),
              ...(finalTokenUsage.videoInputTokens !== undefined
                ? { videoInputTokens: finalTokenUsage.videoInputTokens }
                : {}),
              ...(finalTokenUsage.cachedInputTokens !== undefined
                ? { cachedInputTokens: finalTokenUsage.cachedInputTokens }
                : {}),
              ...(finalTokenUsage.rawUsagePayload !== undefined
                ? { rawUsagePayload: finalTokenUsage.rawUsagePayload }
                : {}),
            },
          }
        : {}),
      ...(performance ? { performance } : {}),
      ...(answer.memorySearchStatus
        ? { memorySearchStatus: answer.memorySearchStatus }
        : {}),
    };
    const answerText = formatAnswerText(answerViewModel);
    // Map orchestrator phases to view model phases
    const phase = state.status === 'stopped' ? state.stream?.phase : undefined;
    const mappedPhase = phase === 'completed' ? undefined : phase;
    const answerStatus =
      state.status === 'completed'
        ? 'done'
        : resolveAnswerStatusFromStreamPhase(mappedPhase);
    if (!hasMeaningfulAnswer(answerViewModel) && !answerStatus) {
      return;
    }
    const trimmedSummary = answer.summary.trim();
    const trimmedExplanation = answer.explanation?.trim() ?? '';
    const trimmedReasoning = answer.reasoning?.trim() ?? '';
    const {
      answerStatus: _answerStatus,
      finalTokenUsage: _previousFinalTokenUsage,
      ...baseSnapshot
    } = existing;
    this.sessionCardSource.upsert({
      ...baseSnapshot,
      ...(answerText ? { answerText } : {}),
      ...(answerStatus ? { answerStatus } : {}),
      ...(trimmedSummary ? { summary: trimmedSummary } : {}),
      ...(answer.keyPoints?.length ? { keyPoints: answer.keyPoints } : {}),
      ...(trimmedExplanation ? { explanation: trimmedExplanation } : {}),
      ...(trimmedReasoning ? { reasoning: trimmedReasoning } : {}),
      ...(answer.inputImages?.length
        ? { inputImages: answer.inputImages }
        : {}),
      ...(answer.provider ? { provider: answer.provider } : {}),
      ...(answer.model ? { model: answer.model } : {}),
      ...(answer.contextUsage ? { contextUsage: answer.contextUsage } : {}),
      ...(performance ? { performance } : {}),
      ...(answer.memorySearchStatus
        ? { memorySearchStatus: answer.memorySearchStatus }
        : {}),
      ...(finalTokenUsage ? { finalTokenUsage } : {}),
    });
    this.notify();
  }
}
