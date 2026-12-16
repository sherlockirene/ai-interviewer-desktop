// 专注复习会话的开始、恢复和稳定队列推进应用服务。
import type {
  PracticeAttempt,
  ReviewPracticeQueueItem,
  ReviewPracticeSession,
} from 'shared/review-plan/types';
import { orderReviewPlanExamCards } from './ReviewPlanTrainingPath';

/** 专注复习会话服务所需的持久化与时间依赖。 */
export interface ReviewPracticeSessionServiceDeps {
  /** 创建或单向推进专注复习会话。 */
  savePracticeSession: (
    value: ReviewPracticeSession
  ) => Promise<ReviewPracticeSession>;
  /** 按计划恢复尚未完成的专注复习会话。 */
  getActivePracticeSession: (
    planId: string
  ) => Promise<ReviewPracticeSession | null>;
  /** 按会话标识恢复任意专注复习会话。 */
  getPracticeSession: (
    sessionId: string
  ) => Promise<ReviewPracticeSession | null>;
  /** 冻结队列后准备语音，失败不阻断开始作答。 */
  prepareQuestionSpeech?: (cardIds: readonly string[]) => Promise<void>;
  /** 当前时间。 */
  now: () => number;
  /** 创建稳定的专注复习会话标识。 */
  createId: () => string;
}

/** 开始一轮专注复习所需的不可变输入。 */
export interface StartReviewPracticeSessionInput {
  /** 来源长期复习计划。 */
  planId: string;
  /** 开始时锁定的不可变计划版本。 */
  planVersionId: string;
  /** 正式排期或自主强化。 */
  practiceMode: ReviewPracticeSession['practiceMode'];
  /** 开始时确定的卡片顺序；重复卡片会稳定去重。 */
  orderedCardIds: string[];
  /** 队列快照给出的逐项练习模式；旧调用方继续使用统一 practiceMode。 */
  orderedQueueItems?: ReviewPracticeQueueItem[];
  /** 是否放弃旧活动会话并明确重新开始。 */
  replaceActive?: boolean;
}

/** 完成一张卡后推进稳定队列所需的事实。 */
export interface AdvanceReviewPracticeSessionInput {
  /** 兼容旧调用方保留的字段；冻结会话推进不会消费它。 */
  newlyDueCardIds: string[];
  /** 刚刚完成并已持久化的 Attempt。 */
  completedAttempt: PracticeAttempt;
}

/** 把本轮第一次“重来”的卡片补入当前会话，且优先于可提前卡。 */
export const insertReviewPracticeReinforcement = ({
  queueItems,
  currentIndex,
  practiceMode,
  completedAttempt,
}: {
  /** 当前会话冻结的队列。 */
  queueItems: readonly ReviewPracticeQueueItem[];
  /** 当前完成卡片在冻结队列中的位置。 */
  currentIndex: number;
  /** 当前会话模式。 */
  practiceMode: ReviewPracticeSession['practiceMode'];
  /** 刚完成的最小 Attempt 事实。 */
  completedAttempt: Pick<PracticeAttempt, 'id' | 'cardId' | 'selfRating'>;
}): ReviewPracticeQueueItem[] => {
  const stableQueueItems = [...queueItems];
  if (
    practiceMode === 'exam' ||
    practiceMode === 'consolidation' ||
    completedAttempt.selfRating !== 'again'
  ) {
    return stableQueueItems;
  }

  const hasTailReinforcement = stableQueueItems.some(
    (item, index) =>
      index > currentIndex &&
      item.practiceMode === 'reinforcement' &&
      item.cardId === completedAttempt.cardId
  );
  const isExistingReinforcement =
    practiceMode === 'reinforcement' &&
    stableQueueItems.some(
      (item, index) =>
        index !== currentIndex && item.cardId === completedAttempt.cardId
    );
  const currentItemIsTailReinforcement =
    stableQueueItems[currentIndex]?.practiceMode === 'reinforcement' &&
    Boolean(stableQueueItems[currentIndex]?.sourceAttemptId);
  if (
    hasTailReinforcement ||
    isExistingReinforcement ||
    currentItemIsTailReinforcement
  )
    return stableQueueItems;

  const reinforcementItem: ReviewPracticeQueueItem = {
    id: `reinforcement:${completedAttempt.id}`,
    cardId: completedAttempt.cardId,
    practiceMode: 'reinforcement',
    sourceAttemptId: completedAttempt.id,
  };
  const firstAheadIndex = stableQueueItems.findIndex(
    (item, index) =>
      index > currentIndex && item.recommendation?.kind === 'ahead'
  );
  if (firstAheadIndex >= 0) {
    stableQueueItems.splice(firstAheadIndex, 0, reinforcementItem);
  } else {
    stableQueueItems.push(reinforcementItem);
  }
  return stableQueueItems;
};

