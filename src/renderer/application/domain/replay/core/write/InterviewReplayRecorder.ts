// InterviewReplayRecorder persists completed cards for replay.

import type { Logger } from 'lib/logger/Logger';
import type { AnswerViewModel } from 'renderer/application/types/InterviewApplicationTypes';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { InterviewSession } from 'shared/interview-replay/types';
import { getCurrentSessionId } from '../../../billing/sttBillingStorage';

type ReplayRecorderConfig = {
  facade: InterviewReplayFacade;
  logger?: Logger;
  now?: () => number;
};

/** 中文：一次 AI 回答写入 replay 所需的完整参数和版本身份。 */
export type InterviewReplayCardRecordInput = {
  /** 中文：请求启动时捕获的会话 ID；缺省时沿用实时面试的会话创建逻辑。 */
  sessionId?: string;
  /** 中文：稳定的业务卡片 ID。 */
  cardId: string;
  /** 中文：用户原始问题文本。 */
  questionText: string;
  /** 中文：已经转换为展示/持久化形状的回答。 */
  answer: AnswerViewModel;
  /** 中文：完整结果或取消/超时后的部分结果。 */
  answerStatus?: 'done' | 'partial';
  /** 中文：卡片首次创建时间。 */
  createdAt: number;
  /** 中文：本次问题关联的输入图片引用。 */
  inputImages?: string[];
  /** 中文：公共 AI 生命周期提供的版本保护身份。 */
  commitContext?: AiTaskCommitContext;
};

/**
 * Records completed interview cards into the replay store.
 */
export class InterviewReplayRecorder {
  private readonly facade: InterviewReplayFacade;
  private readonly logger: Logger;
  private readonly now: () => number;
  private sessionId: string | null = null;
  private sessionStartedAt: number | null = null;

  constructor(config: ReplayRecorderConfig) {
    this.facade = config.facade;
    this.logger = config.logger ?? createFallbackLogger();
    this.now = config.now ?? (() => Date.now());
  }

  /**
   * Persists a completed card into the replay storage.
   */
  public async recordCard(
    /** 中文：一次 AI 回答写入 replay 所需的完整参数。 */
    input: InterviewReplayCardRecordInput
  ): Promise<void> {
    const session = await this.ensureSession();
    const endedAt = this.now();
    try {
      if (input.commitContext) {
        await this.facade.updateSession(
          session.id,
          { endedAt },
          input.commitContext
        );
      } else {
        await this.facade.updateSession(session.id, { endedAt });
      }
    } catch (_error) {
      this.logger.debug('replay.session.update.degraded', {
        module: 'replay',
        operation: 'update',
        degraded: true,
      });
    }
    const cardInput = {
      cardId: input.cardId,
      interviewId: session.id,
      questionText: input.questionText,
      createdAt: input.createdAt,
      summary: input.answer.summary.trim(),
      keyPoints: input.answer.keyPoints,
      explanation: input.answer.explanation,
      reasoning: input.answer.reasoning,
      ...(input.answerStatus ||
      input.answer.memorySearchStatus ||
      input.answer.contextUsage
        ? {
            metadata: {
              ...(input.answerStatus
                ? { answerStatus: input.answerStatus }
                : {}),
              ...(input.answer.contextUsage
                ? { contextUsage: input.answer.contextUsage }
                : {}),
              ...(input.answer.memorySearchStatus
                ? { memorySearchStatus: input.answer.memorySearchStatus }
                : {}),
            },
          }
        : {}),
      finalTokenUsage: input.answer.usage,
      provider: input.answer.provider,
      model: input.answer.model,
      performance: input.answer.performance,
      ...(input.inputImages?.length ? { inputImages: input.inputImages } : {}),
    };
    if (input.commitContext) {
      await this.facade.upsertCard(cardInput, input.commitContext);
    } else {
      await this.facade.upsertCard(cardInput);
    }
  }

  private async ensureSession(): Promise<InterviewSession> {
    if (this.sessionId && this.sessionStartedAt) {
      return {
        id: this.sessionId,
        title: createDefaultTitle(this.sessionStartedAt),
        description: '',
        interviewer: '',
        startedAt: this.sessionStartedAt,
        endedAt: null,
        tags: [],
        metadata: {},
      };
    }

    // Check if billing module already generated a session ID (live interview mode)
    const billingSessionId = getCurrentSessionId();
    if (billingSessionId) {
      // Parse timestamp from ID format: interview_{startedAt}_{suffix}
      const parts = billingSessionId.split('_');
      const startedAt =
        parts.length >= 3 ? Number.parseInt(parts[1], 10) : this.now();
      this.sessionId = billingSessionId;
      this.sessionStartedAt = startedAt;

      const session: InterviewSession = {
        id: billingSessionId,
        title: createDefaultTitle(startedAt),
        description: '',
        interviewer: '',
        startedAt,
        endedAt: null,
        tags: [],
        metadata: {},
      };

      try {
        await this.facade.upsertSession(session);
      } catch (_error) {
        this.logger.debug('replay.session.create.degraded', {
          module: 'replay',
          operation: 'create',
          degraded: true,
        });
      }

      return session;
    }

    const startedAt = this.now();
    const sessionId = createSessionId(startedAt);
    const session: InterviewSession = {
      id: sessionId,
      title: createDefaultTitle(startedAt),
      description: '',
      interviewer: '',
      startedAt,
      endedAt: null,
      tags: [],
      metadata: {},
    };
    this.sessionId = sessionId;
    this.sessionStartedAt = startedAt;

    try {
      await this.facade.upsertSession(session);
    } catch (_error) {
      this.logger.debug('replay.session.create.degraded', {
        module: 'replay',
        operation: 'create',
        degraded: true,
      });
    }

    return session;
  }
}

const createDefaultTitle = (startedAt: number): string => {
  const date = new Date(startedAt);
  const stamp = date.toISOString().slice(0, 16).replace('T', ' ');
  return `Interview ${stamp}`;
};

const createSessionId = (startedAt: number): string => {
  const suffix = Math.random().toString(36).slice(2, 8);
  return `interview_${startedAt}_${suffix}`;
};

const createFallbackLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});
