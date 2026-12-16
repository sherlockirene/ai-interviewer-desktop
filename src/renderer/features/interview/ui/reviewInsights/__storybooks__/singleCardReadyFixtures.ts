// 单卡 ready 视觉验收 fixture 的公开出口与 DisplayModel 适配。
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import { candidateCardReviewFixtures } from 'renderer/videoStories/interview/journey-v1/candidateCardReviewFixtures';
import type { DimensionEvidenceItem } from '../SingleCardInsightDetails';
import { interviewerCardAssessmentFixtures } from './interviewerCardAssessmentFixtures';
export { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
export type { CandidateSessionReviewReadyContract } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyContracts';
import type {
  CandidateCardReviewPromptOutput,
  CandidateDimensionDetail,
  InterviewerCardAssessmentPromptOutput,
  InterviewerDimensionDetail,
  SingleCardDerivedScore,
  SingleCardDimensionsOutput,
  SingleCardReadyFixture,
} from 'renderer/videoStories/interview/journey-v1/singleCardReadyContracts';

export { candidateCardReviewFixtures, interviewerCardAssessmentFixtures };
export type {
  CandidateCardReviewPromptOutput,
  InterviewerCardAssessmentPromptOutput,
  SingleCardReadyFixture,
} from 'renderer/videoStories/interview/journey-v1/singleCardReadyContracts';

const DIMENSION_LABELS = {
  relevance: '切题度',
  reliability: '可靠性',
  coverage: '完整度',
  substantiation: '说服力',
  clarity: '清晰度',
} as const;

const PRIORITY_LABELS: Record<
  CandidateCardReviewPromptOutput['priority'],
  string
> = {
  high: '高',
  low: '低',
  medium: '中',
};

const DECISION_LABELS: Record<
  InterviewerCardAssessmentPromptOutput['assessment']['suggestedDecision'],
  string
> = {
  change_topic: '换题验证',
  follow_up: '继续追问',
  pass: '通过本题',
  risk: '标记风险',
};

/** 将正式五维输出转成证据选择器所需数据。 */
export const buildDimensionEvidence = (
  /** Prompt 输出的固定五维数据。 */
  dimensions: SingleCardDimensionsOutput<
    CandidateDimensionDetail | InterviewerDimensionDetail
  >
): DimensionEvidenceItem[] =>
  Object.entries(dimensions).map(([id, item]) => ({
    evidence: item.evidence,
    id,
    label: DIMENSION_LABELS[id as keyof typeof DIMENSION_LABELS],
    score: item.score,
  }));

const buildOverviewFields = (
  /** Prompt 输出的固定五维数据。 */
  dimensions: SingleCardDimensionsOutput<
    CandidateDimensionDetail | InterviewerDimensionDetail
  >,
  /** 客户端确定性派生的总分与档位。 */
  derived: SingleCardDerivedScore,
  /** 模式专属的第三个紧凑指标。 */
  modeMetric: { label: string; value: string }
): DisplayModel['sections'][number]['fields'] => [
  {
    ariaLabel: '五维回答质量雷达图',
    height: 176,
    key: 'dimension-radar',
    kind: 'radar',
    label: '能力图',
    value: buildDimensionEvidence(dimensions).map(item => ({
      id: item.id,
      label: item.label,
      max: 100,
      value: item.score,
    })),
  },
  {
    key: 'score-metrics',
    kind: 'metricGroup',
    label: '结果概览',
    value: [
      { key: 'total', label: '综合分', value: `${derived.totalScore}` },
      { key: 'band', label: '表现档位', value: derived.scoreBand },
      { key: 'mode', ...modeMetric },
    ],
  },
];

/** 从面试者正式契约 fixture 构造紧凑复盘展示模型。 */
export const buildCandidateCardDisplayModel = (
  /** 模型输出与客户端派生值组成的 fixture。 */
  fixture: SingleCardReadyFixture<CandidateCardReviewPromptOutput>
): DisplayModel => ({
  layout: {
    maxChartHeight: 176,
    narrowLayout: 'stack',
    primaryFieldKeys: ['dimension-radar', 'score-metrics'],
    summarySectionKeys: ['overview'],
  },
  sections: [
    {
      fields: [
        ...buildOverviewFields(fixture.output.dimensions, fixture.derived, {
          label: '复盘优先级',
          value: PRIORITY_LABELS[fixture.output.priority],
        }),
        {
          key: 'summary',
          kind: 'callout',
          label: '复盘结论',
          tone: 'info',
          value: fixture.output.overall.summary,
        },
        {
          colorScheme: 'skill',
          key: 'expected-capabilities',
          kind: 'chips',
          label: '本题期望能力',
          value: fixture.output.expectedCapabilities,
        },
      ],
      key: 'overview',
      title: '回答画像',
    },
  ],
  theme: 'emerald',
});

/** 从面试官正式契约 fixture 构造决策型评分展示模型。 */
export const buildInterviewerCardDisplayModel = (
  /** 模型输出与客户端派生值组成的 fixture。 */
  fixture: SingleCardReadyFixture<InterviewerCardAssessmentPromptOutput>
): DisplayModel => ({
  layout: {
    maxChartHeight: 176,
    narrowLayout: 'stack',
    primaryFieldKeys: ['dimension-radar', 'score-metrics'],
    summarySectionKeys: ['overview'],
  },
  sections: [
    {
      fields: [
        ...buildOverviewFields(
          fixture.output.assessment.dimensions,
          fixture.derived,
          {
            label: '决策建议',
            value: DECISION_LABELS[fixture.output.assessment.suggestedDecision],
          }
        ),
        {
          key: 'summary',
          kind: 'callout',
          label: '评分结论',
          tone: 'info',
          value: fixture.output.assessment.summary,
        },
      ],
      key: 'overview',
      title: '回答证据',
    },
  ],
  theme: 'blue',
});
