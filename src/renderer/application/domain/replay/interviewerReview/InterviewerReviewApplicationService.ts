// 面试官复盘业务应用服务，复用共享的原始结果 AI 请求链路。

import { estimateTextTokens } from 'lib/ai/estimateTextTokens';
import type { InterviewerFirstQuestionResult } from 'lib/ai/resultInterpreters/interpretInterviewerFirstQuestionResult';
import type { InterviewContextUsage } from 'lib/ai/taskSpecs/interviewContextUsage';
import {
  type CandidateAssessmentTaskInput,
  type InterviewerSessionReviewTaskInput,
  type NextQuestionSuggestionTaskInput,
  createCandidateAssessmentTaskSpec,
  createInterviewerFirstQuestionTaskSpec,
  createInterviewerSessionReviewTaskSpec,
  createNextQuestionSuggestionTaskSpec,
} from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import {
  type MockInterviewQuestionTaskInput,
  createMockInterviewQuestionTaskSpec,
} from 'lib/ai/taskSpecs/mockInterviewQuestionTaskSpec';
import type { AiQuestionInput } from 'lib/ai/types';
import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { InterviewCardSnapshot } from 'renderer/application/cards/InterviewCardSnapshot';
import type { AiTaskBusinessAdapter } from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import type { AiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createAiTaskRuntimeFactory } from 'renderer/application/runtime/factories/createAiTaskRuntime';
import type { ReplayAiRuntime } from '../core/ai/replayAiRuntime';
import type {
  CandidateAssessmentExecutor,
  CandidateAssessmentExecutorInput,
  CandidateAssessmentExecutorResult,
  NextQuestionSuggestionExecutor,
} from './CandidateAssessmentUseCase';
import type {
  InterviewerSessionReviewExecutor,
  InterviewerSessionReviewExecutorResult,
} from './InterviewerSessionReviewUseCase';

/**
 * File Size and Split Recommendation
 * 本文件已进入拆分评估区；后续可按首题、单题评分、换题和整轮评价拆分应用服务，
 * 由 InterviewerReviewApplicationService 继续统一实现领域端口；AI 请求的公共策略、
 * Prompt 诊断、Debug、Token 观察和交付接线统一交给 AiTaskBusinessAdapter。
 */

export type InterviewerReviewApplicationServiceDeps = {
  /** replay runtime 中已有的 AI facade、memory 和配置依赖。 */
  runtime: ReplayAiRuntime;
  /** 复用窗口 logger，避免输出敏感正文。 */
  logger: Logger;
  /** 按会话读取 replay 卡片快照；仅用于满足共享 AI 编排器的仓库依赖。 */
  getCards: (sessionId?: string) => InterviewCardSnapshot[];
  /** 同会话按时间排列的真实回答，供短期出题上下文使用。 */
  getCandidateHistory?: (sessionId: string) => Promise<
    Array<{
      /** 题卡 ID，用于停止在当前题之前。 */ cardId: string;
      /** 当时问题文本。 */ questionText: string;
      /** 候选人实际回答。 */ candidateAnswerText?: string;
    }>
  >;
};

/** 首题缺少所有有效上下文时使用的稳定业务错误码。 */
export const INTERVIEWER_FIRST_QUESTION_DIRECTION_REQUIRED =
  'interviewer_first_question_direction_required';

