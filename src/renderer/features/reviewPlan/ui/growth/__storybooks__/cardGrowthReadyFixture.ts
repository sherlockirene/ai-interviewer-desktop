// 卡片成长详情正常态的生产级 Story 展示数据。
import {
  buildReviewScoreProfile,
  calculateCandidateInsightCompleteness,
  calculateReviewScoringCompleteness,
} from 'renderer/application/domain/replay/scoring';
import { candidateCardReviewFixtures } from 'renderer/videoStories/interview/journey-v1/candidateCardReviewFixtures';
import type {
  CardGrowthDisplayModel,
  PracticeAttemptDisplayModel,
  PracticeAttemptReviewDisplayModel,
} from '../../../model/reviewPlanDisplayModels';
import { practiceCardReviewReadyFixture } from '../../practice/__storybooks__/practiceCardReadyFixtures';

const DIMENSION_IDS = [
  'relevance',
  'reliability',
  'coverage',
  'substantiation',
  'clarity',
] as const;

/** 把某档候选人复盘输出补齐为可直接展示的 Attempt 复盘。 */
const buildAttemptReview = (
  /** 复用单卡复盘生产结构的模型输出。 */
  output: (typeof candidateCardReviewFixtures)['medium']['output'],
  /** 当前练习的稳定标识，用于保留输入版本。 */
  attemptId: string
): PracticeAttemptReviewDisplayModel => {
  const dimensions = Object.fromEntries(
    DIMENSION_IDS.map(id => [
      id,
      {
        evidence: output.dimensions[id].evidence,
        score: output.dimensions[id].score,
      },
    ])
  ) as Parameters<typeof buildReviewScoreProfile>[0];

  return {
    ...output,
    generatedAt: 1_784_710_600_000,
    inputCompleteness: 'with_candidate_answer',
    inputHash: `growth-${attemptId}`,
    insightCompleteness: calculateCandidateInsightCompleteness(output),
    scoreProfile: buildReviewScoreProfile(dimensions),
    scoringCompleteness: calculateReviewScoringCompleteness(dimensions),
    status: 'ready',
    version: 2,
  };
};

const baseAttempt = practiceCardReviewReadyFixture.attemptHistory.items[0];

if (!baseAttempt) {
  throw new Error('卡片成长 Story 缺少可复用的生产 Attempt 数据');
}

/** 构造一条可通过 Practice Docker 切换的历史练习。 */
const buildAttempt = (
  /** 本次练习稳定标识。 */ attemptId: string,
  /** 瀑布流中的练习时间标签。 */ label: string,
  /** 实际练习开始时间，供日历热力图使用。 */ startedAt: number,
  /** 用户当次真实回答。 */ answerText: string,
  /** 当次回答对应的 AI 分数。 */ score: number,
  /** 当次使用的参考答案版本。 */ contentVersion: number,
  /** 当次回答耗时说明。 */ durationLabel: string,
  /** 当次单卡复盘的质量档位。 */ quality: 'low' | 'medium' | 'high',
  /** 当次用户完成练习后的四级自评。 */
  selfRating: NonNullable<PracticeAttemptDisplayModel['selfRating']>
): PracticeAttemptDisplayModel => ({
  ...baseAttempt,
  answerText,
  audioBindings: {
    candidateAnswerSource: baseAttempt.audioBindings.candidateAnswerSource.map(
      segment => ({
        ...segment,
        segmentId: `${attemptId}-audio`,
        storageRef: `practice-audio://${attemptId}-audio`,
      })
    ),
    questionSource: [],
  },
  contentVersionLabel: `参考答案版本 ${contentVersion}`,
  detailRows: [
    `AI 总分：${score}`,
    `练习用时：${durationLabel}`,
    score >= 80 ? '自评：掌握' : score >= 60 ? '自评：困难' : '自评：重来',
  ],
  id: attemptId,
  isCurrent: false,
  label,
  startedAt,
  review: buildAttemptReview(
    candidateCardReviewFixtures[quality].output,
    attemptId
  ),
  selfRating,
  status: 'done',
});

const attempts = [
  buildAttempt(
    'growth-attempt-5',
    '第 5 次 · 7 月 22 日',
    Date.parse('2026-07-22T19:42:00+08:00'),
    '我会先确认业务允许的不一致窗口，再采用 Cache Aside。写入数据库成功后删除缓存，失败删除进入本地任务表与消息队列，以业务主键幂等重试；同时订阅 binlog 对账兜底，并监控补偿积压、失败率和脏读时长。',
    88,
    3,
    '1 分 38 秒',
    'high',
    'easy'
  ),
  buildAttempt(
    'growth-attempt-4',
    '第 4 次 · 7 月 20 日',
    Date.parse('2026-07-20T19:42:00+08:00'),
    '采用旁路缓存，先更新数据库再删除缓存。删除失败后发送可靠消息重试，并通过 binlog 做最终一致性校验。',
    79,
    3,
    '1 分 55 秒',
    'high',
    'good'
  ),
  buildAttempt(
    'growth-attempt-3',
    '第 3 次 · 7 月 17 日',
    Date.parse('2026-07-17T19:42:00+08:00'),
    '更新数据库后删除缓存，如果删除失败就重试；另外可以定时检查缓存和数据库的数据是否一致。',
    67,
    2,
    '2 分 21 秒',
    'medium',
    'good'
  ),
  buildAttempt(
    'growth-attempt-2',
    '第 2 次 · 7 月 14 日',
    Date.parse('2026-07-14T19:42:00+08:00'),
    '我会用 Cache Aside，写数据库后清理缓存，并通过消息队列处理失败。',
    58,
    2,
    '2 分 48 秒',
    'medium',
    'hard'
  ),
  buildAttempt(
    'growth-attempt-1',
    '第 1 次 · 7 月 10 日',
    Date.parse('2026-07-10T19:42:00+08:00'),
    '数据库和缓存一起更新，如果失败就再次更新，最终应该可以保持一致。',
    42,
    1,
    '3 分 12 秒',
    'low',
    'again'
  ),
];

/** 同一卡片五次练习的完整成长正常态。 */
export const cardGrowthReadyFixture: CardGrowthDisplayModel = {
  baselineScore: 36,
  practice: {
    ...practiceCardReviewReadyFixture,
    attemptCount: 5,
    attemptHistory: {
      items: attempts,
      selectedAttemptId: attempts[0]?.id ?? '',
    },
  },
  status: 'ready',
  summary: {
    aiCoverageLabel: '5 / 5 次',
    attemptCount: 5,
    latestScoreLabel: '88',
    nextReviewLabel: '明天 09:30',
    nextReviewAtTimestamp: Date.parse('2026-07-23T09:30:00+08:00'),
  },
  trend: [
    {
      attemptId: 'growth-attempt-1',
      label: '首次',
      score: 42,
      selfRating: 'again',
    },
    {
      attemptId: 'growth-attempt-2',
      label: '第 2 次',
      score: 58,
      selfRating: 'hard',
    },
    {
      attemptId: 'growth-attempt-3',
      label: '第 3 次',
      score: 67,
      selfRating: 'good',
    },
    {
      attemptId: 'growth-attempt-4',
      label: '第 4 次',
      score: 79,
      selfRating: 'good',
    },
    {
      attemptId: 'growth-attempt-5',
      label: '最近',
      score: 88,
      selfRating: 'easy',
    },
  ],
};
