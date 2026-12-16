// 整轮复盘当前维度的分数、稳定范围、极值来源与行动诊断。
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import { getReviewScoreBand } from 'renderer/application/domain/replay/scoring';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';
import {
  CANDIDATE_SESSION_DIMENSION_LABELS as DIMENSION_LABELS,
  formatCandidateSessionChange as formatChange,
  getCandidateSessionChangeVisualTone,
} from './CandidateSessionReviewPresentation';

/** CandidateSessionCapabilityDiagnosis 的展示参数。 */
export interface CandidateSessionCapabilityDiagnosisProps {
  /** 已完成聚合与 AI 叙事映射的整轮复盘生产数据。 */
  review: CandidateSessionReviewReadyContract;
  /** 当前联动选中的五维评分 ID。 */
  activeDimensionId: ReviewDimensionId;
}

/** 解释当前维度的水平、稳定区间、前后段变化与下一步动作。 */
export const CandidateSessionCapabilityDiagnosis = ({
  review,
  activeDimensionId,
}: CandidateSessionCapabilityDiagnosisProps) => {
  const { t } = useTranslation('interview');
  const { aggregate, cards, narrative, statistics } = review.report;
  const activeDimension = narrative.dimensionInsights[activeDimensionId] ?? {
    summary: t('sessionReview.missingDimensionSummary'),
    representativeEvidence: [],
    recurringGap: t('sessionReview.missingDimensionGap'),
    nextAction: t('sessionReview.missingDimensionAction'),
  };
  const activeLeverage = statistics.improvementLeverage.find(
    item => item.dimensionId === activeDimensionId
  );
  const activeDistribution =
    statistics.dimensionDistributions[activeDimensionId];
  const activeDimensionScore =
    activeLeverage?.score ?? activeDistribution.average;
  const activeDimensionColor = getScoreColor(activeDimensionScore);
  const activeDimensionBand = getReviewScoreBand(activeDimensionScore);
  const activeChangeVisualTone = getCandidateSessionChangeVisualTone(
    activeDistribution.change
  );
  const hasCapabilityDistribution = aggregate.validCardCount >= 4;
  const minimumCard = cards.find(
    card => card.cardId === activeDistribution.minimumCardId
  );
  const maximumCard = cards.find(
    card => card.cardId === activeDistribution.maximumCardId
  );

  return (
    <article
      className="grid gap-3 rounded-lg border border-[var(--ui-review-diagnosis-border)] bg-[var(--ui-review-diagnosis-surface)] p-3 md:grid-cols-[0.9fr_1.2fr_1.1fr] xl:col-span-12"
      data-session-capability-diagnosis
    >
      <section className="flex min-w-0 items-center gap-3 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3">
        <div
          aria-label={`${DIMENSION_LABELS[activeDimensionId]} ${activeDimensionScore} ${t('sessionReview.points')}`}
          className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full p-[5px] shadow-[var(--ui-panel-shadow)]"
          data-session-diagnosis-score-gauge
          style={{
            background: `conic-gradient(${activeDimensionColor} ${activeDimensionScore}%, var(--ui-control-track) ${activeDimensionScore}% 100%)`,
          }}
        >
          <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-[var(--ui-surface-base)]">
            <strong
              className="text-xl font-semibold tabular-nums"
              style={{ color: activeDimensionColor }}
            >
              {activeDimensionScore}
            </strong>
            <span className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
              {t('sessionReview.points')}
            </span>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {t('sessionReview.currentDimensionDiagnosis')}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <h5 className="text-sm font-medium text-[var(--ui-text-primary)]">
              {DIMENSION_LABELS[activeDimensionId]}
            </h5>
            <span
              className="rounded-full border px-1.5 py-0.5 text-[length:var(--ui-font-size-9px)]"
              style={{
                // 评分色是主题变量，透明度使用颜色混合而非拼接十六进制尾码。
                borderColor: `color-mix(in srgb, ${activeDimensionColor} 33%, transparent)`,
                color: activeDimensionColor,
              }}
            >
              {t(`sessionReview.scoreBand.${activeDimensionBand}`)}
            </span>
          </div>
          <p className="mt-1.5 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
            {activeDimension.summary}
          </p>
        </div>
      </section>
      <section className="min-w-0 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3">
        <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          {t('sessionReview.rangeAndSource')}
        </p>
        {hasCapabilityDistribution ? (
          <>
            <div className="mt-4" data-session-diagnosis-range-track>
              <div className="relative h-2 rounded-full bg-[var(--ui-surface-raised)]">
                <span
                  className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-[var(--ui-surface-raised)]"
                  style={{
                    left: `${activeDistribution.minimum}%`,
                    width: `${activeDistribution.maximum - activeDistribution.minimum}%`,
                  }}
                />
                <span
                  className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-[var(--ui-series-3-surface)] shadow-[0_0_10px_var(--ui-series-3-surface)]"
                  data-session-diagnosis-range-band
                  style={{
                    left: `${activeDistribution.lowerQuartile}%`,
                    width: `${activeDistribution.upperQuartile - activeDistribution.lowerQuartile}%`,
                  }}
                />
                <span
                  className="absolute top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_8px_currentColor]"
                  style={{
                    backgroundColor: activeDimensionColor,
                    color: activeDimensionColor,
                    left: `${activeDistribution.average}%`,
                  }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                <span>
                  {t('sessionReview.minimumShort')} {activeDistribution.minimum}
                </span>
                <span className="text-[var(--chart-3)]">
                  P25–P75 {activeDistribution.lowerQuartile.toFixed(1)}–
                  {activeDistribution.upperQuartile.toFixed(1)}
                </span>
                <span>
                  {t('sessionReview.maximumShort')} {activeDistribution.maximum}
                </span>
              </div>
            </div>
            <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
              <span
                className="truncate rounded-md border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] px-2 py-1.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)]"
                data-session-diagnosis-extreme-source
                title={minimumCard?.questionTitle}
              >
                {t('sessionReview.minimumSource')} ·{' '}
                {minimumCard?.questionTitle}
              </span>
              <span
                className="truncate rounded-md border border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] px-2 py-1.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)]"
                data-session-diagnosis-extreme-source
                title={maximumCard?.questionTitle}
              >
                {t('sessionReview.maximumSource')} ·{' '}
                {maximumCard?.questionTitle}
              </span>
            </div>
          </>
        ) : (
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-status-warning)]">
            {t('sessionReview.capabilityInsufficient')}
          </p>
        )}
      </section>
      <section className="min-w-0 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3">
        <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          {t('sessionReview.changeAndAction')}
        </p>
        {hasCapabilityDistribution ? (
          <div
            className="mt-2 flex items-center gap-2"
            data-session-diagnosis-change-visual
          >
            <span className="sr-only">
              {activeDistribution.firstHalfAverage} →{' '}
              {activeDistribution.secondHalfAverage}
            </span>
            <div className="rounded-md bg-[var(--ui-surface-raised)] px-2 py-1 text-center">
              <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                {t('sessionReview.firstHalf')}
              </p>
              <p className="text-xs font-medium tabular-nums text-[var(--ui-text-primary)]">
                {activeDistribution.firstHalfAverage}
              </p>
            </div>
            <div
              className={`relative h-px min-w-6 flex-1 bg-gradient-to-r ${activeChangeVisualTone.lineClassName}`}
              data-session-diagnosis-change-line
            >
              <span
                className={`absolute -right-0.5 -top-[3px] h-1.5 w-1.5 rotate-45 border-r border-t ${activeChangeVisualTone.arrowClassName}`}
              />
            </div>
            <div className="rounded-md bg-[var(--ui-status-info-surface)] px-2 py-1 text-center">
              <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                {t('sessionReview.secondHalf')}
              </p>
              <p
                className={`text-xs font-medium tabular-nums ${activeChangeVisualTone.afterClassName}`}
              >
                {activeDistribution.secondHalfAverage}
              </p>
            </div>
            <span
              className={`rounded-full px-2 py-1 text-[length:var(--ui-font-size-10px)] font-semibold tabular-nums ${activeChangeVisualTone.valueClassName}`}
              data-session-diagnosis-change-value
            >
              {formatChange(activeDistribution.change)}
            </span>
          </div>
        ) : null}
        <div
          className="mt-3 rounded-md border border-[var(--ui-review-diagnosis-action-border)] bg-[var(--ui-review-diagnosis-action-surface)] px-2.5 py-2"
          data-session-diagnosis-action
        >
          <p className="text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-status-success)]">
            {t('sessionReview.nextAction')}
          </p>
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-primary)]">
            {activeDimension.nextAction}
          </p>
        </div>
      </section>
    </article>
  );
};
