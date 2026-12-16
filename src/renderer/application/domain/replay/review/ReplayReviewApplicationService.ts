// 复盘业务应用服务，基于共享的原始结果 AI 请求链路。

import type { ReplaySessionReviewV2Result } from 'lib/ai/resultInterpreters/interpretReplayReviewResult';
import {
  createReplayCardReviewTaskSpec,
  createReplaySessionReviewTaskSpec,
} from 'lib/ai/taskSpecs/replayReviewTaskSpecs';
import {
  type ReviewPlanGenerationTaskInput,
  createReviewPlanGenerationTaskSpec,
} from 'lib/ai/taskSpecs/reviewPlanTaskSpecs';
import type { AiProviderTransportResult } from 'lib/ai/types';
import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { InterviewCardSnapshot } from 'renderer/application/cards/InterviewCardSnapshot';
import type {
  AiTaskBusinessAdapter,
  AiTaskBusinessFailureReport,
} from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import { mapAiTaskBusinessDeliveryResult } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import type { AiTaskUserFacingTerminalEvent } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import {
  type AiTaskRuntimeFactory,
  createAiTaskRuntimeFactory,
} from 'renderer/application/runtime/factories/createAiTaskRuntime';
import type { ReviewPlanProposal } from 'shared/review-plan/types';
import type { ReplayAiRuntime } from '../core/ai/replayAiRuntime';
import type { SessionReviewTaskInput } from './SessionReviewUseCase';
import type {
  CardReviewInput,
  CardReviewResult,
  ReviewAiSourceMetadata,
} from './types';

export type ReplayReviewApplicationServiceDeps = {
  /** replay runtime 中已有的 AI facade、memory 和配置依赖。 */
  runtime: ReplayAiRuntime;
  /** 复用窗口 logger，避免在复盘链路输出敏感正文。 */
  logger: Logger;
  /** 按会话读取 replay 卡片快照；仅用于满足共享 AI 编排器的仓库依赖。 */
  getCards: (sessionId?: string) => InterviewCardSnapshot[];
};

const readCompletionReason = (
  /** 供应商返回的内部安全调试字段。 */
  result: AiProviderTransportResult | undefined
): string | undefined => {
  const streamDebug = result?._streamDebug;
  if (!streamDebug || typeof streamDebug !== 'object') return undefined;
  const completion = (streamDebug as Record<string, unknown>).completion;
  if (!completion || typeof completion !== 'object') return undefined;
  const doneReason = (completion as Record<string, unknown>).doneReason;
  return typeof doneReason === 'string' ? doneReason : undefined;
};

export class ReplayReviewApplicationService {
  private readonly aiTaskRuntime: AiTaskRuntimeFactory;

  constructor(private readonly deps: ReplayReviewApplicationServiceDeps) {
    this.aiTaskRuntime = createAiTaskRuntimeFactory({
      ...deps.runtime,
      logger: deps.logger,
      getCards: deps.getCards,
    });
  }

  private createBusinessAdapter(
    /** 中文：请求所属的遥测分组。 */
    groupId?: string,
    /** 中文：请求所属的会话，用于隔离记忆仓库快照。 */
    sessionId?: string
  ): AiTaskBusinessAdapter {
    return this.aiTaskRuntime.createBusinessAdapter({ groupId, sessionId });
  }

  /**
   * 更新后续复盘请求的记忆依赖；已在执行中的请求继续使用自己的依赖快照。
   */
  public updateMemoryDeps(
    /** 中文：设置层重新解析出的记忆 Provider。 */
    memoryProvider: MemoryProvider,
    /** 中文：设置层重新解析出的上下文组装器。 */
    contextAssembler: ContextAssembler
  ): void {
    this.aiTaskRuntime.updateMemoryDeps(memoryProvider, contextAssembler);
  }

  public async executeCardReview<THandled>(
    input: CardReviewInput,
    /** 中文：接收统一业务交付对象并负责最终领域提交。 */
    handler: AiTaskBusinessResultHandler<CardReviewResult, THandled>
  ): Promise<THandled> {
    const spec = createReplayCardReviewTaskSpec();
    return this.createBusinessAdapter(
      undefined,
      input.sessionId
    ).executeWaitTask({
      spec,
      cardId: input.cardId,
      presentationTarget: 'card',
      input: {
        sessionId: input.sessionId,
        cardId: input.cardId,
        questionText: input.questionText,
        referenceAnswer: {
          summary: input.referenceAnswer.summary ?? '',
          keyPoints: input.referenceAnswer.keyPoints,
          explanation: input.referenceAnswer.explanation ?? '',
        },
        candidateAnswerText: input.candidateAnswerText,
      },
      taskResourcePolicy: { latencyClass: 'background' },
      handler,
    });
  }

  /** 通过同一请求、公共解析和调试链路生成完整复习计划。 */
  public async executeReviewPlanGeneration(
    /** 用户确认方向后准备的短证据输入。 */ input: ReviewPlanGenerationTaskInput
  ): Promise<AiTaskBusinessDelivery<ReviewPlanProposal>> {
    const spec = createReviewPlanGenerationTaskSpec();
    return this.createBusinessAdapter().executeWaitTaskWithDelivery({
      spec,
      input,
      presentationTarget: 'plan',
      taskResourcePolicy: { latencyClass: 'background' },
    });
  }

  /** 将 Delivery 创建前的计划请求失败转交公共用户终态边界。 */
  public reportFailure(
    /** 中文：计划生成请求和公共层需要归一化的原始错误。 */
    input: AiTaskBusinessFailureReport
  ): AiTaskUserFacingTerminalEvent | undefined {
    return this.createBusinessAdapter(undefined, input.sessionId).reportFailure(
      input
    );
  }

  public async executeSessionReview<THandled>(
    input: SessionReviewTaskInput,
    /** 中文：接收统一业务交付对象并负责最终会话复盘提交。 */
    handler: AiTaskBusinessResultHandler<
      ReplaySessionReviewV2Result & ReviewAiSourceMetadata,
      THandled
    >
  ): Promise<THandled> {
    const spec = createReplaySessionReviewTaskSpec();
    let rawResult: AiProviderTransportResult | undefined;
    return this.createBusinessAdapter(
      undefined,
      input.sessionId
    ).executeWaitTask({
      spec,
      presentationTarget: 'session',
      input: {
        sessionId: input.sessionId,
        aggregate: input.aggregate,
        reviewedCards: input.reviewedCards,
        excludedCards: input.excludedCards,
      },
      taskResourcePolicy: { latencyClass: 'background' },
      onRawResult: result => {
        rawResult = result;
      },
      handler: {
        handle: delivery => {
          return handler.handle(
            mapAiTaskBusinessDeliveryResult(delivery, result => ({
              ...result,
              ...(rawResult?.provider ? { provider: rawResult.provider } : {}),
              ...(rawResult?.model ? { model: rawResult.model } : {}),
              ...(readCompletionReason(rawResult)
                ? { completionReason: readCompletionReason(rawResult) }
                : {}),
            }))
          );
        },
      },
    });
  }
}
