import { CandidateCardReadyReviewView } from './CandidateCardReadyReview';
// 面试者单卡复盘的纯视觉组合组件。
import type { CandidateDimensionWorkspaceDetail } from './CandidateDimensionWorkspace';
import type { CandidateReviewContextProps } from './CandidateReviewContext';
import {
  CandidateReviewGuidance,
  type CandidateReviewGuidanceProps,
} from './CandidateReviewGuidance';
import type { ReviewInsightSurfaceProps } from './ReviewInsightSurface';
import { ReviewInsightSurface } from './ReviewInsightSurface';
import type { ReviewCardHeaderContext } from './ReviewSectionHeader';
import { formatReviewCardHeaderContext } from './ReviewSectionHeader';
import {
  SingleCardInsightDetails,
  type SingleCardInsightDetailsProps,
} from './SingleCardInsightDetails';

type CandidateDimensionId =
  | 'relevance'
  | 'reliability'
  | 'coverage'
  | 'substantiation'
  | 'clarity';

/** 面试者单卡 ready 的正式展示数据。 */
export interface CandidateCardReadyReview {
  /** 模型对题目意图、期望能力和复习重点的理解。 */
  context?: CandidateReviewContextProps;
  /** Prompt 原始输出中的题目意图；视觉 fixture 可直接传入。 */
  intent?: string;
  /** Prompt 原始输出中的期望能力；视觉 fixture 可直接传入。 */
  expectedCapabilities?: string[];
  /** Prompt 原始输出中的复习重点；视觉 fixture 可直接传入。 */
  reviewFocus?: string;
  /** Prompt 原始输出中的复习优先级；视觉 fixture 可直接传入。 */
  priority?: 'high' | 'medium' | 'low';
  /** 模型可能仅返回部分有效维度，缺失维度不得补零。 */
  dimensions: Partial<
    Record<
      CandidateDimensionId,
      {
        /** 模型返回并由客户端归一化的可选维度分。 */
        score?: number;
        /** 模型返回的可选可核对证据。 */
        evidence?: string;
        /** 模型返回的部分维度诊断。 */
        detail?: CandidateDimensionWorkspaceDetail;
      }
    >
  >;
  /** 弱模型未按维度返回时的全局兜底洞察；不随维度切换。 */
  globalDetail?: CandidateDimensionWorkspaceDetail;
  /** 当前回答的全局总结和完整改写。 */
  overall: { summary?: string; fullRewriteExample?: string };
}

/** 面试者单卡复盘的展示参数。 */
export interface CandidateCardReviewInsightProps
  extends ReviewInsightSurfaceProps,
    Partial<SingleCardInsightDetailsProps>,
    Partial<CandidateReviewGuidanceProps> {
  /** 新版 ready 视图使用的维度级复盘结果。 */
  review?: CandidateCardReadyReview;
  /** 当前问题的题号与标题，用于长页面滚动定位。 */
  cardContext?: ReviewCardHeaderContext;
  /** 客户端确定性派生的总分和档位。 */
  derived?: { totalScore?: number; scoreBand: string };
  /** 返回不完整时需要在原位置提示的 Ready 区块。 */
  missingSections?: Array<'overview' | 'dimension-detail' | 'full-rewrite'>;
}

/** 展示固定模型的面试者单卡复盘。 */
export const CandidateCardReviewInsight = (
  props: CandidateCardReviewInsightProps
) => {
  const {
    review,
    derived,
    diagnosis,
    dimensionEvidence = [],
    improvementPlan,
    missingSections = [],
    cardContext,
    ...surfaceProps
  } = props;
  if (review) {
    return (
      <CandidateCardReadyReviewView
        cardContext={cardContext}
        derived={derived}
        headerAction={surfaceProps.headerAction}
        incompleteState={surfaceProps.incompleteState}
        missingSections={missingSections}
        review={review}
        status={surfaceProps.status}
      />
    );
  }
  return (
    <ReviewInsightSurface
      {...surfaceProps}
      sectionHeader={{
        context: formatReviewCardHeaderContext(cardContext),
        perspective: 'candidate',
        scope: 'card',
      }}
      supportingContent={
        <div className="space-y-2.5">
          <SingleCardInsightDetails dimensionEvidence={dimensionEvidence} />
          {diagnosis && improvementPlan ? (
            <CandidateReviewGuidance
              diagnosis={diagnosis}
              improvementPlan={improvementPlan}
            />
          ) : null}
        </div>
      }
    />
  );
};
