import { isCancelledError } from 'renderer/application/flows/ai/aiRequestErrors';
import { buildReplayReviewRequestMeta } from 'renderer/application/flows/ai/aiRequestMeta';
import {
  type AiTaskBusinessDelivery,
  isUsableAiTaskPersistenceFailureEvent,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import type { AiTaskUserFacingTerminalEvent } from 'renderer/application/flows/ai/aiTaskUserFacingState';
// 专注复习 Attempt 的应用层生命周期边界。
import type {
  CardMemoryState,
  CommitPracticeReviewInput,
  PracticeAttempt,
  PracticeAudioBinding,
  ReviewPlanArtifact,
  ReviewPlanIntensity,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import { ReplayRequestFreshnessPolicy } from '../replay/core/ai/ReplayRequestFreshnessPolicy';
import { mapReviewGenerationError } from '../replay/review/reviewGenerationError';
import { buildCardReviewInput } from '../replay/review/reviewInput';
import {
  mergeCardReviewError,
  mergeCardReviewReady,
} from '../replay/review/reviewMetadata';
import { assertCandidateReviewOutput } from '../replay/review/reviewOutputValidation';
import type {
  CardReviewInput,
  CardReviewMetadata,
  CardReviewResult,
} from '../replay/review/types';
import { ReviewFsrsScheduler } from './ReviewFsrsScheduler';
import { mergePracticeTranscriptionText } from './practiceTranscription';

/** 专注复习 Attempt 服务依赖。 */
export interface PracticeAttemptServiceDeps {
  /** 读取一张卡的所有历史练习。 */
  listPracticeAttempts: (cardId: string) => Promise<PracticeAttempt[]>;
  /** 幂等保存草稿或完成态练习。 */
  savePracticeAttempt: (value: PracticeAttempt) => Promise<PracticeAttempt>;
  /** 保存已解析的 AI 复盘产物。 */
  saveArtifact: (value: ReviewPlanArtifact) => Promise<ReviewPlanArtifact>;
  /** 复用生产单卡复盘请求、解析和调试链路。 */
  executeCardReview: (
    input: CardReviewInput,
    /** 中文：由 Attempt 业务层消费结果并完成唯一持久化提交。 */
    handler: AiTaskBusinessResultHandler<
      CardReviewResult,
      PracticeAttemptReviewResult
    >
  ) => Promise<PracticeAttemptReviewResult>;
  /** 取消当前卡片对应的统一 AI 请求。 */
  cancelAiRequest: (scopeKey: string) => void;
  /** 解析当前卡片在所有激活计划中要求最高的复习强度。 */
  resolveCardReviewIntensity: (cardId: string) => Promise<ReviewPlanIntensity>;
  /** 读取当前卡片的 FSRS 记忆状态。 */
  listCardMemoryStates: (cardIds: string[]) => Promise<CardMemoryState[]>;
  /** 原子保存完成态 Attempt、FSRS 状态和不可变迁移日志。 */
  commitPracticeReview: (
    input: CommitPracticeReviewInput
  ) => Promise<PracticeAttempt>;
  /** 当前时间。 */
  now: () => number;
  /** 生成稳定业务标识。 */
  createId: (prefix: string) => string;
}

/** 单次 Attempt 复盘返回值。 */
export interface PracticeAttemptReviewResult {
  /** 已绑定复盘产物的 Attempt。 */
  attempt: PracticeAttempt;
  /** 可直接映射到既有单卡复盘 UI 的元数据。 */
  review: CardReviewMetadata;
  /** 中文：有效结果未能持久化时返回的公共终态；正常成功时缺省。 */
  terminalEvent?: AiTaskUserFacingTerminalEvent;
}

/** 把页面意图收敛为可持久化的 Attempt 生命周期。 */
export class PracticeAttemptService {
  private readonly scheduler = new ReviewFsrsScheduler();
  private readonly freshnessPolicy = new ReplayRequestFreshnessPolicy();
  /** 当前卡片对应的实际请求作用域；取消入口只知道卡片 ID。 */
  private readonly activeScopeByCardId = new Map<string, string>();
  constructor(private readonly deps: PracticeAttemptServiceDeps) {}

  public async openDraft(input: {
    /** 当前原子复习卡。 */
    card: ReviewPracticeCard;
    /** 当前计划标识。 */
    planId: string;
    /** 本次练习模式；缺省为正式排期练习。 */
    practiceMode?: 'scheduled' | 'reinforcement' | 'consolidation' | 'exam';
    /** 当前不可变计划版本。 */
    planVersionId?: string;
  }): Promise<PracticeAttempt> {
    const attempts = await this.deps.listPracticeAttempts(input.card.cardId);
    const practiceMode = input.practiceMode ?? 'scheduled';
    const existing = attempts.find(
      attempt =>
        attempt.status === 'draft' &&
        attempt.planId === input.planId &&
        (attempt.practiceMode ?? 'scheduled') === practiceMode
    );
    if (existing) return existing;
    const now = this.deps.now();
    const draft: PracticeAttempt = {
      id: this.deps.createId('practice-attempt'),
      cardId: input.card.cardId,
      planId: input.planId,
      practiceMode,
      planVersionId: input.planVersionId,
      answerText: '',
      audioBindings: [],
      cardSnapshot: {
        cardId: input.card.cardId,
        contentVersion: input.card.contentVersion,
        questionText: input.card.questionText,
        summary: input.card.summary,
        keyPoints: input.card.keyPoints,
        explanation: input.card.explanation,
        capturedAt: now,
      },
      status: 'draft',
      startedAt: now,
    };
    return this.deps.savePracticeAttempt(draft);
  }

  public async saveAnswer(
    attempt: PracticeAttempt,
    answerText: string
  ): Promise<PracticeAttempt> {
    return this.deps.savePracticeAttempt({ ...attempt, answerText });
  }

  /** 把一次语音提交的文字与音频证据原子写入草稿。 */
  public async appendSpeech(
    attempt: PracticeAttempt,
    input: {
      /** 本次语音识别得到的新增文字。 */
      text: string;
      /** 本次语音捕获产生的音频证据。 */
      bindings: PracticeAudioBinding[];
    }
  ): Promise<PracticeAttempt> {
    const previous = attempt.answerText?.trim() ?? '';
    const incoming = input.text.trim();
    const bindingsById = new Map(
      attempt.audioBindings.map(binding => [binding.segmentId, binding])
    );
    for (const binding of input.bindings) {
      bindingsById.set(binding.segmentId, {
        ...bindingsById.get(binding.segmentId),
        ...binding,
      });
    }
    return this.deps.savePracticeAttempt({
      ...attempt,
      answerText: mergePracticeTranscriptionText({
        answerText: previous,
        nextText: incoming,
      }),
      audioBindings: [...bindingsById.values()],
    });
  }

  public async generateReview(input: {
    /** 当前草稿或已完成 Attempt。 */
    attempt: PracticeAttempt;
    /** 当前卡片内容。 */
    card: ReviewPracticeCard;
  }): Promise<PracticeAttemptReviewResult> {
    if (!input.attempt.answerText?.trim())
      throw new Error('practice_answer_required');
    const scopeKey = buildReplayReviewRequestMeta({
      taskType: 'replay-card-review',
      sessionId: input.card.sourceSessionId ?? `practice:${input.card.cardId}`,
      cardId: input.card.cardId,
    }).scopeKey;
    if (!scopeKey) throw new Error('replay_card_review_scope_required');
    const reviewInput = await buildCardReviewInput({
      cardId: input.card.cardId,
      interviewId:
        input.card.sourceSessionId ?? `practice:${input.card.cardId}`,
      questionText: input.card.questionText,
      summary: input.card.summary,
      keyPoints: input.card.keyPoints,
      explanation: input.card.explanation,
      createdAt: input.attempt.startedAt,
      metadata: { candidateAnswerText: input.attempt.answerText },
    });
    const request = this.freshnessPolicy.begin(scopeKey);
    this.activeScopeByCardId.set(input.card.cardId, scopeKey);
    const finishRequest = () => {
      this.freshnessPolicy.finish(request);
      if (this.activeScopeByCardId.get(input.card.cardId) === scopeKey) {
        this.activeScopeByCardId.delete(input.card.cardId);
      }
    };
    try {
      if (!this.freshnessPolicy.isCurrent(request)) {
        throw { code: 'retryable', reason: 'cancelled' };
      }
      return await this.deps.executeCardReview(reviewInput, {
        handle: async (
          delivery: AiTaskBusinessDelivery<CardReviewResult>
        ): Promise<PracticeAttemptReviewResult> => {
          let review: CardReviewMetadata;
          try {
            if (!this.freshnessPolicy.isCurrent(request)) {
              throw { code: 'retryable', reason: 'cancelled' };
            }
            if (delivery.outcome.status === 'failed') {
              throw delivery.outcome.error;
            }
            assertCandidateReviewOutput(
              delivery.outcome.result,
              reviewInput.inputCompleteness
            );
            review = mergeCardReviewReady(
              {},
              {
                inputHash: reviewInput.inputHash,
                inputCompleteness: reviewInput.inputCompleteness,
                result: delivery.outcome.result,
                generatedAt: this.deps.now(),
              }
            ).review;
          } catch (error) {
            if (
              isCancelledError(error) ||
              !this.freshnessPolicy.isCurrent(request)
            ) {
              throw isCancelledError(error)
                ? error
                : { code: 'retryable', reason: 'cancelled' };
            }
            const safeError = mapReviewGenerationError(
              error,
              'replay-card-review'
            );
            review = mergeCardReviewError(
              {},
              {
                inputHash: reviewInput.inputHash,
                inputCompleteness: reviewInput.inputCompleteness,
                code: safeError.code,
                message: safeError.message,
                retryable: safeError.retryable,
              }
            ).review;
          }

          if (!this.freshnessPolicy.isCurrent(request)) {
            throw { code: 'retryable', reason: 'cancelled' };
          }
          let attempt: PracticeAttempt | undefined;
          const event = await delivery.complete({
            ...(review.status === 'error'
              ? {
                  persistFailedOutcomeMetadata: true,
                  ...(delivery.outcome.status === 'failed'
                    ? {}
                    : {
                        failureOverride: {
                          error: review.error,
                          origin: 'task_contract' as const,
                        },
                      }),
                }
              : {}),
            persist: async () => {
              const artifact = await this.deps.saveArtifact({
                id: this.deps.createId('attempt-review'),
                kind: 'attempt_review',
                payload: review,
                inputFingerprint: reviewInput.inputHash,
                createdAt: this.deps.now(),
              });
              if (!this.freshnessPolicy.isCurrent(request)) return false;
              attempt = await this.deps.savePracticeAttempt({
                ...input.attempt,
                aiReviewArtifactId: artifact.id,
              });
              return true;
            },
          });
          const hasUsablePersistenceFailure =
            isUsableAiTaskPersistenceFailureEvent(event);
          if (event.persistence !== 'succeeded') {
            if (hasUsablePersistenceFailure) {
              return {
                attempt: attempt ?? input.attempt,
                review,
                terminalEvent: event,
              };
            }
            throw { code: 'retryable', reason: 'cancelled' };
          }
          if (!attempt) {
            throw new Error('practice_review_persistence_missing');
          }
          return { attempt, review };
        },
      });
    } catch (error) {
      if (isCancelledError(error) || !this.freshnessPolicy.isCurrent(request)) {
        throw isCancelledError(error)
          ? error
          : { code: 'retryable', reason: 'cancelled' };
      }
      throw error;
    } finally {
      finishRequest();
    }
  }

  /** 取消当前卡片的 AI 复盘，并阻止迟到结果写入。 */
  public cancelReview(/** 待取消复盘的卡片 ID。 */ cardId: string): void {
    const scopeKey = this.activeScopeByCardId.get(cardId);
    if (!scopeKey) return;
    const cancelledScopeKey = this.freshnessPolicy.cancel(scopeKey);
    if (cancelledScopeKey) this.deps.cancelAiRequest(cancelledScopeKey);
  }

  /** 放弃当前草稿但不产生正式排期变化，供“稍后再答”使用。 */
  public async abandon(
    /** 当前尚未完成的练习草稿。 */ attempt: PracticeAttempt
  ): Promise<PracticeAttempt> {
    return this.deps.savePracticeAttempt({ ...attempt, status: 'abandoned' });
  }

  public async complete(
    attempt: PracticeAttempt,
    rating: NonNullable<PracticeAttempt['selfRating']>
  ): Promise<PracticeAttempt> {
    const completed: PracticeAttempt = {
      ...attempt,
      selfRating: rating,
      status: 'completed',
      completedAt: this.deps.now(),
    };
    if (
      attempt.practiceMode === 'reinforcement' ||
      attempt.practiceMode === 'consolidation' ||
      attempt.practiceMode === 'exam'
    )
      return this.deps.savePracticeAttempt(completed);
    const intensity = await this.deps.resolveCardReviewIntensity(
      attempt.cardId
    );
    const [current] = await this.deps.listCardMemoryStates([attempt.cardId]);
    const result = this.scheduler.review({
      cardId: attempt.cardId,
      attemptId: attempt.id,
      rating,
      intensity,
      reviewedAt: completed.completedAt ?? this.deps.now(),
      current,
    });
    return this.deps.commitPracticeReview({
      attempt: completed,
      memoryState: result.stateAfter,
      reviewLog: result.log,
      expectedMemoryVersion: current?.version ?? 0,
    });
  }
}
