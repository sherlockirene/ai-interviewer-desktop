// AI 面试回答的唯一持久化适配器；页面快照不得绕过此入口写入 replay。

import type { AiTaskCommitContext } from '../../../../../shared/ai/aiTaskCommit';
import type { InterviewCardUpdate } from '../../../../../shared/interview-replay/types';
import type {
  AiAnswer,
  AiPerformanceMetrics,
  PartialAnswer,
  PartialAnswerPersistenceOptions,
} from '../../../../domain/ai/contracts';
import { toFinalTokenUsage } from '../../../../domain/ai/finalTokenUsage';
import type { PersistencePort } from '../../../../domain/ports/persistence';
import type { InterviewCardRepository } from '../../../cards/InterviewCardRepository';
import type { AnswerViewModel } from '../../../types/InterviewApplicationTypes';
import { hasMeaningfulAnswer } from '../../ai/answerSemantics';
import type {
  InterviewReplayCardRecordInput,
  InterviewReplayRecorder,
} from '../../replay/core/write/InterviewReplayRecorder';

/** 中文：唯一 AI 结果写入器所需的 replay 能力，不暴露其他 CRUD。 */
export type ReplayResultWriter = Pick<InterviewReplayRecorder, 'recordCard'>;

/** 中文：把面试卡片仓储和唯一 replay 写入器绑定为 AI 持久化端口。 */
export type InterviewAiPersistencePort = Pick<
  PersistencePort,
  'saveAnswer' | 'savePartial'
>;

/** 中文：创建实时面试 AI 结果的唯一持久化接线。 */
export const createInterviewAiPersistencePort = (input: {
  /** 中文：读取当前会话的问题文本和创建时间，避免误取历史同 ID 卡片。 */
  sessionCardSource: Pick<InterviewCardRepository, 'getById'>;
  /** 中文：按请求固定会话读取卡片；页面切换时优先使用该入口。 */
  getCardBySessionId?: (
    /** 中文：请求启动时捕获的面试会话 ID。 */
    sessionId: string,
    /** 中文：请求启动时捕获的稳定卡片 ID。 */
    cardId: string
  ) =>
    | ReturnType<InterviewCardRepository['getById']>
    | Promise<ReturnType<InterviewCardRepository['getById']>>;
  /** 中文：实际写入 replay/SQLite 的唯一结果写入器。 */
  replayRecorder?: ReplayResultWriter;
}): InterviewAiPersistencePort => {
  const getCard = async (cardId: string, sessionId?: string) => {
    const card =
      sessionId && input.getCardBySessionId
        ? await input.getCardBySessionId(sessionId, cardId)
        : input.sessionCardSource.getById(cardId);
    if (!card) {
      throw new Error('interview_ai_card_not_found');
    }
    return card;
  };

  const getWriter = (): ReplayResultWriter => {
    if (!input.replayRecorder) {
      throw new Error('interview_ai_result_persistence_unavailable');
    }
    return input.replayRecorder;
  };

  const toAnswerViewModel = (
    answer: AiAnswer,
    performance: AiPerformanceMetrics
  ): AnswerViewModel => ({
    summary: answer.summary,
    keyPoints: answer.keyPoints,
    explanation: answer.explanation,
    reasoning: answer.reasoning,
    usage: toFinalTokenUsage(answer.usage),
    provider: answer.provider,
    model: answer.model,
    performance,
    ...(answer.contextUsage ? { contextUsage: answer.contextUsage } : {}),
    ...(answer.memorySearchStatus
      ? { memorySearchStatus: answer.memorySearchStatus }
      : {}),
  });

  const saveAnswer = async (
    /** 中文：要更新的稳定卡片 ID。 */
    cardId: string,
    /** 中文：TaskSpec 已解释的完整 AI 结果。 */
    answer: AiAnswer,
    /** 中文：公共生命周期统计出的本次请求性能。 */
    performance: AiPerformanceMetrics,
    /** 中文：防止迟到结果覆盖新结果的提交身份。 */
    commitContext?: AiTaskCommitContext,
    /** 中文：请求启动时捕获的会话 ID，避免页面切换后写入当前会话。 */
    sessionId?: string
  ): Promise<void> => {
    const card = await getCard(cardId, sessionId);
    if (!hasMeaningfulAnswer(answer)) {
      throw new Error('interview_ai_answer_empty');
    }
    await getWriter().recordCard({
      ...(sessionId ? { sessionId } : {}),
      cardId,
      questionText: card.questionText,
      createdAt: card.createdAt,
      answer: toAnswerViewModel(answer, performance),
      answerStatus: 'done',
      ...((answer.inputImages ?? card.inputImages)?.length
        ? { inputImages: answer.inputImages ?? card.inputImages }
        : {}),
      ...(commitContext ? { commitContext } : {}),
    });
  };

  const savePartial = async (
    /** 中文：要更新的稳定卡片 ID。 */
    cardId: string,
    /** 中文：流式取消或超时时已经收到的部分结果。 */
    partial: PartialAnswer,
    /** 中文：公共生命周期统计出的本次请求性能。 */
    performance: AiPerformanceMetrics,
    /** 中文：Provider 用量、模型和输入图片等公共附加信息。 */
    options?: PartialAnswerPersistenceOptions,
    /** 中文：防止迟到结果覆盖新结果的提交身份。 */
    commitContext?: AiTaskCommitContext,
    /** 中文：请求启动时捕获的会话 ID，避免页面切换后写入当前会话。 */
    sessionId?: string
  ): Promise<void> => {
    const card = await getCard(cardId, sessionId);
    await getWriter().recordCard({
      ...(sessionId ? { sessionId } : {}),
      cardId,
      questionText: card.questionText,
      createdAt: card.createdAt,
      answer: {
        summary: partial.summary,
        keyPoints: partial.keyPoints,
        explanation: partial.explanation,
        reasoning: partial.reasoning,
        usage: toFinalTokenUsage(options?.usage),
        provider: options?.provider,
        model: options?.model,
        performance,
        ...(options?.contextUsage
          ? { contextUsage: options.contextUsage }
          : {}),
        ...(options?.memorySearchStatus
          ? { memorySearchStatus: options.memorySearchStatus }
          : {}),
      },
      answerStatus: 'partial',
      ...((options?.inputImages ?? card.inputImages)?.length
        ? { inputImages: options?.inputImages ?? card.inputImages }
        : {}),
      ...(commitContext ? { commitContext } : {}),
    });
  };

  return { saveAnswer, savePartial };
};

