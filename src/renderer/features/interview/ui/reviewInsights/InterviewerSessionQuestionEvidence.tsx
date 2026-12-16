// 面试官整轮评分的逐题分数与证据联动报告。
import { createI18nTextProxy } from 'i18n/proxyText';
import { useTranslation } from 'react-i18next';
import type { InterviewerSessionReviewReadyContract } from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import {
  DimensionHeatmap,
  SessionTrendChart,
} from 'renderer/shared/ui/primitives/charts';
import { SessionReportPanel } from './SessionReportPanel';

const DIMENSION_LABELS = createI18nTextProxy(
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

const SIGNAL_STYLE = {
  positive:
    'bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]',
  mixed:
    'bg-[var(--ui-status-warning-surface)] text-[var(--ui-status-warning)]',
  negative: 'bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]',
  insufficient: 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-subtle)]',
} as const;

/** 逐题证据组件参数。 */
export interface InterviewerSessionQuestionEvidenceProps {
  /** 当前整轮 Ready 视觉契约。 */ review: InterviewerSessionReviewReadyContract;
  /** 当前选中的稳定卡片 ID。 */ activeCardId: string;
  /** 选择题目时的联动回调。 */ onCardSelect: (
    /** 稳定卡片 ID。 */ id: string
  ) => void;
}

/** 展示题目趋势、五维热力图与当前题原始证据。 */
export const InterviewerSessionQuestionEvidence = ({
  review,
  activeCardId,
  onCardSelect,
}: InterviewerSessionQuestionEvidenceProps) => {
  const { t } = useTranslation('interview');
  const cards = review.report.cards.filter(
    card => card.included && card.dimensions
  );
  const activeCard =
    cards.find(card => card.cardId === activeCardId) ?? cards[0];
  if (!activeCard) return null;
  return (
    <section
      className="min-w-0 space-y-2"
      data-interviewer-session-question-evidence
    >
      <header>
        <h4 className="text-sm font-semibold text-[var(--ui-text-primary)]">
          {t('interviewerSessionReview.questionEvidenceTitle')}
        </h4>
        <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
          {t('interviewerSessionReview.questionEvidenceDescription')}
        </p>
      </header>
      <div className="grid gap-3 xl:grid-cols-2">
        <SessionReportPanel
          description={t('interviewerSessionReview.scoreTrendDescription')}
          title={t('interviewerSessionReview.scoreTrendTitle')}
        >
          <div>
            <SessionTrendChart
              activeItemId={activeCard.cardId}
              ariaLabel={t('interviewerSessionReview.scoreTrendAria')}
              height={158}
              items={cards.map(card => ({
                id: card.cardId,
                label: `Q${card.order}`,
                value: card.totalScore ?? 0,
              }))}
              onSelect={onCardSelect}
              seriesLabel={t('interviewerSessionReview.overallScore')}
            />
          </div>
        </SessionReportPanel>
        <SessionReportPanel
          description={t(
            'interviewerSessionReview.dimensionHeatmapDescription'
          )}
          title={t('interviewerSessionReview.dimensionHeatmapTitle')}
        >
          <div>
            <DimensionHeatmap
              ariaLabel={t('interviewerSessionReview.dimensionHeatmapAria')}
              columns={REVIEW_DIMENSION_DEFINITIONS.map(item => ({
                id: item.id,
                label: DIMENSION_LABELS[item.id],
              }))}
              rows={cards.map(card => ({
                id: card.cardId,
                label: `Q${card.order}`,
              }))}
              cells={cards.flatMap(card =>
                REVIEW_DIMENSION_DEFINITIONS.map(item => ({
                  rowId: card.cardId,
                  columnId: item.id,
                  value: card.dimensions?.[item.id] ?? 0,
                }))
              )}
              height={188}
            />
          </div>
        </SessionReportPanel>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="grid grid-cols-4 gap-1.5 lg:grid-cols-2">
          {cards.map(card => (
            <button
              aria-pressed={card.cardId === activeCard.cardId}
              className={
                card.cardId === activeCard.cardId
                  ? 'rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-2 py-1.5 text-left text-[length:var(--ui-font-size-9px)] text-[var(--ui-action)]'
                  : 'rounded-md border border-[var(--ui-border)] px-2 py-1.5 text-left text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)] hover:bg-[var(--ui-neutral-hover)]'
              }
              data-interviewer-session-card-select={card.cardId}
              key={card.cardId}
              onClick={() => onCardSelect(card.cardId)}
              type="button"
            >
              Q{card.order} · {card.questionTitle}
            </button>
          ))}
        </div>
        <article
          className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-base)] p-3"
          data-interviewer-session-active-card
        >
          <div className="flex items-center justify-between gap-2">
            <h5 className="text-sm font-medium text-[var(--ui-text-primary)]">
              Q{activeCard.order} · {activeCard.questionTitle}
            </h5>
            <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-info)]">
              {activeCard.totalScore} ·{' '}
              {t(`interviewerSessionReview.decision.${activeCard.decision}`)}
            </span>
          </div>
          <p className="mt-2 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-primary)]">
            {activeCard.summary}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {activeCard.competencySignals.map(signal => (
              <span
                className={`rounded-full px-2 py-1 text-[length:var(--ui-font-size-9px)] ${SIGNAL_STYLE[signal.signal]}`}
                data-interviewer-session-signal={signal.signal}
                key={`${activeCard.cardId}-${signal.competency}`}
              >
                {signal.competency} · {signal.evidence}
              </span>
            ))}
          </div>
          {activeCard.riskFlags.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {activeCard.riskFlags.map(risk => (
                <span
                  className="rounded-full bg-[var(--ui-status-error-surface)] px-2 py-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-error)]"
                  key={risk}
                >
                  {risk}
                </span>
              ))}
            </div>
          ) : null}
        </article>
      </div>
    </section>
  );
};
