// Application use case for generating one replay card review.

import { isCancelledError } from 'renderer/application/flows/ai/aiRequestErrors';
import type {
  AiTaskBusinessDelivery,
  AiTaskBusinessTerminalResult,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { InterviewCardUpdate } from 'shared/interview-replay/types';

import { mapReviewGenerationError } from './reviewGenerationError';
import { buildCardReviewInput } from './reviewInput';
import { mergeCardReviewError, mergeCardReviewReady } from './reviewMetadata';
import { assertCandidateReviewOutput } from './reviewOutputValidation';
import type {
  CardReviewInput,
  CardReviewMetadata,
  CardReviewResult,
  ReviewableInterviewCard,
} from './types';

/** 单卡复盘执行依赖，外部注入以复用现有 AI 基础设施。 */
export type CardReviewUseCaseDeps = {
  /** 执行单卡复盘 AI 任务；实现方必须走现有 raw-result AI 编排链路。 */
  executeReviewTask: (
    input: CardReviewInput,
    /** 中文：接收统一业务交付对象并负责唯一结果提交。 */
    handler: AiTaskBusinessResultHandler<
      CardReviewResult,
      CardReviewGenerateResult
    >
  ) => Promise<CardReviewGenerateResult>;
  /** 写回单卡 metadata 的持久化函数。 */
  updateCard: (
    interviewId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<unknown>;
  /** 当前时间函数；用于测试中稳定 generatedAt。 */
  now: () => number;
};

/** 单卡复盘生成结果，供批处理和测试判断是否跳过。 */
export type CardReviewGenerateResult = {
  /** 最终可用的单卡复盘 metadata。 */
  review: CardReviewMetadata;
  /** true 表示已有结果未过期，本次没有发起 AI 请求。 */
  skipped: boolean;
  /** 中文：实际发起请求时返回的唯一用户终态；跳过请求时为空。 */
  terminalEvent?: AiTaskBusinessTerminalResult<unknown>['terminalEvent'];
};

const isReadyReviewWithHash = (
  value: unknown,
  inputHash: string
): value is CardReviewMetadata =>
  typeof value === 'object' &&
  value !== null &&
  ((value as { version?: unknown }).version === 1 ||
    (value as { version?: unknown }).version === 2) &&
  (value as { status?: unknown }).status === 'ready' &&
  (value as { inputHash?: unknown }).inputHash === inputHash;

const normalizeReviewResultForInput = (
  result: CardReviewResult,
  inputCompleteness: CardReviewInput['inputCompleteness']
): CardReviewResult => {
  if (inputCompleteness === 'with_candidate_answer') {
    return result;
  }
  const {
    candidateAssessment: _candidateAssessment,
    dimensions: _dimensions,
    globalDetail: _globalDetail,
    overall: _overall,
    ...reviewOnlyResult
  } = result;
  return reviewOnlyResult;
};

export class CardReviewUseCase {
  constructor(private readonly deps: CardReviewUseCaseDeps) {}

  public async generate(input: {
    sessionId: string;
    card: ReviewableInterviewCard;
    /** 中文：是否忽略同输入的旧结果，强制发起一次新的复盘尝试。 */
    force?: boolean;
    /** AI 返回时判断本次请求是否仍可写入结果。 */
    isResultCurrent?: () => boolean;
    /** 中文：结果提交前确认请求开始时的复盘输入是否仍未变化。 */
    isInputCurrent?: (
      /** 中文：本次请求真正发送给 TaskSpec 的输入快照。 */
      reviewInput: CardReviewInput
    ) => Promise<boolean> | boolean;
  }): Promise<CardReviewGenerateResult> {
    const reviewInput = await buildCardReviewInput(input.card);
    // 没有实际回答时不得生成候选人复盘，也不能复用旧复盘。
    if (!reviewInput.candidateAnswerText) {
      throw new Error('candidate_answer_required');
    }
    const existingReview = input.card.metadata?.review;
    if (
      !input.force &&
      isReadyReviewWithHash(existingReview, reviewInput.inputHash)
    ) {
      return {
        review: existingReview,
        skipped: true,
      };
    }

    try {
      return await this.deps.executeReviewTask(reviewInput, {
        handle: async (delivery: AiTaskBusinessDelivery<CardReviewResult>) => {
          let finalizationStarted = false;
          const persistCardPatch = async (
            /** 中文：复盘结果或错误状态补丁；提交身份来自同一 delivery。 */
            patch: InterviewCardUpdate
          ): Promise<boolean> => {
            const commitContext = delivery.commitContext;
            await this.deps.updateCard(
              input.sessionId,
              input.card.cardId,
              patch,
              ...(commitContext ? [commitContext] : [])
            );
            return true;
          };
          try {
            if (delivery.outcome.status === 'failed') {
              throw delivery.outcome.error;
            }
            if (input.isResultCurrent && !input.isResultCurrent()) {
              throw { code: 'retryable', reason: 'cancelled' };
            }
            const result = normalizeReviewResultForInput(
              delivery.outcome.result,
              reviewInput.inputCompleteness
            );
            assertCandidateReviewOutput(result, reviewInput.inputCompleteness);
            if (input.isResultCurrent && !input.isResultCurrent()) {
              throw { code: 'retryable', reason: 'cancelled' };
            }
            const metadata = mergeCardReviewReady(input.card.metadata ?? {}, {
              inputHash: reviewInput.inputHash,
              inputCompleteness: reviewInput.inputCompleteness,
              result,
              generatedAt: this.deps.now(),
            });
            // 中文：输入已变化时保留有效结果，但只写入 stale，避免旧结果伪装成当前结果。
            let inputIsCurrent = true;
            if (input.isInputCurrent) {
              try {
                inputIsCurrent = await input.isInputCurrent(reviewInput);
              } catch {
                // 中文：新鲜度探测失败不阻断原有业务提交，沿用可用结果并交给后续重试。
                inputIsCurrent = true;
              }
            }
            if (!inputIsCurrent) {
              metadata.review = {
                ...metadata.review,
                status: 'stale',
              };
            }
            finalizationStarted = true;
            const event = await delivery.complete({
              persist: () => persistCardPatch({ metadata }),
            });
            if (event.status === 'discarded') {
              throw { code: 'retryable', reason: 'cancelled' };
            }
            if (event.status === 'persistence_failed') {
              // 中文：结果仍有效，交给工作流保留本地展示，不再转换成普通异常。
              return {
                review: metadata.review,
                skipped: false,
                terminalEvent: event,
              };
            }
            if (input.isResultCurrent && !input.isResultCurrent()) {
              throw { code: 'retryable', reason: 'cancelled' };
            }
            return {
              review: metadata.review,
              skipped: false,
              terminalEvent: event,
            };
          } catch (error) {
            if (isCancelledError(error) || finalizationStarted) {
              throw error;
            }
            const safeError = mapReviewGenerationError(
              error,
              'replay-card-review'
            );
            const metadata = mergeCardReviewError(input.card.metadata ?? {}, {
              inputHash: reviewInput.inputHash,
              inputCompleteness: reviewInput.inputCompleteness,
              code: safeError.code,
              message: safeError.message,
              retryable: safeError.retryable,
            });
            finalizationStarted = true;
            const event = await delivery.complete({
              persist: () => persistCardPatch({ metadata }),
              persistFailedOutcomeMetadata: true,
              ...(delivery.outcome.status === 'failed'
                ? {}
                : {
                    failureOverride: {
                      error: safeError,
                      origin: 'task_contract' as const,
                    },
                  }),
            });
            if (event.status === 'discarded') {
              throw { code: 'retryable', reason: 'cancelled' };
            }
            if (event.persistence === 'failed') {
              throw event.failure?.cause ?? new Error('card_review_not_saved');
            }
            return {
              review: metadata.review,
              skipped: false,
              terminalEvent: event,
            };
          }
        },
      });
    } catch (error) {
      if (isCancelledError(error)) {
        throw error;
      }
      throw error;
    }
  }
}