const createQueueItems = (
  /** 已稳定去重的原子卡片标识。 */ cardIds: string[],
  /** 本轮入口决定的初始练习模式。 */
  practiceMode: ReviewPracticeSession['practiceMode'],
  /** 队列快照中每张卡的实际模式。 */
  orderedQueueItems: ReviewPracticeQueueItem[] | undefined,
  /** 模拟考试使用的持久化会话标识。 */
  sessionId: string
): ReviewPracticeQueueItem[] => {
  const ordered =
    practiceMode === 'exam'
      ? orderReviewPlanExamCards(cardIds, sessionId)
      : cardIds;
  const modeByCardId = new Map(
    (orderedQueueItems ?? []).map(item => [item.cardId, item.practiceMode])
  );
  const recommendationByCardId = new Map(
    (orderedQueueItems ?? []).map(item => [item.cardId, item.recommendation])
  );
  return ordered.map(cardId => {
    const itemMode = modeByCardId.get(cardId) ?? practiceMode;
    const recommendation = recommendationByCardId.get(cardId);
    return {
      id: `${itemMode}:${cardId}`,
      cardId,
      practiceMode: itemMode,
      ...(recommendation ? { recommendation } : {}),
    };
  });
};

/** 把页面意图收敛为可持久化的专注复习会话生命周期。 */
export class ReviewPracticeSessionService {
  constructor(private readonly deps: ReviewPracticeSessionServiceDeps) {}

  /** 创建新会话；存在旧会话时必须明确选择继续或替换。 */
  public async start(
    /** 不可变计划、模式和稳定队列。 */ input: StartReviewPracticeSessionInput
  ): Promise<ReviewPracticeSession> {
    const orderedCardIds = [...new Set(input.orderedCardIds)].filter(Boolean);
    if (orderedCardIds.length === 0)
      throw new Error('review_practice_queue_empty');
    const active = await this.deps.getActivePracticeSession(input.planId);
    if (active && !input.replaceActive) return active;
    const now = this.deps.now();
    if (active) {
      await this.deps.savePracticeSession({
        ...active,
        status: 'abandoned',
        currentAttemptId: undefined,
        updatedAt: now,
      });
    }
    const sessionId = this.deps.createId();
    const session = await this.deps.savePracticeSession({
      sessionId,
      planId: input.planId,
      planVersionId: input.planVersionId,
      practiceMode: input.practiceMode,
      queueItems: createQueueItems(
        orderedCardIds,
        input.practiceMode,
        input.orderedQueueItems,
        sessionId
      ),
      currentIndex: 0,
      status: 'active',
      startedAt: now,
      updatedAt: now,
    });
    // 语音窗口是后台准备，不成为进入复习/考试的完成条件。
    void Promise.resolve()
      .then(() =>
        this.deps.prepareQuestionSpeech?.(
          (session.queueItems ?? []).slice(0, 3).map(item => item.cardId)
        )
      )
      .catch(() => undefined);
    return session;
  }

  /** 读取一份计划尚未完成的专注复习会话。 */
  public resume(
    /** 长期复习计划标识。 */ planId: string
  ): Promise<ReviewPracticeSession | null> {
    return this.deps.getActivePracticeSession(planId);
  }

  /** 按路由标识恢复专注会话。 */
  public load(
    /** 专注复习会话标识。 */ sessionId: string
  ): Promise<ReviewPracticeSession | null> {
    return this.deps.getPracticeSession(sessionId);
  }

  /** 保存当前草稿绑定，不推进卡片或 FSRS。 */
  public saveCurrentAttempt(
    /** 当前活动会话。 */ session: ReviewPracticeSession,
    /** 当前草稿 Attempt；尚未创建时为空。 */ currentAttemptId?: string
  ): Promise<ReviewPracticeSession> {
    return this.deps.savePracticeSession({
      ...session,
      currentAttemptId,
      updatedAt: this.deps.now(),
    });
  }

  /** 完成当前卡后推进冻结队列；重来卡优先插入提前卡之前且只补救一次。 */
  public advance(
    /** 当前活动会话。 */ session: ReviewPracticeSession,
    /** 已提交 Attempt 和队列刷新结果。 */
    input: AdvanceReviewPracticeSessionInput
  ): Promise<ReviewPracticeSession> {
    const completed = input.completedAttempt;
    const queueItems = insertReviewPracticeReinforcement({
      queueItems: session.queueItems,
      currentIndex: session.currentIndex,
      practiceMode:
        completed.practiceMode === 'exam' ? 'exam' : session.practiceMode,
      completedAttempt: completed,
    });
    const currentIndex = session.currentIndex + 1;
    const sessionCompleted = currentIndex >= queueItems.length;
    const now = this.deps.now();
    return this.deps.savePracticeSession({
      ...session,
      queueItems,
      currentIndex,
      currentAttemptId: undefined,
      status: sessionCompleted ? 'completed' : 'active',
      updatedAt: now,
      completedAt: sessionCompleted ? now : undefined,
    });
  }
}
