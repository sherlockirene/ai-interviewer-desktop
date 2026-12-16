// 整轮复盘的五维精确分值、贡献与证据诊断区块。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import {
  ScoreRingChart,
  WeightedContributionChart,
} from 'renderer/shared/ui/primitives/charts';
import {
  CANDIDATE_SESSION_DIMENSION_LABELS,
  CandidateSessionChartPanel,
} from './CandidateSessionReviewPresentation';

const TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.sessionReport.dimension',
  {
    exactDescription:
      '同心环直接比较五维均分；环越完整表示该维度均分越高，不代表跨题稳定性。',
    exactTitle: '五维精确分值',
    exactAria: '整轮五维精确分值',
    weightedDescription:
      '贡献点表示该维度已获得分数与权重上限的关系，不是另一套评分。',
    weightedTitle: '加权贡献',
    weightedAria: '整轮五维加权贡献',
    selectAria: '选择复盘维度',
    score: '{{label}} · {{score}} 分',
  }
);

/** CandidateSessionDimensionReport 的展示与联动参数。 */
export interface CandidateSessionDimensionReportProps {
  /** 已完成聚合与 AI 叙事映射的整轮复盘生产数据。 */
  review: CandidateSessionReviewReadyContract;
  /** 当前联动选中的五维评分 ID。 */
  activeDimensionId: ReviewDimensionId;
  /** 用户选择维度后更新入口层状态。 */
  onDimensionSelect: (
    /** 稳定五维评分 ID。 */ dimensionId: ReviewDimensionId
  ) => void;
}

/** 对照五维均分、加权贡献及跨题证据解释当前维度。 */
export const CandidateSessionDimensionReport = ({
  review,
  activeDimensionId,
  onDimensionSelect,
}: CandidateSessionDimensionReportProps) => {
  const { t } = useTranslation('interview');
  const { aggregate, narrative } = review.report;
  const activeDimension = narrative.dimensionInsights[activeDimensionId] ?? {
    summary: t('sessionReview.missingDimensionSummary'),
    representativeEvidence: [],
    recurringGap: t('sessionReview.missingDimensionGap'),
    nextAction: t('sessionReview.missingDimensionAction'),
  };

  return (
    <section className="space-y-3" data-session-dimension-report>
      <div>
        <h4 className="text-sm font-medium text-[var(--ui-text-primary)]">
          {t('sessionReview.dimensionDiagnosis')}
        </h4>
        <p className="mt-0.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
          {t('sessionReview.dimensionDiagnosisDescription')}
        </p>
      </div>
      <div className="grid min-w-0 gap-3 xl:grid-cols-2">
        <CandidateSessionChartPanel
          description={TEXT.exactDescription}
          title={TEXT.exactTitle}
        >
          <ScoreRingChart
            activeItemId={activeDimensionId}
            ariaLabel={TEXT.exactAria}
            height={170}
            items={REVIEW_DIMENSION_DEFINITIONS.map(item => ({
              id: item.id,
              label: CANDIDATE_SESSION_DIMENSION_LABELS[item.id],
              value: aggregate.dimensionAverages[item.id],
            }))}
            onSelect={id => onDimensionSelect(id as ReviewDimensionId)}
          />
        </CandidateSessionChartPanel>
        <CandidateSessionChartPanel
          description={TEXT.weightedDescription}
          title={TEXT.weightedTitle}
        >
          <WeightedContributionChart
            ariaLabel={TEXT.weightedAria}
            height={170}
            items={REVIEW_DIMENSION_DEFINITIONS.map(item => ({
              id: item.id,
              label: CANDIDATE_SESSION_DIMENSION_LABELS[item.id],
              value: aggregate.contributions[item.id],
              maxValue: item.weight * 100,
              toneValue: aggregate.dimensionAverages[item.id],
            }))}
            onSelect={id => onDimensionSelect(id as ReviewDimensionId)}
          />
        </CandidateSessionChartPanel>
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label={TEXT.selectAria}>
        {REVIEW_DIMENSION_DEFINITIONS.map(item => (
          <button
            aria-pressed={item.id === activeDimensionId}
            className={[
              'rounded-md border px-2.5 py-1 text-[length:var(--ui-font-size-10px)] transition-colors',
              item.id === activeDimensionId
                ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[var(--ui-action)]'
                : 'border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)]',
            ].join(' ')}
            data-session-dimension-select={item.id}
            key={item.id}
            onClick={() => onDimensionSelect(item.id)}
            type="button"
          >
            {CANDIDATE_SESSION_DIMENSION_LABELS[item.id]}{' '}
            {aggregate.dimensionAverages[item.id]}
          </button>
        ))}
      </div>
      <article
        className="grid gap-3 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3 lg:grid-cols-[0.8fr_1.2fr_1fr]"
        data-session-active-dimension
      >
        <div>
          <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {t('sessionReview.currentDimension')}
          </p>
          <h5 className="mt-1 text-sm font-medium text-[var(--ui-text-primary)]">
            {translateI18nText(
              'interview',
              'reviewInsights.sessionReport.dimension.score',
              '{{label}} · {{score}} 分',
              {
                label: CANDIDATE_SESSION_DIMENSION_LABELS[activeDimensionId],
                score: aggregate.dimensionAverages[activeDimensionId],
              }
            )}
          </h5>
          <p className="mt-1.5 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
            {activeDimension.summary}
          </p>
        </div>
        <div>
          <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {t('sessionReview.crossQuestionEvidence')}
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {activeDimension.representativeEvidence.map(item => (
              <li
                className="text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-primary)]"
                data-session-dimension-evidence
                key={`${item.cardId}-${item.evidence}`}
              >
                <span className="mr-1 text-[var(--ui-status-info)]">•</span>
                {item.evidence}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]">
            {t('sessionReview.recurringGap')}
          </p>
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-primary)]">
            {activeDimension.recurringGap}
          </p>
          <p className="mt-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-success)]">
            {t('sessionReview.nextAction')}
          </p>
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-primary)]">
            {activeDimension.nextAction}
          </p>
        </div>
      </article>
    </section>
  );
};