/** 中文：Replay 覆盖层使用的卡片结果更新端口；不暴露业务字段拼装。 */
export type InterviewAiReplayCardWriterInput = {
  /** 中文：读取当前 Replay 页面选中的会话，避免写入错误会话。 */
  resolveSessionId: () => string | null;
  /** 中文：把统一结果更新到指定卡片，并接受公共版本身份。 */
  updateCard: (
    /** 中文：目标 Replay 会话 ID。 */
    sessionId: string,
    /** 中文：目标 Replay 卡片 ID。 */
    cardId: string,
    /** 中文：统一结果 writer 转换出的卡片补丁。 */
    patch: InterviewCardUpdate,
    /** 中文：防止迟到 AI 结果覆盖新结果的提交身份。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<void>;
  /** 中文：没有选中会话时保留现有日志语义。 */
  onMissingSession?: (
    /** 中文：没有找到会话时的目标卡片 ID。 */
    cardId: string,
    /** 中文：当前结果是完整结果还是 partial 结果。 */
    answerStatus?: InterviewReplayCardRecordInput['answerStatus']
  ) => void;
  /** 中文：持久化失败时保留现有日志语义。 */
  onPersistenceError?: (
    /** 中文：持久化失败时的目标卡片 ID。 */
    cardId: string,
    /** 中文：底层 Replay 更新抛出的原始错误。 */
    error: unknown,
    /** 中文：当前结果是完整结果还是 partial 结果。 */
    answerStatus?: InterviewReplayCardRecordInput['answerStatus']
  ) => void;
};

/** 中文：把统一 AI 卡片结果转换为 Replay 既有更新字段。 */
const toReplayCardUpdate = (
  /** 中文：公共持久化适配器已经补齐的卡片结果。 */
  input: InterviewReplayCardRecordInput
): InterviewCardUpdate => ({
  summary: input.answer.summary,
  keyPoints: input.answer.keyPoints,
  explanation: input.answer.explanation,
  reasoning: input.answer.reasoning,
  answerText: input.answer.summary,
  ...(input.answerStatus ||
  input.answer.memorySearchStatus ||
  input.answer.contextUsage
    ? {
        metadata: {
          ...(input.answerStatus ? { answerStatus: input.answerStatus } : {}),
          ...(input.answer.contextUsage
            ? { contextUsage: input.answer.contextUsage }
            : {}),
          ...(input.answer.memorySearchStatus
            ? { memorySearchStatus: input.answer.memorySearchStatus }
            : {}),
        },
      }
    : {}),
  ...(input.answer.usage ? { finalTokenUsage: input.answer.usage } : {}),
  ...(input.answer.provider ? { provider: input.answer.provider } : {}),
  ...(input.answer.model ? { model: input.answer.model } : {}),
  ...(input.inputImages?.length ? { inputImages: input.inputImages } : {}),
  ...(input.answer.performance
    ? { performance: input.answer.performance }
    : {}),
});

/** 中文：让 Replay QA 复用统一结果映射和一次性交付版本保护。 */
export const createInterviewAiReplayCardWriter = (
  /** 中文：Replay 卡片更新所需的会话解析和持久化能力。 */
  input: InterviewAiReplayCardWriterInput
): ReplayResultWriter => ({
  recordCard: async (
    /** 中文：统一适配器生成的完整或 partial 卡片结果。 */
    record: InterviewReplayCardRecordInput
  ): Promise<void> => {
    const targetSessionId = record.sessionId ?? input.resolveSessionId();
    if (!targetSessionId) {
      input.onMissingSession?.(record.cardId, record.answerStatus);
      return;
    }
    try {
      await input.updateCard(
        targetSessionId,
        record.cardId,
        toReplayCardUpdate(record),
        record.commitContext
      );
    } catch (error) {
      input.onPersistenceError?.(record.cardId, error, record.answerStatus);
    }
  },
});
