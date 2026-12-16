// 面试者单题 ready 复盘的生产阅读布局与维度选择状态。
import { createI18nTextProxy } from 'i18n/proxyText';
import { type ReactNode, useId, useState } from 'react';
import {
  SCORE_TONE_CLASSES,
  getScoreTone,
} from 'renderer/shared/ui/primitives/charts';
import type { CandidateCardReadyReview } from './CandidateCardReviewInsight';
import { CandidateCardReviewOverview } from './CandidateCardReviewOverview';
import { CandidateDimensionWorkspace } from './CandidateDimensionWorkspace';
import {
  CandidateReviewContext,
  type CandidateReviewPriority,
} from './CandidateReviewContext';
import type {
  ReviewInsightIncompleteState,
  ReviewInsightVisualStatus,
} from './ReviewInsightSurface';
import {
  type ReviewCardHeaderContext,
  ReviewSectionHeader,
  formatReviewCardHeaderContext,
} from './ReviewSectionHeader';
import { SingleCardMissingSection } from './SingleCardMissingSection';
import { SingleCardResultCompleteness } from './SingleCardResultCompleteness';
import './candidateCardReviewReadingLayout.css';

type CandidateDimensionId =
  | 'relevance'
  | 'reliability'
  | 'coverage'
  | 'substantiation'
  | 'clarity';

interface CandidateCardReadyReviewProps {
  review: CandidateCardReadyReview;
  derived?: { totalScore?: number; scoreBand: string };
  incompleteState?: ReviewInsightIncompleteState;
  missingSections: Array<'overview' | 'dimension-detail' | 'full-rewrite'>;
  cardContext?: ReviewCardHeaderContext;
  status: ReviewInsightVisualStatus;
  headerAction?: ReactNode;
}

const DIMENSIONS = createI18nTextProxy(
  'interview',
  'reviewInsights.dimensions',
  {
    relevance: '切题度',
    reliability: '可靠性',
    coverage: '完整度',
    substantiation: '说服力',
    clarity: '清晰度',
  }
);

const READY_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.singleCard.candidate',
  {
    activeGuidance: '改进建议',
    fullRewrite: '完整改写',
    globalFallback: '模型提供的全局分析（不归属于当前维度）',
    maintenance: '本维度已达到优秀档，暂无专项改进，建议保持当前表现。',
    diagnosis: '维度诊断',
    evidence: '诊断依据',
    shortRewrite: '维度短改写',
    dimensionScope: '随维度切换',
    fullRewriteScope: '整题参考',
    dimensionMissing: '缺失',
  }
);

const MISSING_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.singleCard.missing',
  {
    overviewTitle: '结果概览暂不完整',
    overviewMessage:
      '模型未返回足够的维度分值，暂时无法可靠生成总分与概览图表。若不满意，可更换更强模型重新生成。',
    candidateDimensionTitle: '维度洞察暂不完整',
    candidateDimensionMessage:
      '模型未完整返回该维度的证据、优缺点与改进建议。若不满意，可更换更强模型重新生成。',
    rewriteTitle: '完整改写暂缺',
    rewriteMessage:
      '模型未返回可用的完整改写。若不满意，可更换更强模型重新生成。',
  }
);

const getDimensions = () => [
  { id: 'relevance' as const, label: DIMENSIONS.relevance, weight: 15 },
  { id: 'reliability' as const, label: DIMENSIONS.reliability, weight: 30 },
  { id: 'coverage' as const, label: DIMENSIONS.coverage, weight: 20 },
  {
    id: 'substantiation' as const,
    label: DIMENSIONS.substantiation,
    weight: 20,
  },
  { id: 'clarity' as const, label: DIMENSIONS.clarity, weight: 15 },
];

