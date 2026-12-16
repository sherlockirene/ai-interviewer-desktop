import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
export type DimensionDistribution =
  CandidateSessionReviewReadyContract['report']['statistics']['dimensionDistributions'][ReviewDimensionId];

export type DimensionSample = {
  cardId: string;
  order: number;
  questionTitle: string;
  score: number;
};
