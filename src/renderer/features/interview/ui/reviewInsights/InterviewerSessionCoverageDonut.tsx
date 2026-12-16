// 评分覆盖率沿用摘要统一环图，只展示有效题目占比与实际题数。
import { useTranslation } from 'react-i18next';
import type {
  ChartFallbackItem,
  ChartValueItem,
} from 'renderer/shared/ui/primitives/charts';
import { InterviewerSessionMetricDonut } from './InterviewerSessionMetricDonut';

/** 明确展示有效评分占全部题目的比例。 */
export const InterviewerSessionCoverageDonut = ({
  total,
  valid,
}: {
  /** 报告中的全部题目数。 */
  total: number;
  /** 实际纳入整轮评分的题目数。 */
  valid: number;
}) => {
  const { t } = useTranslation('interview');
  const percentage = total > 0 ? Math.round((valid / total) * 100) : 0;
  const remaining = Math.max(0, total - valid);
  const items: ChartValueItem[] = [
    {
      id: 'valid',
      label: t('interviewerSessionReview.validAssessments'),
      value: valid,
      color: 'var(--ui-status-info)',
    },
    {
      id: 'remaining',
      label: t('interviewerSessionReview.coverageRemaining'),
      value: remaining,
      color: 'var(--ui-control-track)',
    },
  ];
  const fallbackItems: ChartFallbackItem[] = [
    {
      label: t('interviewerSessionReview.coverageRate'),
      value: `${percentage}%`,
    },
    {
      label: t('interviewerSessionReview.coverageQuestionCount', {
        valid,
        total,
      }),
      value: valid,
    },
  ];

  return (
    <div data-session-coverage-donut>
      <InterviewerSessionMetricDonut
        ariaLabel={t('interviewerSessionReview.coverageRateAria')}
        centerLabel={t('interviewerSessionReview.coverageQuestionCount', {
          valid,
          total,
        })}
        centerValue={`${percentage}%`}
        fallbackItems={fallbackItems}
        items={items}
        stats={[
          {
            label: t('interviewerSessionReview.validAssessments'),
            value: valid,
            color: 'var(--ui-status-info)',
          },
          {
            label: t('interviewerSessionReview.coverageRemaining'),
            value: remaining,
            color: 'var(--ui-control-track)',
          },
        ]}
      />
    </div>
  );
};
