// 由 Practice 唯一事实源派生成长概览，避免生产页面复制卡片与 Attempt 状态。
import type {
  CardGrowthDisplayModel,
  PracticeCardDisplayModel,
} from './reviewPlanDisplayModels';
import {
  formatReviewPlanTime,
  reviewPlanModelText,
} from './reviewPlanModelText';

/** 构造成长详情展示模型的参数。 */
export interface BuildCardGrowthDisplayModelInput {
  /** 已完成卡片、Attempt 和复盘映射的 Practice 展示模型。 */
  practice: PracticeCardDisplayModel;
  /** 当前卡片的下一次算法排期说明；缺失时不制造日期。 */
  nextReviewLabel?: string;
  /** 卡片进入复习池时已有的 AI 分数；缺失时不制造基线。 */
  baselineScore?: number;
  /** FSRS 调度器计算的精确下次复习时间。 */
  nextReviewAtTimestamp?: number;
}

/** 把真实 FSRS 到期时间格式化为卡片成长详情使用的本地化文案。 */
export const formatCardNextReviewLabel = (
  /** 调度器给出的下一次正式复习时间。 */ dueAt: number
): string => {
  const dueDate = new Date(dueAt);
  return reviewPlanModelText(
    'legacy.cardGrowth.nextReview',
    '{{month}}月{{day}}日 {{time}}',
    {
      month: dueDate.getMonth() + 1,
      day: dueDate.getDate(),
      time: formatReviewPlanTime(dueDate),
    }
  );
};

/** 从真实 Attempt 复盘中读取可验证的 AI 总分。 */
const readAttemptScore = (
  /** 当前 Attempt 的展示项。 */
  attempt: PracticeCardDisplayModel['attemptHistory']['items'][number]
): number | undefined =>
  attempt.review?.status === 'ready'
    ? attempt.review.scoreProfile?.totalScore
    : undefined;

/** 将 Practice 模型扩展为同一卡片的成长详情模型。 */
export const buildCardGrowthDisplayModel = (
  input: BuildCardGrowthDisplayModelInput
): CardGrowthDisplayModel => {
  const chronologicalAttempts = [...input.practice.attemptHistory.items]
    .filter(attempt => !attempt.isCurrent || attempt.review?.status === 'ready')
    .reverse();
  const trend = chronologicalAttempts.flatMap((attempt, index) => {
    const score = readAttemptScore(attempt);
    if (score === undefined && attempt.selfRating === undefined) return [];
    return [
      {
        attemptId: attempt.id,
        label:
          index === 0
            ? reviewPlanModelText('legacy.cardGrowth.first', '首次')
            : index === chronologicalAttempts.length - 1
              ? reviewPlanModelText('legacy.cardGrowth.latest', '最近')
              : reviewPlanModelText(
                  'legacy.cardGrowth.attempt',
                  '第 {{index}} 次',
                  { index: index + 1 }
                ),
        score,
        selfRating: attempt.selfRating,
      },
    ];
  });
  const readyReviewCount = input.practice.attemptHistory.items.filter(
    attempt => attempt.review?.status === 'ready'
  ).length;
  // 当前回答已经获得 AI 复盘时，它和分子必须同时进入统计，禁止出现 2 / 1。
  const attemptCount = Math.max(input.practice.attemptCount, readyReviewCount);

  return {
    baselineScore: input.baselineScore,
    status: input.practice.status,
    practice: input.practice,
    summary: {
      attemptCount,
      aiCoverageLabel: reviewPlanModelText(
        'legacy.cardGrowth.coverage',
        '{{ready}} / {{total}} 次',
        { ready: readyReviewCount, total: attemptCount }
      ),
      latestScoreLabel:
        trend.findLast(point => point.score !== undefined)?.score === undefined
          ? undefined
          : String(trend.findLast(point => point.score !== undefined)?.score),
      nextReviewLabel: input.nextReviewLabel,
      nextReviewAtTimestamp: input.nextReviewAtTimestamp,
    },
    trend,
  };
};
