// 风险严重度数量环图复用整轮摘要统一视觉规格。
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { InterviewerSessionRiskTheme } from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';
import type { ChartValueItem } from 'renderer/shared/ui/primitives/charts';
import { InterviewerSessionMetricDonut } from './InterviewerSessionMetricDonut';

const SEVERITIES = [
  { id: 'high', color: 'var(--ui-status-error)' },
  { id: 'medium', color: 'var(--ui-status-warning)' },
  { id: 'low', color: 'var(--ui-status-info)' },
] as const;

/** 展示风险主题在高、中、低严重度中的实际数量。 */
export const InterviewerSessionRiskSeverityDonut = ({
  ariaLabel,
  themes,
}: {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 来自 AI 叙述且已校验证据引用的风险主题。 */
  themes: InterviewerSessionRiskTheme[];
}) => {
  const { t } = useTranslation('interview');
  const items = React.useMemo<ChartValueItem[]>(
    () =>
      SEVERITIES.map(severity => ({
        id: severity.id,
        label: t(`interviewerSessionReview.severity.${severity.id}`),
        value: themes.filter(theme => theme.severity === severity.id).length,
        color: severity.color,
      })),
    [t, themes]
  );
  const total = themes.length;

  return (
    <InterviewerSessionMetricDonut
      ariaLabel={ariaLabel}
      centerLabel={t('interviewerSessionReview.riskThemeCount')}
      centerValue={`${total}`}
      fallbackItems={items.map(({ label, value }) => ({ label, value }))}
      items={items}
      stats={items.map(item => ({
        label: item.label,
        value: item.value,
        color: item.color,
      }))}
    />
  );
};