const isExcellentWithoutImprovement = (
  dimension: CandidateCardReadyReview['dimensions'][CandidateDimensionId]
): boolean =>
  (dimension?.score ?? 0) >= 90 &&
  Boolean(dimension?.evidence?.trim()) &&
  Boolean(dimension?.detail?.strength?.trim()) &&
  !dimension?.detail?.gap?.trim() &&
  !dimension?.detail?.improvementAction?.trim() &&
  !dimension?.detail?.rewriteExample?.trim();

const hasDimensionInsight = (
  dimension: CandidateCardReadyReview['dimensions'][CandidateDimensionId]
): boolean =>
  Boolean(
    dimension?.evidence?.trim() ||
      Object.values(dimension?.detail ?? {}).some(
        value => typeof value === 'string' && value.trim().length > 0
      )
  );

const getPriority = (
  review: CandidateCardReadyReview
): CandidateReviewPriority | undefined =>
  review.context?.priority ?? review.priority;

/** 将完整度、三张摘要卡、图表和长文本诊断按阅读顺序组合。 */
export const CandidateCardReadyReviewView = ({
  review,
  derived,
  incompleteState,
  missingSections,
  cardContext,
  status,
  headerAction,
}: CandidateCardReadyReviewProps) => {
  const dimensions = getDimensions();
  const diagnosisId = useId();
  const availableDimensions = dimensions.filter(
    item => review.dimensions[item.id]
  );
  const defaultDimension = [...availableDimensions].sort(
    (left, right) =>
      right.weight * (100 - (review.dimensions[right.id]?.score ?? 100)) -
      left.weight * (100 - (review.dimensions[left.id]?.score ?? 100))
  )[0]?.id;
  const [activeDimensionId, setActiveDimensionId] =
    useState<CandidateDimensionId>(defaultDimension ?? 'relevance');
  const safeActiveDimensionId = Object.hasOwn(
    review.dimensions,
    activeDimensionId
  )
    ? activeDimensionId
    : (defaultDimension ?? 'relevance');
  const active = review.dimensions[safeActiveDimensionId];
  const activeLabel =
    dimensions.find(item => item.id === safeActiveDimensionId)?.label ?? '';
  const completeness = incompleteState?.completeness ?? 100;
  const maintenanceMessage = isExcellentWithoutImprovement(active)
    ? READY_TEXT.maintenance
    : '';
  const guidance = active?.detail?.improvementAction ?? maintenanceMessage;
  const activeOpportunity =
    typeof active?.score === 'number'
      ? ((dimensions.find(item => item.id === safeActiveDimensionId)?.weight ??
          0) *
          (100 - active.score)) /
        100
      : undefined;

  return (
    <section
      className="candidate-card-ready-review"
      data-candidate-card-ready-review
      data-review-insight-surface
    >
      <ReviewSectionHeader
        action={headerAction}
        context={formatReviewCardHeaderContext(cardContext)}
        metadata={
          <SingleCardResultCompleteness
            completeness={completeness}
            status={status}
          />
        }
        perspective="candidate"
        priority={getPriority(review)}
        scope="card"
        status={status}
      />

      <CandidateReviewContext
        expectedCapabilities={
          review.context?.expectedCapabilities ?? review.expectedCapabilities
        }
        intent={review.context?.intent ?? review.intent}
        reviewFocus={review.context?.reviewFocus ?? review.reviewFocus}
        summary={review.overall.summary}
      />

      {missingSections.includes('overview') ? (
        <SingleCardMissingSection
          message={MISSING_TEXT.overviewMessage}
          section="overview"
          title={MISSING_TEXT.overviewTitle}
        />
      ) : null}

      <CandidateCardReviewOverview
        activeDimensionId={safeActiveDimensionId}
        activeOpportunity={activeOpportunity}
        activeGuidance={{ text: guidance }}
        dimensions={dimensions.map(item => ({
          ...item,
          score: review.dimensions[item.id]?.score,
        }))}
        onDimensionSelect={id => {
          if (review.dimensions[id as CandidateDimensionId]) {
            setActiveDimensionId(id as CandidateDimensionId);
          }
        }}
        totalScore={derived?.totalScore}
      />

      <section
        aria-labelledby={diagnosisId}
        className="candidate-card-review-details"
        data-candidate-review-reading-details
      >
        <header className="candidate-card-review-details__toolbar">
          <h4 id={diagnosisId}>{READY_TEXT.diagnosis}</h4>
          <nav
            aria-label={READY_TEXT.diagnosis}
            className="candidate-card-review-details__navigation"
            data-candidate-review-dimension-navigation
            role="tablist"
          >
            {dimensions.map(item => {
              const score = review.dimensions[item.id]?.score;
              if (typeof score !== 'number') {
                return (
                  <span data-dimension-missing={item.id} key={item.id}>
                    {item.label}（{READY_TEXT.dimensionMissing}）
                  </span>
                );
              }
              const selected = item.id === safeActiveDimensionId;
              return (
                <button
                  aria-selected={selected}
                  className={`candidate-card-review-details__dimension ${SCORE_TONE_CLASSES[getScoreTone(score)]}`}
                  data-dimension-score
                  data-dimension-id={item.id}
                  key={item.id}
                  onClick={() => setActiveDimensionId(item.id)}
                  role="tab"
                  type="button"
                >
                  <span>{item.label}</span>
                  <strong>{score}</strong>
                </button>
              );
            })}
          </nav>
        </header>
        <section
          aria-label={READY_TEXT.evidence}
          className="candidate-card-review-details__diagnosis"
          data-candidate-review-diagnosis-panel
        >
          {missingSections.includes('dimension-detail') ||
          !active ||
          !hasDimensionInsight(active) ? (
            <SingleCardMissingSection
              message={MISSING_TEXT.candidateDimensionMessage}
              section="dimension-detail"
              title={MISSING_TEXT.candidateDimensionTitle}
            />
          ) : (
            <CandidateDimensionWorkspace
              detail={{ ...active.detail, rewriteExample: undefined }}
              evidence={active.evidence}
              label={activeLabel}
              variant="reading"
            />
          )}
        </section>

        <div
          className="candidate-card-review-details__rewrites"
          data-candidate-review-rewrite-grid
          data-candidate-review-rewrite-panel
          data-has-dimension-rewrite={Boolean(active?.detail?.rewriteExample)}
        >
          {active?.detail?.rewriteExample ? (
            <article
              className="candidate-card-review-details__rewrite-card"
              data-candidate-dimension-rewrite
              data-review-rewrite-card
            >
              <header className="candidate-card-review-details__rewrite-heading">
                <h5>{READY_TEXT.shortRewrite}</h5>
                <span>{READY_TEXT.dimensionScope}</span>
              </header>
              <p>{active.detail.rewriteExample}</p>
            </article>
          ) : null}
          {missingSections.includes('full-rewrite') ||
          !review.overall.fullRewriteExample ? (
            <div data-review-rewrite-card>
              <SingleCardMissingSection
                message={MISSING_TEXT.rewriteMessage}
                section="full-rewrite"
                title={MISSING_TEXT.rewriteTitle}
              />
            </div>
          ) : (
            <article
              className="candidate-card-review-details__rewrite-card"
              data-full-rewrite
              data-review-rewrite-card
            >
              <header className="candidate-card-review-details__rewrite-heading">
                <h5>{READY_TEXT.fullRewrite}</h5>
                <span>{READY_TEXT.fullRewriteScope}</span>
              </header>
              <p>{review.overall.fullRewriteExample}</p>
            </article>
          )}
        </div>
      </section>

      {review.globalDetail ? (
        <div data-global-fallback-insight>
          <CandidateDimensionWorkspace
            detail={review.globalDetail}
            label={READY_TEXT.globalFallback}
          />
        </div>
      ) : null}
    </section>
  );
};
