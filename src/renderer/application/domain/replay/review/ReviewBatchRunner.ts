// Sequential business runner for replay review generation.

import type { SessionReviewProgressPhase } from 'renderer/application/types/InterviewReplayTypes';
import type { InterviewCard } from 'shared/interview-replay/types';

/** 批量复盘中的最小卡片引用。 */
export type ReviewBatchCardRef = {
  /** 需要复盘的卡片 ID。 */
  cardId: string;
  /** 音频补齐可使用的全量卡片快照，避免受 UI 分页影响。 */
  card?: InterviewCard;
  /** 本次批处理所属的目标会话 ID；由 runner 统一注入，避免读取当前页面会话。 */
  sessionId?: string;
  /** 中文：本轮流程仍为当前代时返回 true；旧流程不得继续调用业务回调。 */
  isCurrent?: () => boolean;
};

/** 阻塞式整轮复盘弹框使用的卡片级进度。 */
export type ReviewBatchProgress = {
  /** 本次批处理所属的目标会话 ID；页面切换后据此丢弃过期进度。 */
  sessionId?: string;
  /** 当前阶段已经处理完成的卡片数量。 */
  completed: number;
  /** 任务开始时冻结的完整卡片总数。 */
  total: number;
  /** 当前正在处理的卡片序号，从 1 开始。 */
  currentCardIndex?: number;
};

/** 批量复盘 runner 的外部依赖。 */
export type ReviewBatchRunnerDeps = {
  /** 在任何单卡 AI 请求前补齐一张卡片的缺失音频文本。 */
  completeMissingText?: (
    /** 当前需要检查问题/回答缺失文本的卡片。 */
    input: ReviewBatchCardRef
  ) => Promise<void>;
  /** 生成一张卡片的复盘。 */
  generateCardReview: (input: ReviewBatchCardRef) => Promise<void>;
  /** 聚合生成整场复盘。 */
  generateSessionReview: (input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 任务开始时冻结的完整卡片 ID 集合。 */
    expectedCardIds?: string[];
    /** 中文：本轮流程仍为当前代时返回 true；用于阻止旧流程提交整轮结果。 */
    isCurrent?: () => boolean;
  }) => Promise<void>;
  /** 返回 true 时停止目标会话中尚未开始的卡片。 */
  shouldStop: (
    /** 需要判断是否停止的目标会话。 */
    sessionId?: string
  ) => boolean;
  /** 同步音频补齐的卡片级进度。 */
  onAudioProgress?: (
    /** 已完成卡片数和总卡片数。 */
    progress: ReviewBatchProgress
  ) => void;
  /** 第一张单卡开始前通知界面进入逐卡处理阶段。 */
  onCardPhaseStart?: (
    /** 基于完整冻结集合计算的逐卡阶段初始进度。 */
    progress: ReviewBatchProgress
  ) => void;
};

export class ReviewBatchRunner {
  constructor(private readonly deps: ReviewBatchRunnerDeps) {}

  public async runSessionReview(input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 需要先检查缺失文本的全量卡片。 */
    audioCards?: ReviewBatchCardRef[];
    /** 需要补齐单卡复盘的卡片。 */
    cards: ReviewBatchCardRef[];
    /** 文本补齐后重新读取并筛选待复盘卡片。 */
    loadCardsForReview?: () => Promise<ReviewBatchCardRef[]>;
    /** 任务开始时冻结的完整卡片 ID 集合。 */
    expectedCardIds?: string[];
    /** 三个阶段统一使用的完整卡片总数。 */
    totalCardCount?: number;
    /** 本次执行从哪个阶段开始；用于失败后的阶段级续跑。 */
    startPhase?: SessionReviewProgressPhase;
    /** 中文：本轮流程身份校验；不同会话不共享，旧流程只应自然结束。 */
    isCurrent?: () => boolean;
  }): Promise<void> {
    const startPhase = input.startPhase ?? 'transcribing_audio';
    const audioCards = input.audioCards ?? input.cards;
    const isRunCurrent = (): boolean => input.isCurrent?.() ?? true;
    if (startPhase === 'transcribing_audio') {
      let audioCompleted = 0;
      for (const card of audioCards) {
        if (!isRunCurrent() || this.deps.shouldStop(input.sessionId)) return;
        this.deps.onAudioProgress?.({
          sessionId: input.sessionId,
          completed: audioCompleted,
          total: audioCards.length,
          currentCardIndex: audioCompleted + 1,
        });
        await this.deps.completeMissingText?.({
          ...card,
          sessionId: input.sessionId,
          ...(input.isCurrent ? { isCurrent: input.isCurrent } : {}),
        });
        audioCompleted += 1;
      }
    }
    const cards =
      startPhase === 'transcribing_audio' && input.loadCardsForReview
        ? await input.loadCardsForReview()
        : input.cards;
    if (!isRunCurrent()) return;
    if (startPhase !== 'generating_session') {
      if (cards.length > 0) {
        const total = input.totalCardCount ?? cards.length;
        const completed = Math.max(0, total - cards.length);
        this.deps.onCardPhaseStart?.({
          sessionId: input.sessionId,
          completed,
          total,
          currentCardIndex: completed + 1,
        });
      }
      for (const card of cards) {
        if (!isRunCurrent() || this.deps.shouldStop(input.sessionId)) {
          return;
        }
        await this.deps.generateCardReview({
          ...card,
          sessionId: input.sessionId,
          ...(input.isCurrent ? { isCurrent: input.isCurrent } : {}),
        });
      }
    }
    if (!isRunCurrent() || this.deps.shouldStop(input.sessionId)) {
      return;
    }
    await this.deps.generateSessionReview({
      sessionId: input.sessionId,
      expectedCardIds: input.expectedCardIds,
      ...(input.isCurrent ? { isCurrent: input.isCurrent } : {}),
    });
  }
}
