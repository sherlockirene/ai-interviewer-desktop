// E03 复盘对比数据：同一场面试在针对性复习后的整轮复盘（说服力/清晰度提升）。
// 复用 journey-v1 已批准的 Ready 契约，只调整卡片维度分数后重建。
import type {
  CandidateSessionCardSnapshot,
  CandidateSessionReviewReadyContract,
} from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { SessionReviewMetadata } from 'renderer/application/domain/replay/review/types';
import { buildCandidateSessionReviewReadyFixture } from '../journey-v1/candidateSessionReviewReadyFixtures';
import { PROTO_SESSION_REVIEW_V2 } from '../journey-v1/prototypeReviewFixtures';

/** 说服力（substantiation）与清晰度（clarity）在针对性练习后的提升幅度。 */
const SUBSTANTIATION_BOOST = 18;
const CLARITY_BOOST = 8;

/** 单卡提升：说服力/清晰度加分，总分按提升均值近似上调。 */
const improveCard = (
  card: CandidateSessionCardSnapshot
): CandidateSessionCardSnapshot => {
  if (!card.dimensions) return card;
  const dimensions = {
    ...card.dimensions,
    substantiation: Math.min(
      100,
      (card.dimensions.substantiation ?? 0) + SUBSTANTIATION_BOOST
    ),
    clarity: Math.min(100, (card.dimensions.clarity ?? 0) + CLARITY_BOOST),
  };
  const totalBoost = Math.round((SUBSTANTIATION_BOOST + CLARITY_BOOST) / 2);
  return {
    ...card,
    dimensions,
    totalScore: Math.min(100, (card.totalScore ?? 0) + totalBoost),
  };
};

const RESULT = PROTO_SESSION_REVIEW_V2.result;
if (
  !RESULT ||
  !('report' in RESULT) ||
  !('studyPlan' in RESULT)
) {
  throw new Error('prep fixture requires a ready candidate session review');
}
const ORIGINAL = RESULT as CandidateSessionReviewReadyContract;
const originalSubstantiation =
  ORIGINAL.report.narrative.dimensionInsights.substantiation;

/** 复习后的总评与说服力洞察（其余文本沿用原报告，保证引用一致）。 */
const IMPROVED_NARRATIVE = {
  ...ORIGINAL.report.narrative,
  overallSummary:
    '针对性练习后整轮表现回升：量化依据补上了关键缺口，说服力成为提升最明显的维度，稳定优势保持。',
  trendExplanation:
    '复习计划聚焦“数据 + 案例”作答后，每题的说服力与清晰度均有改善，趋势解读需保持保守。',
  dimensionInsights: {
    ...ORIGINAL.report.narrative.dimensionInsights,
    substantiation: originalSubstantiation
      ? {
          ...originalSubstantiation,
          summary: '整轮最弱维度明显回升：结论开始带上数据与案例支撑。',
          nextAction: '保持“数据 + 案例”的作答习惯，继续巩固量化表达。',
        }
      : undefined,
  },
};

/** 复习后的整轮复盘 Ready 契约（同一场面试，分数更高）。 */
export const PREP_FINAL_SESSION_REVIEW: SessionReviewMetadata = {
  ...PROTO_SESSION_REVIEW_V2,
  generatedAt: (PROTO_SESSION_REVIEW_V2.generatedAt ?? 0) + 2 * 60 * 60 * 1000,
  result: buildCandidateSessionReviewReadyFixture({
    cards: ORIGINAL.report.cards.map(improveCard),
    narrative: IMPROVED_NARRATIVE,
    studyPlan: ORIGINAL.studyPlan,
  }),
};