/** 中文：从预算筛选后的实际请求提取上下文；无法确认时不编造来源。 */
function readQuestionContextUsage(
  /** 中文：预算筛选后送往模型的请求。 */
  prepared: AiQuestionInput,
  /** 中文：筛选前供对照的历史问答。 */
  history: Array<{ question: string; answer?: string }>,
  /** 中文：历史问答实际拼接后的候选文本。 */
  historyText: string | undefined,
  /** 中文：知识检索实际拼接后的候选文本。 */
  knowledgeText: string | undefined,
  /** 中文：与候选知识文本对应的片段和来源。 */
  knowledge: NonNullable<InterviewContextUsage['details']>['knowledge'],
  /** 中文：短期记忆开启时，本次出题依赖的最近一轮真实问答。 */
  currentTurn?: { question: string; answer: string }
): InterviewContextUsage | undefined {
  try {
    const data = JSON.parse(prepared.question) as {
      /** 中文：模拟首题的面试资料和知识。 */
      interviewContext?: string;
      knowledgeContext?: string;
      questionText?: string;
      candidateAnswerText?: string;
      /** 中文：独立出题以自然标签标识已选择的材料。 */
      面试背景?: string;
      简历摘要?: string;
      岗位摘要?: string;
      当前题?: string;
      候选人实际回答?: string;
      近期面试记录?: string;
      '知识资料（仅供参考）'?: string;
      /** 中文：后续出题使用的面试资料。 */
      context?: {
        interviewContext?: string;
        resumeSummary?: string;
        jobSummary?: string;
      };
      /** 中文：后续出题经预算筛选的历史和知识。 */
      questionContext?: { historySummary?: string; knowledgeContext?: string };
    };
    const interview =
      data.面试背景 ??
      ([data.简历摘要, data.岗位摘要].filter(Boolean).join('\n') ||
        undefined) ??
      data.interviewContext ??
      data.context?.interviewContext ??
      [data.context?.resumeSummary, data.context?.jobSummary]
        .filter(Boolean)
        .join('\n');
    const priorHistory =
      historyText &&
      (data.近期面试记录 ?? data.questionContext?.historySummary) ===
        historyText
        ? history
        : [];
    const selectedCurrent =
      currentTurn &&
      (data.当前题 ?? data.questionText) === currentTurn.question &&
      (data.候选人实际回答 ?? data.candidateAnswerText) === currentTurn.answer
        ? [currentTurn]
        : [];
    const selectedHistory = [...priorHistory, ...selectedCurrent];
    const selectedKnowledge =
      data['知识资料（仅供参考）'] ??
      data.knowledgeContext ??
      data.questionContext?.knowledgeContext;
    const actualKnowledge =
      selectedKnowledge && selectedKnowledge === knowledgeText
        ? knowledge.length
          ? knowledge
          : [{ content: selectedKnowledge }]
        : [];
    const shortText = [
      priorHistory.length ? historyText : '',
      ...selectedCurrent.map(turn => `${turn.question}\n${turn.answer}`),
    ]
      .filter(Boolean)
      .join('\n');
    const tokens = (value: string | undefined) =>
      value ? estimateTextTokens(value) : 0;
    const other =
      tokens(interview) + tokens(shortText) + tokens(selectedKnowledge);
    return {
      interviewContext: Boolean(interview),
      shortTermTurns: selectedHistory.length,
      knowledgeChunks: actualKnowledge.length,
      details: { shortTerm: selectedHistory, knowledge: actualKnowledge },
      estimatedTokens: {
        system: tokens(prepared.systemPrompt),
        question: Math.max(0, tokens(prepared.question) - other),
        interview: tokens(interview),
        shortTerm: tokens(shortText),
        knowledge: tokens(selectedKnowledge),
      },
    };
  } catch {
    return undefined;
  }
}

