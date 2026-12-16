// 卡片成长新增概览区域的非正常态 Story 数据。
import type {
  CardGrowthDisplayModel,
  PracticeAttemptDisplayModel,
} from '../../../model/reviewPlanDisplayModels';
import { practiceCardContinuousReadyFixture } from '../../practice/__storybooks__/practiceCardReadyFixtures';
import { cardGrowthReadyFixture } from './cardGrowthReadyFixture';

/** 移除某次 Attempt 的 AI 复盘与分数摘要，保留 Practice 的其他真实内容。 */
const withoutAiReview = (
  /** 需要映射为仅自评记录的 Attempt。 */ attempt: PracticeAttemptDisplayModel
): PracticeAttemptDisplayModel => ({
  ...attempt,
  detailRows: attempt.detailRows.filter(row => !row.startsWith('AI 总分：')),
  review: undefined,
});

const attempts = cardGrowthReadyFixture.practice.attemptHistory.items;

/** 尚未揭晓参考答案时只展示 Practice 卡片，不提前展示成长概览。 */
export const cardGrowthBeforeRevealFixture: CardGrowthDisplayModel = {
  ...cardGrowthReadyFixture,
  practice: practiceCardContinuousReadyFixture,
};

/** 五次练习中只有三次具有有效 AI 分数。 */
export const cardGrowthPartialScoreFixture: CardGrowthDisplayModel = {
  ...cardGrowthReadyFixture,
  practice: {
    ...cardGrowthReadyFixture.practice,
    attemptHistory: {
      ...cardGrowthReadyFixture.practice.attemptHistory,
      items: attempts.map((attempt, index) =>
        index === 1 || index === 3 ? withoutAiReview(attempt) : attempt
      ),
    },
  },
  summary: {
    ...cardGrowthReadyFixture.summary,
    aiCoverageLabel: '3 / 5 次',
  },
  trend: [
    { attemptId: 'growth-attempt-1', label: '首次', score: 42 },
    { attemptId: 'growth-attempt-3', label: '第 3 次', score: 67 },
    { attemptId: 'growth-attempt-5', label: '最近', score: 88 },
  ],
};

/** 只有一次有效评分，图表保留真实单点但不宣称形成趋势。 */
export const cardGrowthSingleScoreFixture: CardGrowthDisplayModel = {
  ...cardGrowthReadyFixture,
  practice: {
    ...cardGrowthReadyFixture.practice,
    attemptHistory: {
      ...cardGrowthReadyFixture.practice.attemptHistory,
      items: attempts.map((attempt, index) =>
        index === 0 ? attempt : withoutAiReview(attempt)
      ),
    },
  },
  summary: {
    ...cardGrowthReadyFixture.summary,
    aiCoverageLabel: '1 / 5 次',
  },
  trend: [{ attemptId: 'growth-attempt-5', label: '最近', score: 88 }],
};

/** 历史练习缺少日期时保留空日历，不推测或补造练习日期。 */
export const cardGrowthMissingPracticeDatesFixture: CardGrowthDisplayModel = {
  ...cardGrowthSingleScoreFixture,
  practice: {
    ...cardGrowthSingleScoreFixture.practice,
    attemptHistory: {
      ...cardGrowthSingleScoreFixture.practice.attemptHistory,
      items: attempts.map(attempt => ({ ...attempt, startedAt: undefined })),
    },
  },
  summary: {
    ...cardGrowthSingleScoreFixture.summary,
    nextReviewAtTimestamp: undefined,
    nextReviewLabel: undefined,
  },
};

/** 历次练习均只有自评，成长图保持原位并引导补生成 AI 复盘。 */
export const cardGrowthNoScoreFixture: CardGrowthDisplayModel = {
  ...cardGrowthReadyFixture,
  practice: {
    ...cardGrowthReadyFixture.practice,
    attemptHistory: {
      ...cardGrowthReadyFixture.practice.attemptHistory,
      items: attempts.map(withoutAiReview),
    },
  },
  summary: {
    ...cardGrowthReadyFixture.summary,
    aiCoverageLabel: '0 / 5 次',
    latestScoreLabel: undefined,
  },
  trend: [],
};

/** 计划暂停后没有下一次排期，其余成长数据保持 Ready。 */
export const cardGrowthUnscheduledFixture: CardGrowthDisplayModel = {
  ...cardGrowthReadyFixture,
  statusMessage: '当前计划已暂停，恢复计划后将重新计算下次复习时间。',
  summary: {
    ...cardGrowthReadyFixture.summary,
    nextReviewLabel: undefined,
  },
};
