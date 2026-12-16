// 面试官首题应用服务，负责空会话校验、AI 调用与完整卡片原子落库。

import type { InterviewerFirstQuestionResult } from 'lib/ai/resultInterpreters/interpretInterviewerFirstQuestionResult';
import type { MockInterviewQuestionTaskInput } from 'lib/ai/taskSpecs/mockInterviewQuestionTaskSpec';
import { getInterviewSessionKind } from 'renderer/application/domain/interviewMode/interviewSessionKind';
import type {
  AiTaskBusinessDelivery,
  AiTaskBusinessTerminalResult,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { isUsableAiTaskPersistenceFailureEvent } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { isAiTaskDiscardedError } from 'renderer/application/flows/ai/aiTaskOutcome';
import type { AiTaskUserFacingTerminalEvent } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewSession,
} from 'shared/interview-replay/types';
import { mapReviewGenerationError } from '../review/reviewGenerationError';
import { readInterviewContextSummaries } from './CandidateAssessmentUseCase';
import type { MockNextQuestionStrategyService } from './MockNextQuestionStrategyService';
import { repeatsCandidateAnswer, repeatsQuestionInstruction } from './nextQuestionDraftQuality';
import { readConsecutiveFollowUps } from './questionDirectionPolicy';

/** 首题 AI 执行端口；由面试官复盘应用服务实现。 */
export type InterviewerFirstQuestionExecutor = {
  /** 为模拟会话生成首题。 */
  generateMockQuestion?: (
    /** 模拟会话和难度。 */ input: Pick<
      MockInterviewQuestionTaskInput,
      | 'sessionId'
      | 'difficulty'
      | 'previousQuestion'
      | 'candidateAnswer'
      | 'avoidRepeatedQuestion'
    >
  ) => Promise<AiTaskBusinessDelivery<InterviewerFirstQuestionResult>>;
  /** 根据会话上下文和用户方向生成结构化首题。 */
  generateFirstQuestion: (
    /** 当前空会话及可选方向。 */ input: {
      /** 当前面试会话 ID。 */
      sessionId: string;
      /** 用户自由输入的出题方向。 */
      userDirection?: string;
    }
  ) => Promise<AiTaskBusinessDelivery<InterviewerFirstQuestionResult>>;
};

/** 首题应用服务依赖；所有 IO 继续复用 replay 现有端口。 */
export type InterviewerFirstQuestionServiceDeps = {
  /** 中文：取消当前模拟题关联的复盘和出题请求。 */
  cancelMockRequest?: (sessionId: string, cardId: string) => void;
  /** 模拟面试复盘与共用策略出题端口。 */
  nextQuestionStrategy?: Pick<MockNextQuestionStrategyService, 'prepare'>;
  /** 可选 AI executor；运行时未配置 AI 时为空。 */
  executor?: InterviewerFirstQuestionExecutor;
  /** 读取当前选中会话，防止跨会话晚到结果落库。 */
  getSession: (sessionId: string) => InterviewSession | undefined;
  /** 判断请求所属会话是否仍是当前展示的会话。 */
  isCurrentSession?: (sessionId: string) => boolean;
  /** 按会话读取当前已知卡片总数，用于快速拒绝非空会话。 */
  getKnownCardCount: (sessionId?: string) => number;
  /** 读取不受分页和搜索影响的完整卡片集合。 */
  loadFullCards: (sessionId: string) => Promise<InterviewCard[]>;
  /** 使用 replay 既有 upsert 链路一次写入完整卡片。 */
  createCardFromInput: (
    /** 已校验的完整卡片持久化输入。 */ input: InterviewCardCreateInput
  ) => Promise<InterviewCard | null>;
  /** 发布仅供 UI 消费的首题生成状态。 */
  setStatus: (
    /** 当前生成阶段。 */ status: 'idle' | 'generating' | 'error',
    /** 脱敏错误信息；非错误状态为空。 */ errorMessage: string | undefined,
    /** 状态所属的面试会话 ID，用于隔离晚到结果。 */ sessionId: string
  ) => void;
  /** 可注入时钟，保证测试稳定。 */
  now: () => number;
};

/** 用户出题方向最大字符数，避免自由输入无限放大 Prompt。 */
export const INTERVIEWER_FIRST_QUESTION_DIRECTION_LIMIT = 500;

/** 首题保存失败时仍可交给当前会话页面的完整卡片结果。 */
export type InterviewerFirstQuestionGenerateResult =
  | InterviewCard
  | null
  | AiTaskBusinessTerminalResult<InterviewCard>;

/** 中文：首题结果已生成但尚未保存时的用户提示。 */
export const INTERVIEWER_FIRST_QUESTION_NOT_SAVED_MESSAGE =
  '首题已生成，但尚未保存。';

