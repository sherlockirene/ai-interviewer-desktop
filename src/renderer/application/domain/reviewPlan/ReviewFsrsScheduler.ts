import type {
  CardMemoryState,
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanIntensity,
} from 'shared/review-plan/types';
// ts-fsrs 与复习计划持久化记忆状态之间的稳定适配器。
import {
  type Card,
  type Grade,
  Rating,
  State,
  createEmptyCard,
  fsrs,
} from 'ts-fsrs';

const SCHEDULER_VERSION = 'fsrs-6/ts-fsrs-5.4.1/long-answer-v1';

/** 三档复习强度对应的 FSRS 目标保持率。 */
const RETENTION_BY_INTENSITY: Record<ReviewPlanIntensity, number> = {
  light: 0.85,
  standard: 0.9,
  intensive: 0.93,
};

const RATING_MAP: Record<NonNullable<PracticeAttempt['selfRating']>, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const STATE_MAP: Record<State, CardMemoryState['state']> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
};

const STATE_REVERSE_MAP: Record<CardMemoryState['state'], State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
};

/** 一次 FSRS 排期输入。 */
export interface ReviewFsrsInput {
  /** 当前原子卡片。 */
  cardId: string;
  /** 产生本次排期的完成态 Attempt。 */
  attemptId: string;
  /** 用户最终确认的四级自评。 */
  rating: NonNullable<PracticeAttempt['selfRating']>;
  /** 当前卡片在所有激活计划中要求最高的复习强度。 */
  intensity?: ReviewPlanIntensity;
  /** 本次有效复习发生时间。 */
  reviewedAt: number;
  /** 已有记忆状态；首次复习时为空。 */
  current?: CardMemoryState;
}

/** 一次排期产生的状态与不可变日志。 */
export interface ReviewFsrsResult {
  /** 排期前状态。 */
  stateBefore: CardMemoryState;
  /** 排期后状态。 */
  stateAfter: CardMemoryState;
  /** 可用于成长追踪的不可变日志。 */
  log: CardReviewLog;
}

const toMemoryState = (
  /** 真实卡片标识。 */ cardId: string,
  /** ts-fsrs 卡片状态。 */ card: Card,
  /** 并发控制版本。 */ version: number,
  /** 当前调度参数版本。 */ schedulerVersion: string
): CardMemoryState => ({
  cardId,
  state: STATE_MAP[card.state],
  dueAt: card.due.getTime(),
  stability: card.stability,
  difficulty: card.difficulty,
  elapsedDays: card.elapsed_days,
  scheduledDays: card.scheduled_days,
  learningSteps: card.learning_steps,
  repetitions: card.reps,
  lapses: card.lapses,
  lastReviewedAt: card.last_review?.getTime(),
  schedulerVersion,
  version,
});

const toFsrsCard = (
  /** 当前时间。 */ now: Date,
  /** 可选持久化状态。 */ current?: CardMemoryState
): Card => {
  if (!current) return createEmptyCard(now);
  return {
    due: new Date(current.dueAt),
    stability: current.stability,
    difficulty: current.difficulty,
    elapsed_days: current.elapsedDays,
    scheduled_days: current.scheduledDays,
    learning_steps: current.learningSteps,
    reps: current.repetitions,
    lapses: current.lapses,
    state: STATE_REVERSE_MAP[current.state],
    last_review: current.lastReviewedAt
      ? new Date(current.lastReviewedAt)
      : undefined,
  };
};

/** 使用 FSRS-6 计算下一次复习，不在 UI 中硬编码间隔。 */
export class ReviewFsrsScheduler {
  public review(input: ReviewFsrsInput): ReviewFsrsResult {
    const now = new Date(input.reviewedAt);
    const intensity = input.intensity ?? 'standard';
    const retention = RETENTION_BY_INTENSITY[intensity];
    const schedulerVersion = `${SCHEDULER_VERSION}/retention-${retention}`;
    const scheduler = fsrs({
      enable_short_term: false,
      request_retention: retention,
    });
    const source = toFsrsCard(now, input.current);
    const stateBefore = toMemoryState(
      input.cardId,
      source,
      input.current?.version ?? 0,
      schedulerVersion
    );
    const next = scheduler.next(source, now, RATING_MAP[input.rating]);
    const stateAfter = toMemoryState(
      input.cardId,
      next.card,
      stateBefore.version + 1,
      schedulerVersion
    );
    return {
      stateBefore,
      stateAfter,
      log: {
        id: `review-log:${input.attemptId}`,
        cardId: input.cardId,
        attemptId: input.attemptId,
        rating: input.rating,
        reviewedAt: input.reviewedAt,
        stateBefore,
        stateAfter,
        schedulerVersion,
      },
    };
  }
}
