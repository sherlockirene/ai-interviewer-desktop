// 面试官整轮评分的跨题风险证据报告。
import { useTranslation } from 'react-i18next';
import type { InterviewerSessionReviewReadyContract } from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';
import { DimensionHeatmap } from 'renderer/shared/ui/primitives/charts';
import { SessionReportPanel } from './SessionReportPanel';

/** 风险报告组件参数。 */
export interface InterviewerSessionRiskReportProps {
  /** 当前整轮 Ready 视觉契约。 */
  review: InterviewerSessionReviewReadyContract;
  /** 实验布局把热图与风险结论作为独立卡片放入错落概览。 */
  layout?: 'standard' | 'evidence-bento';
}

const SEVERITY_VALUE = { high: 100, medium: 65, low: 35 } as const;

/** 用风险热力图和验证卡片展示风险来源与后续动作。 */
export const InterviewerSessionRiskReport = ({
  review,
  layout = 'standard',
}: InterviewerSessionRiskReportProps) => {
  const { t } = useTranslation('interview');
  const risks = review.report.narrative.riskThemes;
  const cards = review.report.cards.filter(card => card.included);
  const riskCategories = [
    {
      value: SEVERITY_VALUE.high,
      label: t('interviewerSessionReview.severity.high'),
      color: 'var(--ui-status-error)',
    },
    {
      value: SEVERITY_VALUE.medium,
      label: t('interviewerSessionReview.severity.medium'),
      color: 'var(--ui-status-warning)',
    },
    {
      value: SEVERITY_VALUE.low,
      label: t('interviewerSessionReview.severity.low'),
      color: 'var(--chart-6)',
    },
    {
      value: 0,
      label: t('interviewerSessionReview.notCited'),
      color: 'var(--ui-control-track)',
    },
  ];
  if (risks.length === 0) {
    if (layout === 'evidence-bento') {
      return (
        <>
          <SessionReportPanel
            description={t('interviewerSessionReview.riskHeatmapDescription')}
            title={t('interviewerSessionReview.riskHeatmapTitle')}
          >
            <div
              className="rounded-lg border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-4 py-8 text-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]"
              data-interviewer-session-risk-heatmap
            >
              {t('interviewerSessionReview.missingAiSection')}
            </div>
          </SessionReportPanel>
          <SessionReportPanel
            description={t('interviewerSessionReview.riskDescription')}
            title={t('interviewerSessionReview.riskTitle')}
          >
            <div data-interviewer-session-risk-conclusions>
              <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
                {t('interviewerSessionReview.missingAiSection')}
              </p>
            </div>
          </SessionReportPanel>
        </>
      );
    }
    return (
      <SessionReportPanel
        description={t('interviewerSessionReview.riskDescription')}
        title={t('interviewerSessionReview.riskTitle')}
      >
        <div
          className="rounded-lg border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-4 py-8 text-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]"
          data-interviewer-session-risks
        >
          {t('interviewerSessionReview.missingAiSection')}
        </div>
      </SessionReportPanel>
    );
  }
  const heatmapPanel = (
    <SessionReportPanel
      description={t('interviewerSessionReview.riskHeatmapDescription')}
      title={t('interviewerSessionReview.riskHeatmapTitle')}
    >
      <div data-interviewer-session-risk-heatmap>
        <div data-density-chart-visual="risk-heatmap">
          <DimensionHeatmap
            ariaLabel={t('interviewerSessionReview.riskHeatmapAria')}
            columns={risks.map(risk => ({ id: risk.id, label: risk.title }))}
            rows={cards.map(card => ({
              id: card.cardId,
              label: `Q${card.order}`,
            }))}
            cells={cards.flatMap(card =>
              risks.map(risk => ({
                rowId: card.cardId,
                columnId: risk.id,
                value: risk.evidenceCardIds.includes(card.cardId)
                  ? SEVERITY_VALUE[risk.severity]
                  : 0,
              }))
            )}
            height={216}
            valueCategories={riskCategories}
          />
        </div>
      </div>
    </SessionReportPanel>
  );
  const conclusionPanel = (
    <SessionReportPanel
      description={t('interviewerSessionReview.riskDescription')}
      title={t('interviewerSessionReview.riskTitle')}
    >
      <div data-interviewer-session-risk-conclusions>
        <div className="space-y-2">
          {risks.every(risk => risk.evidenceCardIds.length === 0) ? (
            <p className="mb-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]">
              {t('interviewerSessionReview.missingEvidenceReferences')}
            </p>
          ) : null}
          <div className="divide-y divide-[var(--ui-border)]">
            {risks.map(risk => (
              <article className="py-2.5 first:pt-0 last:pb-0" key={risk.id}>
                <div className="flex items-center justify-between gap-2">
                  <h5 className="text-xs font-medium text-[var(--ui-text-primary)]">
                    {risk.title}
                  </h5>
                  <span
                    className={
                      risk.severity === 'high'
                        ? 'text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-error)]'
                        : risk.severity === 'medium'
                          ? 'text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-warning)]'
                          : 'text-[length:var(--ui-font-size-9px)] text-[var(--chart-6)]'
                    }
                  >
                    {t(`interviewerSessionReview.severity.${risk.severity}`)}
                  </span>
                </div>
                <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-secondary)]">
                  {risk.summary}
                </p>
                <p className="mt-2 border-l-2 border-[var(--ui-status-warning-border)] pl-2 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-status-warning)]">
                  <span className="text-[var(--ui-text-subtle)]">
                    {t('interviewerSessionReview.verification')}：
                  </span>
                  {risk.verification}
                </p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </SessionReportPanel>
  );
  if (layout === 'evidence-bento') {
    return (
      <>
        {heatmapPanel}
        {conclusionPanel}
      </>
    );
  }
  return (
    <section
      className="grid gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
      data-interviewer-session-risks
    >
      {heatmapPanel}
      {conclusionPanel}
    </section>
  );
};
