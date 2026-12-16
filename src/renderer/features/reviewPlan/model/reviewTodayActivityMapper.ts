// 将真实今日 Attempt 聚合成紧凑历史矩阵，避免把练习事件误当成可执行队列。
import type { PracticeAttempt } from 'shared/review-plan/types';
import type {
  ReviewTodayActivityDisplayModel,
  ReviewTodayActivityResultTone,
} from './reviewPlanDisplayModels';
import { reviewPlanModelText } from './reviewPlanModelText';

/** 今日历史矩阵映射参数。 */
export interface MapReviewTodayActivityInput {
  /** 本地今日有效的完成态练习记录。 */
  attempts: readonly PracticeAttempt[];
  /** 卡片标识到真实问题标题的映射。 */
  cardTitles?: Readonly<Record<string, string>>;
  /** 今日练习证据已经推进完成的阶段条件数。 */
  progressedCriteriaCount: number;
}

const RESULT_TONE_BY_RATING: Partial<
  Record<
    NonNullable<PracticeAttempt['selfRating']>,
    ReviewTodayActivityResultTone
  >
> = {
  good: 'mastery',
  easy: 'easy',
  hard: 'hard',
  again: 'again',
};

/** 按卡片聚合今日事件；同卡多次作答只占一行，并保留每次结果点。 */
export const mapReviewTodayActivity = (
  input: MapReviewTodayActivityInput
): ReviewTodayActivityDisplayModel => {
  const attempts = [...input.attempts].sort(
    (left, right) =>
      (left.completedAt ?? left.startedAt) -
      (right.completedAt ?? right.startedAt)
  );
  const recordsByCardId = new Map<
    string,
    ReviewTodayActivityDisplayModel['records'][number]
  >();

  for (const attempt of attempts) {
    const previous = recordsByCardId.get(attempt.cardId);
    const tone = attempt.selfRating
      ? RESULT_TONE_BY_RATING[attempt.selfRating]
      : undefined;
    if (previous) {
      recordsByCardId.set(attempt.cardId, {
        ...previous,
        practiceCount: previous.practiceCount + 1,
        resultTones: tone
          ? [...previous.resultTones, tone]
          : previous.resultTones,
      });
      continue;
    }
    recordsByCardId.set(attempt.cardId, {
      id: `today-${attempt.cardId}`,
      cardId: attempt.cardId,
      title:
        input.cardTitles?.[attempt.cardId] ??
        reviewPlanModelText('queue.missingCardTitle', '题目内容暂不可用'),
      resultTones: tone ? [tone] : [],
      practiceCount: 1,
    });
  }

  return {
    cardCount: recordsByCardId.size,
    practiceCount: attempts.length,
    progressedCriteriaCount: input.progressedCriteriaCount,
    records: [...recordsByCardId.values()],
  };
};