/** 忽略空白与标点比较题目，阻止模型原样重复已问过的问题。 */
const normalizeMockQuestion = (question: string): string =>
  question
    .normalize('NFKC')
    .replace(/[\s\p{P}\p{S}]/gu, '')
    .toLowerCase();

/** 中文：只保存当前出题请求实际返回的模型和用量，不把预估值当成实际值。 */
const questionTelemetry = (
  /** 中文：当前题目独立请求的公共交付对象。 */
  delivery: AiTaskBusinessDelivery<unknown>
): Partial<InterviewCardCreateInput> => {
  const snapshot = delivery.telemetry?.snapshot;
  if (!snapshot) return {};
  const { actualInputTokens: input, actualOutputTokens: output } = snapshot;
  return {
    ...(snapshot.provider ? { provider: snapshot.provider } : {}),
    ...(snapshot.model ? { model: snapshot.model } : {}),
    ...(typeof input === 'number' && typeof output === 'number'
      ? {
          finalTokenUsage: {
            input,
            output,
            ...(snapshot.actualTextInputTokens !== undefined
              ? { textInputTokens: snapshot.actualTextInputTokens }
              : {}),
            ...(snapshot.actualImageInputTokens !== undefined
              ? { imageInputTokens: snapshot.actualImageInputTokens }
              : {}),
            ...(snapshot.actualAudioInputTokens !== undefined
              ? { audioInputTokens: snapshot.actualAudioInputTokens }
              : {}),
            ...(snapshot.actualVideoInputTokens !== undefined
              ? { videoInputTokens: snapshot.actualVideoInputTokens }
              : {}),
            ...(snapshot.actualCachedInputTokens !== undefined
              ? { cachedInputTokens: snapshot.actualCachedInputTokens }
              : {}),
            ...(snapshot.rawUsagePayload !== undefined
              ? { rawUsagePayload: snapshot.rawUsagePayload }
              : {}),
          },
        }
      : {}),
  };
};

/** 只允许空会话生成第一张完整面试题卡片。 */
export class InterviewerFirstQuestionService {
  private readonly inFlightSessionIds = new Set<string>();
  /** 中文：按会话记录当前请求，防止停止后迟到结果建卡。 */
  private readonly mockRequests = new Map<string, { cardId: string; cancelled: boolean }>();

  public constructor(
    /** AI、会话读取和卡片写入依赖。 */
    private readonly deps: InterviewerFirstQuestionServiceDeps
  ) {}

  /** 中文：向真实请求传递用户停止，并标记本次结果不可提交。 */
  public cancelMockGeneration(sessionId: string, cardId: string): void {
    const request = this.mockRequests.get(sessionId);
    if (!request || request.cardId !== cardId) return;
    request.cancelled = true;
    this.deps.cancelMockRequest?.(sessionId, cardId);
  }

