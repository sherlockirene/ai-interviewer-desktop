// E03 专属整轮复盘数据：面试前一周（说服力 70，且为杠杆首位 → 圆环显示 70）
// 与训练后（说服力 88，维度按钮显示 88）。数值与叙事一一对应，由测试锁定。
import type { CandidateSessionNarrative } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type {
  CandidateSessionCardSnapshot,
  CandidateSessionStudyPlan,
} from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { SessionReviewMetadata } from 'renderer/application/domain/replay/review/types';
import { buildCandidateSessionReviewReadyFixture } from '../../journey-v1/candidateSessionReviewReadyFixtures';

const CARD_IDS = ['prep-card-cache', 'prep-card-lock', 'prep-card-mq'] as const;
const QUESTION_TITLES = [
  '先更新数据库还是先删缓存？说说你的双删方案。',
  'Redis 分布式锁：SETNX 的边界和替代方案？',
  '消息消费失败，怎么保证不丢不重？',
] as const;

/** 面试前一周的三张卡：说服力稳定在 70（全维最低、杠杆首位）。 */
const NIGHT_DIMENSIONS = [
  { relevance: 88, reliability: 84, coverage: 80, substantiation: 70, clarity: 86 },
  { relevance: 90, reliability: 86, coverage: 82, substantiation: 70, clarity: 88 },
  { relevance: 92, reliability: 88, coverage: 84, substantiation: 70, clarity: 90 },
] as const;

/**
 * 训练后：说服力升到 88，并把可靠性与覆盖度同步抬高，
 * 保证改进杠杆首位仍是说服力（维度报告/圆环显示 88，而不是可靠性）。
 */
const IMPROVED_DIMENSIONS = NIGHT_DIMENSIONS.map((dimensions, index) => ({
  ...dimensions,
  substantiation: 88,
  reliability: [91, 93, 95][index] ?? 93,
  coverage: [89, 91, 93][index] ?? 91,
})) as unknown as readonly (typeof NIGHT_DIMENSIONS)[number][];

const buildCards = (
  dimensions: readonly (typeof NIGHT_DIMENSIONS)[number][]
): CandidateSessionCardSnapshot[] =>
  CARD_IDS.map((cardId, index) => ({
    cardId,
    order: index + 1,
    questionTitle: QUESTION_TITLES[index],
    included: true,
    dimensions: { ...dimensions[index] },
    totalScore: 78 + index * 2,
    summary: '方案正确，缺少量化依据与边界推演。',
    strength: '命令级细节准确，回答结构清晰。',
    gap: '缺少线上数据与失败路径覆盖。',
    reviewFocus: '补一条数据支撑 + 一条失败推演',
    priority: 'high',
    sourceInsightCompleteness: { completed: 1, expected: 1, ratio: 1 },
  }));

const NIGHT_NARRATIVE: CandidateSessionNarrative = {
  overallSummary:
    '整轮稳定上升（78 → 80 → 82）：机制原理扎实，但说服力是最短的一块——结论多、数据少。',
  trendExplanation: '三题在量化依据上普遍失分，说服力成为杠杆首位。',
  stableStrengths: ['命令级细节准确', '回答结构分层递进'],
  recurringGapStatus: 'identified',
  recurringGaps: ['关键参数与选型缺少线上数据支撑'],
  dimensionInsights: {
    substantiation: {
      summary: '整轮最弱维度：结论多、数据少，量化支撑普遍缺失。',
      representativeEvidence: [
        { cardId: CARD_IDS[0], evidence: '双删方案未给出缓存击穿数据' },
      ],
      recurringGap: '缺少数据与案例支撑',
      nextAction: '每个方案补一条数据 + 一条案例',
    },
  },
};

const IMPROVED_NARRATIVE: CandidateSessionNarrative = {
  overallSummary:
    '训练后整轮回升（82 → 84 → 86）：说服力补上了量化依据，成为提升最明显的维度。',
  trendExplanation: '针对性训练后，每题的量化支撑与失败路径覆盖均有改善。',
  stableStrengths: ['命令级细节准确', '回答结构分层递进'],
  recurringGapStatus: 'identified',
  recurringGaps: ['偶发缺少对场景约束的先行确认'],
  dimensionInsights: {
    substantiation: {
      summary: '整轮最弱维度明显回升：结论开始带上数据与案例支撑。',
      representativeEvidence: [
        { cardId: CARD_IDS[0], evidence: '双删方案带上了缓存击穿数据' },
      ],
      recurringGap: '偶发缺少场景约束确认',
      nextAction: '保持「数据 + 案例」的作答习惯',
    },
  },
};

const STUDY_PLAN: CandidateSessionStudyPlan = {
  priorityCards: [
    {
      cardId: CARD_IDS[0],
      reason: '说服力最短，优先补量化依据',
      reviewFocus: '数据 + 案例',
      priority: 'high',
    },
  ],
  phases: [
    {
      order: 1,
      title: '补量化依据',
      objective: '把机制记忆升级为有数据支撑的选型决策',
      actions: ['每个方案补一条数据', '每个方案补一条失败推演'],
      relatedCardIds: [CARD_IDS[0], CARD_IDS[1]],
      successCriteria: '能给出带数据的选型结论',
    },
  ],
};

const buildReview = (
  dimensions: readonly (typeof NIGHT_DIMENSIONS)[number][],
  narrative: CandidateSessionNarrative
): SessionReviewMetadata => ({
  version: 2,
  status: 'ready',
  generatedAt: 1754208000000,
  sourceCardCount: 3,
  sourceCardIds: [...CARD_IDS],
  unreviewedCardIds: [],
  provider: { id: 'aliyun', displayName: '阿里云百炼' },
  model: 'qwen-max',
  result: buildCandidateSessionReviewReadyFixture({
    cards: buildCards(dimensions),
    narrative,
    studyPlan: STUDY_PLAN,
  }),
});

/** 面试前一周的整轮复盘：说服力 70（圆环显示 70、按钮显示 70）。 */
export const PREP_NIGHT_SESSION_REVIEW = buildReview(NIGHT_DIMENSIONS, NIGHT_NARRATIVE);

/** 训练后的整轮复盘：说服力 88（按钮显示 88）。 */
export const PREP_IMPROVED_SESSION_REVIEW = buildReview(
  IMPROVED_DIMENSIONS,
  IMPROVED_NARRATIVE
);
