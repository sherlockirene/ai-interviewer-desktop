// 面试官整轮评分的五维、能力信号与录用建议决策全景。
import { createI18nTextProxy } from 'i18n/proxyText';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  InterviewerSessionCompetencyTheme,
  InterviewerSessionReviewReadyContract,
} from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import {
  DecisionDistributionChart,
  RadarScoreChart,
  SignalBalanceChart,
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

const DECISION_COLORS = {
  pass: 'var(--ui-status-success)',
  follow_up: 'var(--ui-status-warning)',
  change_topic: 'var(--ui-status-info)',
  risk: 'var(--ui-status-error)',
} as const;

/** 决策全景组件参数。 */
export interface InterviewerSessionDecisionOverviewProps {
  /** 当前整轮 Ready 视觉契约。 */
  review: InterviewerSessionReviewReadyContract;
  /** 当前联动选中的能力主题 ID。 */
  activeThemeId: string;
  /** 图表或按钮选择能力主题时的回调。 */
  onThemeSelect: (/** 稳定能力主题 ID。 */ id: string) => void;
  /** 雷达图固定高度；生产页面默认 278px。 */
  radarHeight?: number;
  /** 实验布局可将关联证据卡作为同一错落网格的一项。 */
  layout?: 'standard' | 'evidence-bento';
  /** 与概览图表组成同一网格的关联证据卡。 */
  additionalPanel?: ReactNode;
}

/** 展示不重算分数的决策全景，并让能力主题保持联动。 */
export const InterviewerSessionDecisionOverview = ({
  review,
  activeThemeId,
  onThemeSelect,
  radarHeight = 278,
  layout = 'standard',
  additionalPanel,
}: InterviewerSessionDecisionOverviewProps) => {
  const { t } = useTranslation('interview');
  const { aggregate, dimensionDistributions, narrative } = review.report;
  const radarItems = REVIEW_DIMENSION_DEFINITIONS.map(definition => ({
    id: definition.id,
    label: DIMENSION_LABELS[definition.id],
    value: aggregate.dimensionAverages[definition.id],
    max: 100,
    suffix: `${t('interviewerSessionReview.volatility')} ${dimensionDistributions[definition.id].volatility}`,
  }));
  const rangeItems = REVIEW_DIMENSION_DEFINITIONS.map(definition => ({
    id: definition.id,
    lower: dimensionDistributions[definition.id].lowerQuartile,
    upper: dimensionDistributions[definition.id].upperQuartile,
  }));
  const decisionItems = (
    ['pass', 'follow_up', 'change_topic', 'risk'] as const
  ).map(id => ({
    id,
    label: t(`interviewerSessionReview.decision.${id}`),
    color: DECISION_COLORS[id],
    value: aggregate.decisionCounts[id],
  }));

  return (
    <section
      className="grid min-w-0 gap-3 xl:grid-cols-12"
      data-density-layout={layout === 'evidence-bento' ? layout : undefined}
      data-interviewer-session-overview
    >
      <SessionReportPanel
        className="xl:col-span-5"
        description={t('interviewerSessionReview.capabilityDescription', {
          count: aggregate.validCardCount,
        })}
        title={t('interviewerSessionReview.capabilityTitle')}
      >
        <div
          data-density-chart-visual="radar"
          data-density-radar-radius={
            layout === 'evidence-bento' ? 88 : undefined
          }
        >
          <RadarScoreChart
            ariaLabel={t('interviewerSessionReview.capabilityAria')}
            centerMetric={{
              detail: t(`sessionReview.scoreBand.${aggregate.scoreBand}`),
              label: t('interviewerSessionReview.overallScore'),
              toneValue: aggregate.overallScore,
              value: aggregate.overallScore,
            }}
            compactRadius={layout === 'evidence-bento' ? 88 : 66}
            height={radarHeight}
            items={radarItems}
            layout={layout === 'evidence-bento' ? 'compact' : 'default'}
            legendPosition={
              layout === 'evidence-bento' ? 'bottom' : 'top-right'
            }
            primarySeriesLabel={t('interviewerSessionReview.sessionAverage')}
            rangeItems={rangeItems}
            rangeLabels={{
              lower: t('interviewerSessionReview.lowerQuartile'),
              upper: t('interviewerSessionReview.upperQuartile'),
            }}
          />
        </div>
      </SessionReportPanel>

      <SessionReportPanel
        className="xl:col-span-4"
        description={t('interviewerSessionReview.signalBalanceDescription')}
        title={t('interviewerSessionReview.signalBalanceTitle')}
      >
        {narrative.competencyThemes.length > 0 ? (
          <>
            <div data-density-chart-visual="signal">
              <SignalBalanceChart
                ariaLabel={t('interviewerSessionReview.signalBalanceAria')}
                height={layout === 'evidence-bento' ? 228 : 190}
                items={narrative.competencyThemes.map(theme => ({
                  id: theme.id,
                  label: theme.name,
                  supporting: theme.supportingCardIds.length,
                  concern: theme.concernCardIds.length,
                }))}
                onSelect={onThemeSelect}
              />
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {narrative.competencyThemes.map(theme => (
                <button
                  aria-pressed={theme.id === activeThemeId}
                  className={`rounded-md border px-2 py-1 text-[length:var(--ui-font-size-9px)] transition-colors ${
                    theme.id === activeThemeId
                      ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[var(--ui-action)]'
                      : 'border-[var(--ui-border)] text-[var(--ui-text-subtle)] hover:bg-[var(--ui-neutral-hover)]'
                  }`}
                  data-interviewer-competency-select={theme.id}
                  key={theme.id}
                  onClick={() => onThemeSelect(theme.id)}
                  type="button"
                >
                  {theme.name}
                </button>
              ))}
            </div>
          </>
        ) : (
          <MissingAiSection />
        )}
      </SessionReportPanel>

      {layout === 'standard' ? (
        <SessionReportPanel
          className="xl:col-span-3"
          description={t(
            'interviewerSessionReview.decisionDistributionDescription'
          )}
          title={t('interviewerSessionReview.decisionDistribution')}
        >
          <div data-interviewer-session-decision-distribution>
            <div data-density-chart-visual="decision">
              <DecisionDistributionChart
                ariaLabel={t(
                  'interviewerSessionReview.decisionDistributionAria'
                )}
                height={216}
                items={decisionItems}
              />
            </div>
          </div>
        </SessionReportPanel>
      ) : null}
      {additionalPanel}
    </section>
  );
};

/** 返回当前主题；缺失时由调用者使用第一项降级。 */
export const findInterviewerSessionTheme = (
  /** 可用主题列表。 */ themes: InterviewerSessionCompetencyTheme[],
  /** 当前稳定主题 ID。 */ activeThemeId: string
) => themes.find(theme => theme.id === activeThemeId) ?? themes[0];

/** 在固定报告布局内说明当前 AI 区块缺失。 */
const MissingAiSection = () => {
  const { t } = useTranslation('interview');
  return (
    <div className="flex min-h-[190px] items-center justify-center rounded-lg border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-4 text-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
      {t('interviewerSessionReview.missingAiSection')}
    </div>
  );
};