export class InterviewerReviewApplicationService
  implements
    CandidateAssessmentExecutor,
    NextQuestionSuggestionExecutor,
    InterviewerSessionReviewExecutor
{
  private requestId = 0;
  private readonly aiTaskRuntime: ReturnType<typeof createAiTaskRuntimeFactory>;
  /** 中文：当前复盘首题知识检索使用的上下文组装器。 */
  private contextAssembler: ContextAssembler;
  /** 中文：当前复盘首题知识检索使用的记忆 Provider。 */
  private memoryProvider: MemoryProvider;

  constructor(private readonly deps: InterviewerReviewApplicationServiceDeps) {
    this.contextAssembler = deps.runtime.contextAssembler;
    this.memoryProvider = deps.runtime.memoryProvider;
    this.aiTaskRuntime = createAiTaskRuntimeFactory({
      ...deps.runtime,
      logger: deps.logger,
      getCards: deps.getCards,
      nextRequestId: () => {
        this.requestId += 1;
        return this.requestId;
      },
    });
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
    this.memoryProvider = memoryProvider;
    this.contextAssembler = contextAssembler;
    this.aiTaskRuntime.updateMemoryDeps(memoryProvider, contextAssembler);
  }

  private createBusinessAdapter(
    /** 中文：请求所属的遥测分组。 */
    groupId?: string,
    /** 中文：请求所属的会话，用于隔离记忆仓库快照。 */
    sessionId?: string
  ): AiTaskBusinessAdapter {
    return this.aiTaskRuntime.createBusinessAdapter({ groupId, sessionId });
  }

  /** 复用共享上下文装配与 raw-result 链路生成面试官模式第一道题。 */
  public async generateFirstQuestion(
    /** 当前空会话及用户可选方向。 */ input: {
      /** 当前面试会话 ID。 */
      sessionId: string;
      /** 用户自由输入的出题方向。 */
      userDirection?: string;
    }
  ): Promise<AiTaskBusinessDelivery<InterviewerFirstQuestionResult>> {
    const spec = createInterviewerFirstQuestionTaskSpec();
    const memoryConfig = this.deps.runtime.getMemoryConfig();
    const interviewContextSnapshot = this.deps.runtime.getInterviewContext?.();
    const interviewContext =
      interviewContextSnapshot?.enabled &&
      interviewContextSnapshot.promptContext?.trim()
        ? interviewContextSnapshot.promptContext.trim()
        : undefined;
    const userDirection = input.userDirection?.trim().slice(0, 500);
    let knowledgeContext: string | undefined;

    if (
      memoryConfig.longTermEnabled &&
      memoryConfig.knowledgeBaseIds?.length &&
      this.contextAssembler.assembleStructured
    ) {
      try {
        const retrievalQuestion = [
          userDirection,
          interviewContext?.slice(0, 2_000),
          '生成第一道技术面试题所需的相关知识与评价要点',
        ]
          .filter(Boolean)
          .join('\n');
        const assembled = await this.contextAssembler.assembleStructured({
          question: retrievalQuestion,
          shortTermEntries: [],
          memoryProvider: this.memoryProvider,
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermN: 0,
          longTermTopK: memoryConfig.longTermTopK,
          knowledgeBaseIds: memoryConfig.knowledgeBaseIds,
          metadata: { requestId: this.requestId + 1 },
        });
        knowledgeContext = assembled.context?.trim() || undefined;
      } catch (error) {
        this.deps.logger.warn(
          'replay.interviewer.first-question.knowledge.degraded',
          {
            reason: error instanceof Error ? error.name : 'unknown_error',
          }
        );
      }
    }

    // 知识库已配置但检索为空或不可用时，仍必须以真实有效输入为准。
    if (!interviewContext && !knowledgeContext && !userDirection) {
      throw new Error(INTERVIEWER_FIRST_QUESTION_DIRECTION_REQUIRED);
    }

    const businessAdapter = this.createBusinessAdapter(
      undefined,
      input.sessionId
    );

    return businessAdapter.executeWaitTaskWithDelivery({
      spec,
      presentationTarget: 'session',
      input: {
        sessionId: input.sessionId,
        interviewContext,
        knowledgeContext,
        userDirection,
      },
      taskResourcePolicy: { latencyClass: 'interactive' },
    });
  }

  /** 为模拟面试生成题目，复用现有上下文装配和统一 AI 交付。 */
  public async generateMockQuestion(
    /** 本轮面试事实与所选难度。 */ input: Pick<
      MockInterviewQuestionTaskInput,
      | 'sessionId'
      | 'difficulty'
      | 'previousQuestion'
      | 'candidateAnswer'
      | 'avoidRepeatedQuestion'
    >
  ): Promise<AiTaskBusinessDelivery<InterviewerFirstQuestionResult>> {
    const snapshot = this.deps.runtime.getInterviewContext?.();
    // 模拟面试以本场资料为输入，不受实时面试的上下文开关控制。
    const interviewContext = snapshot?.promptContext?.trim() || undefined;
    const config = this.deps.runtime.getMemoryConfig();
    let knowledgeContext: string | undefined;
    let knowledgeDegraded = false;
    let knowledgeChunks: string[] = [];
    let knowledgeDetails: Array<{
      source?: string;
      score?: number;
      contextExpanded?: boolean;
      pageNumber?: number;
      sectionPath?: string[];
    }> = [];
    if (
      config.longTermEnabled &&
      config.knowledgeBaseIds?.length &&
      this.contextAssembler.assembleStructured
    ) {
      try {
        const assembled = await this.contextAssembler.assembleStructured({
          question: [
            input.previousQuestion,
            input.candidateAnswer,
            interviewContext?.slice(0, 2000),
          ]
            .filter(Boolean)
            .join('\n'),
          shortTermEntries: [],
          memoryProvider: this.memoryProvider,
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermN: 0,
          longTermTopK: config.longTermTopK,
          knowledgeBaseIds: config.knowledgeBaseIds,
          metadata: {
            requestId: this.requestId + 1,
            setLongTermDegradedReason: () => {
              knowledgeDegraded = true;
            },
            setLongTermChunks: chunks => {
              knowledgeChunks = chunks;
            },
            setLongTermDetails: details => {
              knowledgeDetails = details;
            },
          },
        });
        knowledgeContext = assembled.context?.trim() || undefined;
      } catch (error) {
        knowledgeDegraded = true;
        this.deps.logger.warn('replay.mock.question.knowledge.degraded', {
          reason: error instanceof Error ? error.name : 'unknown_error',
        });
      }
    }
    let contextUsage: InterviewContextUsage | undefined;
    const delivery = await this.createBusinessAdapter(
      undefined,
      input.sessionId
    ).executeWaitTaskWithDelivery({
      spec: createMockInterviewQuestionTaskSpec(),
      presentationTarget: 'session',
      input: { ...input, interviewContext, knowledgeContext },
      onPreparedInput: prepared => {
        contextUsage = readQuestionContextUsage(
          prepared,
          [],
          undefined,
          knowledgeContext,
          knowledgeChunks.map((content, index) => ({
            content,
            ...knowledgeDetails[index],
          }))
        );
        if (contextUsage) {
          contextUsage.knowledgeStatus = !config.longTermEnabled
            ? 'disabled'
            : !config.knowledgeBaseIds?.length
              ? 'not_configured'
              : knowledgeDegraded
                ? 'degraded'
                : !knowledgeContext
                  ? 'empty'
                  : contextUsage.knowledgeChunks
                    ? 'used'
                    : 'budget_excluded';
        }
      },
      taskResourcePolicy: { latencyClass: 'interactive' },
    });
    return { ...delivery, ...(contextUsage ? { contextUsage } : {}) };
  }

  public async assessCandidateAnswer(
    input: CandidateAssessmentExecutorInput
  ): Promise<AiTaskBusinessDelivery<CandidateAssessmentExecutorResult>> {
    const spec = createCandidateAssessmentTaskSpec();
    return this.createBusinessAdapter(
      undefined,
      input.sessionId
    ).executeWaitTaskWithDelivery({
      spec,
      presentationTarget: 'card',
      input: input as CandidateAssessmentTaskInput,
      taskResourcePolicy: { latencyClass: 'background' },
    });
  }

  /** 复用共享原始结果链路，只生成当前卡片的替代下一题。 */
  public async suggestNextQuestion(
    /** 当前题事实、出题方向及调用方提供的可选上下文。 */
    input: Parameters<NextQuestionSuggestionExecutor['suggestNextQuestion']>[0]
  ): Promise<
    AiTaskBusinessDelivery<
      NonNullable<CandidateAssessmentExecutorResult['nextQuestion']>
    >
  > {
    const spec = createNextQuestionSuggestionTaskSpec();
    const config = this.deps.runtime.getMemoryConfig();
    let historySummary: string | undefined;
    let knowledgeContext: string | undefined;
    let knowledgeDegraded = false;
    let history: Array<{ question: string; answer?: string }> = [];
    let knowledgeChunks: string[] = [];
    let knowledgeDetails: Array<{
      source?: string;
      score?: number;
      contextExpanded?: boolean;
      pageNumber?: number;
      sectionPath?: string[];
    }> = [];
    if (
      config.shortTermEnabled &&
      config.shortTermN > 0 &&
      this.deps.getCandidateHistory
    ) {
      try {
        const cards = await this.deps.getCandidateHistory(input.sessionId);
        const currentIndex = cards.findIndex(
          card => card.cardId === input.cardId
        );
        const previous = currentIndex < 0 ? [] : cards.slice(0, currentIndex);
        const previousCount = Math.max(0, config.shortTermN);
        history = (
          previousCount
            ? previous
                .filter(card => card.candidateAnswerText?.trim())
                .slice(-previousCount)
            : []
        ).map(card => ({
          question: card.questionText,
          answer: card.candidateAnswerText,
        }));
        historySummary =
          history
            .map(card => `问题：${card.question}\n回答：${card.answer}`)
            .join('\n\n') || undefined;
      } catch (error) {
        this.deps.logger.warn(
          'replay.interviewer.next-question.history.degraded',
          { reason: error instanceof Error ? error.name : 'unknown_error' }
        );
      }
    }
    if (
      config.longTermEnabled &&
      config.knowledgeBaseIds?.length &&
      this.contextAssembler.assembleStructured
    ) {
      try {
        const assembled = await this.contextAssembler.assembleStructured({
          question: input.questionText,
          shortTermEntries: [],
          memoryProvider: this.memoryProvider,
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermN: 0,
          longTermTopK: config.longTermTopK,
          knowledgeBaseIds: config.knowledgeBaseIds,
          metadata: {
            requestId: this.requestId + 1,
            longTermTimeoutMs: 1200,
            allowLongTermConfigurationFallback: true,
            setLongTermDegradedReason: () => {
              knowledgeDegraded = true;
            },
            setLongTermChunks: chunks => {
              knowledgeChunks = chunks;
            },
            setLongTermDetails: details => {
              knowledgeDetails = details;
            },
          },
        });
        knowledgeContext = assembled.context?.trim() || undefined;
      } catch (error) {
        knowledgeDegraded = true;
        this.deps.logger.warn(
          'replay.interviewer.next-question.knowledge.degraded',
          { reason: error instanceof Error ? error.name : 'unknown_error' }
        );
      }
    }
    let contextUsage: InterviewContextUsage | undefined;
    const delivery = await this.createBusinessAdapter(
      undefined,
      input.sessionId
    ).executeWaitTaskWithDelivery({
      spec,
      presentationTarget: 'card',
      input: {
        ...input,
        ...(this.deps.runtime.getInterviewContext?.().enabled === false
          ? {
              interviewContext: undefined,
              resumeSummary: undefined,
              jobSummary: undefined,
            }
          : {}),
        questionContext: {
          ...input.questionContext,
          ...(historySummary ? { historySummary } : {}),
          ...(knowledgeContext ? { knowledgeContext } : {}),
        },
      } as NextQuestionSuggestionTaskInput,
      onPreparedInput: prepared => {
        contextUsage = readQuestionContextUsage(
          prepared,
          history,
          historySummary,
          knowledgeContext,
          knowledgeChunks.map((content, index) => ({
            content,
            ...knowledgeDetails[index],
          })),
          config.shortTermEnabled && config.shortTermN > 0
            ? {
                question: input.questionText,
                answer: input.candidateAnswerText,
              }
            : undefined
        );
        if (contextUsage) {
          contextUsage.knowledgeStatus = !config.longTermEnabled
            ? 'disabled'
            : !config.knowledgeBaseIds?.length
              ? 'not_configured'
              : knowledgeDegraded
                ? 'degraded'
                : !knowledgeContext
                  ? 'empty'
                  : contextUsage.knowledgeChunks
                    ? 'used'
                    : 'budget_excluded';
        }
      },
      taskResourcePolicy: { latencyClass: 'interactive' },
    });
    return { ...delivery, ...(contextUsage ? { contextUsage } : {}) };
  }

  public async reviewSession(
    /** 客户端聚合和单卡证据组成的整轮 v2 输入。 */
    input: Parameters<InterviewerSessionReviewExecutor['reviewSession']>[0]
  ): Promise<AiTaskBusinessDelivery<InterviewerSessionReviewExecutorResult>> {
    const spec = createInterviewerSessionReviewTaskSpec();
    return this.createBusinessAdapter(
      undefined,
      input.sessionId
    ).executeWaitTaskWithDelivery({
      spec,
      presentationTarget: 'session',
      input: input as InterviewerSessionReviewTaskInput,
      taskResourcePolicy: { latencyClass: 'background' },
    });
  }
}
