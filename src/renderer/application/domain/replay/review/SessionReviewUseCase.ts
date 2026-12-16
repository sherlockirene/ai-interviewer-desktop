// Application use case for composing one candidate session review from card reviews.

import type { ReplaySessionReviewV2Result } from 'lib/ai/resultInterpreters/interpretReplayReviewResult';
import type { ReplaySessionReviewTaskInput } from 'lib/ai/taskSpecs/replayReviewTaskSpecs';
import type {
  AiTaskBusinessDelivery,
  AiTaskBusinessTerminalResult,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import { isAiTaskDiscardedError } from 'renderer/application/flows/ai/aiTaskOutcome';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type {
  InterviewCard,
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';

import { buildCandidateSessionCardSources } from './candidateSessionReviewAggregation';
import {
  finalizeCandidateSessionReview,
  prepareCandidateSessionReview,
} from './candidateSessionReviewAiMapping';
import { mapReviewGenerationError } from './reviewGenerationError';
import { selectAnsweredReviewCards } from './reviewInput';
import type {
  CardReviewMetadata,
  ReviewAiSourceMetadata,
  SessionReviewMetadataContainer,
} from './types';

/** 整场复盘 AI 任务输入；正文只含短证据编号，真实 ID 仅用于请求遥测。 */
export type SessionReviewTaskInput = ReplaySessionReviewTaskInput;

/** 整场复盘执行依赖，外部注入以复用现有 AI 基础设施。 */
export type SessionReviewUseCaseDeps = {
  /** 执行整场复盘 AI 任务；实现方必须走现有 raw-result AI 编排链路。 */
  executeSessionReviewTask: (
    input: SessionReviewTaskInput,
    /** 中文：接收统一业务交付对象并负责唯一会话提交。 */
    handler: AiTaskBusinessResultHandler<
      ReplaySessionReviewV2Result & ReviewAiSourceMetadata,
      AiTaskBusinessTerminalResult<SessionReviewMetadataContainer> | 'discarded'
    >
  ) => Promise<
    AiTaskBusinessTerminalResult<SessionReviewMetadataContainer> | 'discarded'
  >;
  /** 写回 session metadata 的持久化函数。 */
  updateSession: (
    sessionId: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<unknown>;
  /** 当前时间函数；用于测试中稳定 generatedAt。 */
  now: () => number;
};

const readCardReview = (
  /** 卡片 metadata 中尚未验证的复盘值。 */ value: unknown
): CardReviewMetadata | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  const candidate = value as Partial<CardReviewMetadata>;
  if (
    (candidate.version !== 1 && candidate.version !== 2) ||
    typeof candidate.status !== 'string'
  ) {
    return undefined;
  }
  return candidate as CardReviewMetadata;
};

/** 通过生成时间和卡片 ID 形成可复现的真实题序。 */
const sortCards = (
  /** 当前会话全部卡片。 */ cards: InterviewCard[]
): InterviewCard[] =>
  [...cards].sort(
    (left, right) =>
      left.createdAt - right.createdAt ||
      left.cardId.localeCompare(right.cardId)
  );

export class SessionReviewUseCase {
  constructor(private readonly deps: SessionReviewUseCaseDeps) {}

  public async generate(input: {
    /** 当前完整会话快照。 */
    session: InterviewSession;
    /** 聚合前已由工作流重新校验过期状态的全部卡片。 */
    cards: InterviewCard[];
    /** AI 返回时判断本次聚合输入是否仍然有效。 */
    isResultCurrent?: () => boolean | Promise<boolean>;
  }): Promise<
    AiTaskBusinessTerminalResult<SessionReviewMetadataContainer> | 'discarded'
  > {
    const orderedCards = sortCards(input.cards);
    // 历史复盘不能替代当前仍然存在的实际回答。
    const answeredIds = new Set(
      selectAnsweredReviewCards(orderedCards).map(card => card.cardId)
    );
    const sources = orderedCards.map(card => ({
      cardId: card.cardId,
      review: readCardReview(card.metadata?.review),
    }));
    const cards = buildCandidateSessionCardSources(
      orderedCards.map((card, index) => ({
        cardId: card.cardId,
        order: index + 1,
        questionText: card.questionText,
        reviewInputMatches: true,
        hasCandidateAnswer: answeredIds.has(card.cardId),
        review: sources[index]?.review,
      }))
    );
    const prepared = prepareCandidateSessionReview({ cards, sources });
    try {
      return await this.deps.executeSessionReviewTask(
        {
          sessionId: input.session.id,
          ...prepared.aiPayload,
        },
        {
          handle: async (
            delivery: AiTaskBusinessDelivery<
              ReplaySessionReviewV2Result & ReviewAiSourceMetadata
            >
          ) => {
            let resultWithSource: ReplaySessionReviewV2Result &
              ReviewAiSourceMetadata;
            let narrativeError:
              | ReturnType<typeof mapReviewGenerationError>
              | undefined;
            if (delivery.outcome.status === 'failed') {
              narrativeError = mapReviewGenerationError(
                delivery.outcome.error,
                'replay-session-review'
              );
              resultWithSource = {
                overallSummary: '',
                trendExplanation: '',
                stableStrengths: [],
                recurringGaps: [],
                dimensionInsights: {},
                priorityCardExplanations: [],
                studyPhases: [],
              };
            } else {
              resultWithSource = delivery.outcome.result;
            }
            if (input.isResultCurrent && !(await input.isResultCurrent())) {
              await delivery.discard();
              return 'discarded';
            }
            const { provider, model, completionReason, ...aiResult } =
              resultWithSource;
            const result = finalizeCandidateSessionReview({
              prepared,
              aiResult,
              narrativeError,
              providerOutputTruncated: completionReason === 'length',
            });
            const sourceCardIds = result.report.aggregate.includedCardIds;
            const unreviewedCardIds = result.report.aggregate.excludedCardIds;
            const metadata: SessionReviewMetadataContainer = {
              ...input.session.metadata,
              review: {
                version: 2,
                status: 'ready',
                generatedAt: this.deps.now(),
                sourceCardCount: sourceCardIds.length,
                sourceCardIds,
                unreviewedCardIds,
                ...(provider ? { provider } : {}),
                ...(model ? { model } : {}),
                result,
              },
            };
            const event = await delivery.complete({
              ...(delivery.outcome.status === 'failed'
                ? { recoveredResultStatus: 'partial' as const }
                : {}),
              persist: async () => {
                await this.deps.updateSession(
                  input.session.id,
                  { metadata },
                  delivery.commitContext
                );
                return true;
              },
            });
            if (event.status === 'discarded') {
              return 'discarded';
            }
            if (input.isResultCurrent && !(await input.isResultCurrent())) {
              return 'discarded';
            }
            return {
              result: metadata,
              terminalEvent: event,
            };
          },
        }
      );
    } catch (error) {
      if (isAiTaskDiscardedError(error)) {
        return 'discarded';
      }
      throw error;
    }
  }
}
