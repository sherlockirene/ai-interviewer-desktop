// Storybook 直接复用生产契约，避免视觉样例形成第二套数据结构。

export type {
  CandidateSessionAggregate,
  CandidateSessionCardSnapshot,
  CandidateSessionDimensionDistribution,
  CandidateSessionDimensionInsight,
  CandidateSessionDimensionScores,
  CandidateSessionEvidence,
  CandidateSessionLeverageItem,
  CandidateSessionNarrative,
  CandidateSessionReviewReadyContract,
  CandidateSessionStatistics,
  CandidateSessionStudyPhase,
  CandidateSessionStudyPlan,
  CandidateSessionTrendPoint,
} from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