  /** 根据已保存的本轮回答生成下一题，并用确定性卡片 ID 防止重复建题。 */
  public async generateNext(input: {
    /** 当前模拟面试会话。 */ sessionId: string;
    /** 已保存回答的题卡。 */ cardId: string;
    /** 先保存用户回答，且整个保存过程属于同一可取消任务。 */ saveAnswer?: () => Promise<void>;
  }): Promise<InterviewCard | null> {
    const { sessionId, cardId } = input;
    const session = this.deps.getSession(sessionId);
    if (
      !session ||
      session.endedAt ||
      getInterviewSessionKind(session.metadata) !== 'mock' ||
      this.inFlightSessionIds.has(sessionId)
    )
      return null;
    this.inFlightSessionIds.add(sessionId);
    const mockRequest = { cardId, cancelled: false };
    this.mockRequests.set(sessionId, mockRequest);
    this.deps.setStatus('generating', undefined, sessionId);
    let delivery:
      | AiTaskBusinessDelivery<InterviewerFirstQuestionResult>
      | undefined;
    let failed = false;
    try {
      if (input.saveAnswer) await input.saveAnswer();
      if (mockRequest.cancelled) return null;
      const cards = await this.deps.loadFullCards(sessionId);
      if (mockRequest.cancelled) return null;
      const previous = cards.find(card => card.cardId === cardId);
      const nextId = `mock-next-${cardId}`;
      if (!previous || cards.some(card => card.cardId === nextId)) return null;
      // 基于已保存的实际回答出题；空白回答不能进入模型。
      if (
        typeof previous.metadata?.candidateAnswerText !== 'string' ||
        !previous.metadata.candidateAnswerText.trim()
      ) {
        throw new Error('candidate_answer_required');
      }
      const strategyService = this.deps.nextQuestionStrategy;
      if (!strategyService) throw new Error('mock_strategy_unavailable');
      const savedDifficulty = session.metadata?.mockDifficulty;
      const difficulty =
        savedDifficulty === 'easy' || savedDifficulty === 'challenge'
          ? savedDifficulty
          : 'standard';
      let strategy:
        | Awaited<ReturnType<MockNextQuestionStrategyService['prepare']>>
        | undefined;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        strategy = await strategyService.prepare({
          sessionId,
          card: previous,
          difficulty,
          isCancelled: () => mockRequest.cancelled,
          askedQuestions: cards.map(card => card.questionText),
          ...(attempt ? { avoidRepeatedQuestion: true } : {}),
          ...readInterviewContextSummaries(session.metadata),
        });
        delivery =
          strategy.delivery as AiTaskBusinessDelivery<InterviewerFirstQuestionResult>;
        if (mockRequest.cancelled) { await delivery.discard(); return null; }
        if (delivery.outcome.status === 'failed') throw delivery.outcome.error;
        const question = normalizeMockQuestion(
          delivery.outcome.result.questionText
        );
        if (
          question &&
          !repeatsQuestionInstruction(delivery.outcome.result.questionText) &&
          !repeatsCandidateAnswer(
            delivery.outcome.result.questionText,
            String(previous.metadata?.candidateAnswerText ?? '')
          ) &&
          !cards.some(
            card => normalizeMockQuestion(card.questionText) === question
          )
        )
          break;
        await delivery.discard();
        delivery = undefined;
        if (attempt === 1) throw new Error('mock_question_repeated');
      }
      if (!delivery || delivery.outcome.status === 'failed')
        throw new Error('mock_question_repeated');
      const current = this.deps.getSession(sessionId);
      const latest = await this.deps.loadFullCards(sessionId);
      if (
        !current ||
        mockRequest.cancelled ||
        current.endedAt ||
        latest.some(card => card.cardId === nextId)
      ) {
        await delivery.discard();
        return null;
      }
      const latestPrevious = latest.find(card => card.cardId === cardId);
      if (
        !latestPrevious ||
        latestPrevious.questionText !== previous.questionText ||
        latestPrevious.metadata?.candidateAnswerText !==
          previous.metadata?.candidateAnswerText
      ) {
        await delivery.discard();
        return null;
      }
      const result = delivery.outcome.result;
      const createdAt = Math.max(
        this.deps.now(),
        (previous.createdAt ?? 0) + 1
      );
      const depth = readConsecutiveFollowUps(previous.metadata);
      const nextDepth =
        strategy?.direction === 'change_topic'
          ? 0
          : depth === undefined
            ? undefined
            : depth + 1;
      const cardInput: InterviewCardCreateInput = {
        cardId: nextId,
        interviewId: sessionId,
        questionText: result.questionText,
        summary: result.referenceAnswer.summary,
        keyPoints: result.referenceAnswer.keyPoints,
        explanation: result.referenceAnswer.explanation,
        createdAt,
        ...questionTelemetry(delivery),
        metadata: {
          source: 'mock-interview-question',
          taskType: 'mock-interview-question',
          difficulty: result.difficulty,
          evaluationFocus: result.evaluationFocus,
          rationale: result.rationale,
          generatedAt: createdAt,
          ...(delivery.contextUsage
            ? { contextUsage: delivery.contextUsage }
            : {}),
          ...(strategy
            ? {
                questionStrategy: {
                  version: 1,
                  sourceCardId: cardId,
                  direction: strategy.direction,
                  reason: strategy.reason,
                  ...(strategy.target ? { target: strategy.target } : {}),
                  ...(nextDepth !== undefined
                    ? { consecutiveFollowUps: nextDepth }
                    : {}),
                },
              }
            : {}),
        },
      };
      let created: InterviewCard | null = null;
      const terminal = await delivery.complete({
        persist: async () => {
          created = await this.deps.createCardFromInput(cardInput);
          return created !== null;
        },
      });
      if (terminal.status === 'persistence_failed')
        throw new Error('mock_question_save_failed');
      return created;
    } catch (error) {
      if (mockRequest.cancelled) {
        if (delivery) await delivery.discard();
        return null;
      }
      failed = true;
      if (delivery && delivery.outcome.status === 'failed')
        await delivery.complete();
      this.deps.setStatus(
        'error',
        mapReviewGenerationError(error, 'interviewer-first-question').message,
        sessionId
      );
      throw error;
    } finally {
      if (this.mockRequests.get(sessionId) === mockRequest) this.mockRequests.delete(sessionId);
      this.inFlightSessionIds.delete(sessionId);
      if (!failed) this.deps.setStatus('idle', undefined, sessionId);
    }
  }

  /** 生成首题并在结果仍属于当前空会话时原子建卡。 */
  public async generate(
    /** 当前空会话和用户可选方向。 */ input: {
      /** 当前面试会话 ID。 */
      sessionId: string;
      /** 用户自由输入的出题方向。 */
      userDirection?: string;
    }
  ): Promise<InterviewerFirstQuestionGenerateResult> {
    const { sessionId } = input;
    if (
      !this.deps.executor ||
      !this.deps.getSession(sessionId) ||
      this.deps.getKnownCardCount(sessionId) > 0 ||
      this.inFlightSessionIds.has(sessionId)
    ) {
      return null;
    }
    const userDirection = input.userDirection
      ?.trim()
      .slice(0, INTERVIEWER_FIRST_QUESTION_DIRECTION_LIMIT);
    this.inFlightSessionIds.add(sessionId);
    this.deps.setStatus('generating', undefined, sessionId);
    /** 中文：当前首题请求的统一业务交付对象；异常路径必须明确 discard。 */
    let delivery:
      | AiTaskBusinessDelivery<InterviewerFirstQuestionResult>
      | undefined;
    /** 中文：防止 catch 对已经发布的持久化失败终态再次收口。 */
    let terminalEvent: AiTaskUserFacingTerminalEvent | undefined;
    /** 中文：持久化失败时交给当前页面的完整首题卡片，不代表已经落库。 */
    let pendingCard: InterviewCard | undefined;
    try {
      const cardsBefore = await this.deps.loadFullCards(sessionId);
      if (cardsBefore.length > 0) {
        this.deps.setStatus('idle', undefined, sessionId);
        return null;
      }
      const session = this.deps.getSession(sessionId);
      const isMock = getInterviewSessionKind(session?.metadata) === 'mock';
      const savedDifficulty = session?.metadata?.mockDifficulty;
      const difficulty =
        savedDifficulty === 'easy' || savedDifficulty === 'challenge'
          ? savedDifficulty
          : 'standard';
      if (isMock) {
        if (!this.deps.executor.generateMockQuestion)
          throw new Error('mock_interview_executor_unavailable');
        delivery = await this.deps.executor.generateMockQuestion({
          sessionId,
          difficulty,
        });
      } else {
        delivery = await this.deps.executor.generateFirstQuestion({
          sessionId,
          userDirection,
        });
      }
      if (delivery.outcome.status === 'failed') {
        throw delivery.outcome.error;
      }
      const result = delivery.outcome.result;
      const latestSession = this.deps.getSession(sessionId);
      const latestCards = await this.deps.loadFullCards(sessionId);
      if (
        !latestSession ||
        this.deps.getKnownCardCount(sessionId) > 0 ||
        latestCards.length > 0
      ) {
        await delivery.discard();
        this.deps.setStatus('idle', undefined, sessionId);
        return null;
      }

      const createdAt = this.deps.now();
      const cardInput: InterviewCardCreateInput = {
        cardId: `first-${sessionId}`,
        interviewId: sessionId,
        questionText: result.questionText,
        summary: result.referenceAnswer.summary,
        keyPoints: result.referenceAnswer.keyPoints,
        explanation: result.referenceAnswer.explanation,
        createdAt,
        ...(isMock ? questionTelemetry(delivery) : {}),
        metadata: {
          source: isMock
            ? 'mock-interview-question'
            : 'interviewer-first-question',
          taskType: isMock
            ? 'mock-interview-question'
            : 'interviewer-first-question',
          ...(userDirection ? { userDirection } : {}),
          difficulty: result.difficulty,
          evaluationFocus: result.evaluationFocus,
          rationale: result.rationale,
          generatedAt: createdAt,
          ...(isMock && delivery.contextUsage
            ? { contextUsage: delivery.contextUsage }
            : {}),
        },
      };
      pendingCard = cardInput;
      let created: InterviewCard | null = null;
      terminalEvent = await delivery.complete({
        persist: async () => {
          created = await this.deps.createCardFromInput(cardInput);
          return created !== null;
        },
      });
      if (terminalEvent.status === 'discarded') return null;
      if (pendingCard && isUsableAiTaskPersistenceFailureEvent(terminalEvent)) {
        this.deps.setStatus(
          'error',
          INTERVIEWER_FIRST_QUESTION_NOT_SAVED_MESSAGE,
          sessionId
        );
        return { result: pendingCard, terminalEvent };
      }
      this.deps.setStatus('idle', undefined, sessionId);
      return created;
    } catch (error) {
      if (delivery && !terminalEvent) {
        terminalEvent = await delivery.complete();
      }
      if (isAiTaskDiscardedError(error)) {
        this.deps.setStatus('idle', undefined, sessionId);
        return null;
      }
      const safeError = mapReviewGenerationError(
        error,
        'interviewer-first-question'
      );
      this.deps.setStatus('error', safeError.message, sessionId);
      throw error;
    } finally {
      this.inFlightSessionIds.delete(sessionId);
    }
  }
}
