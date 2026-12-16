// 单卡结果常驻的洞察度与时效提示。
import { createI18nTextProxy } from 'i18n/proxyText';
import type { ReviewInsightVisualStatus } from './ReviewInsightSurface';

/** 单卡结果洞察度的展示参数。 */
export interface SingleCardResultCompletenessProps {
  /** 客户端按有效返回字段计算并限制在 0–100 的完整度。 */
  completeness: number;
  /** 决定是否附加过期说明的单卡视觉状态。 */
  status: ReviewInsightVisualStatus;
}

const COMPLETENESS_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.completeness',
  {
    high: '当前结果结构完整；若不满意，可尝试更强模型获得更深入精准的分析。',
    low: '结果存在明显缺失；建议更换更强模型获得更完整精准的结果。',
    medium:
      '结果基本完整，部分细节可能缺失；若不满意，可更换更强模型获得更完整精准的结果。',
    stale: '结果已过期，内容仍保留供参考，建议重新生成。',
    title: '洞察完整度',
  }
);

/** 在章节标题中用小环显示字段覆盖率，悬停时解释其含义。 */
export const SingleCardResultCompleteness = ({
  completeness,
  status,
}: SingleCardResultCompletenessProps) => {
  const safeCompleteness = Math.max(0, Math.min(100, completeness));
  const description =
    status === 'stale'
      ? COMPLETENESS_TEXT.stale
      : safeCompleteness >= 90
        ? COMPLETENESS_TEXT.high
        : safeCompleteness >= 70
          ? COMPLETENESS_TEXT.medium
          : COMPLETENESS_TEXT.low;

  return (
    <span
      aria-label={`${COMPLETENESS_TEXT.title} ${safeCompleteness}%`}
      className="candidate-card-ready-completeness relative inline-grid h-10 w-10 flex-none place-items-center rounded-full text-[length:var(--ui-font-size-10px)] tabular-nums text-[var(--ui-text-secondary)]"
      data-result-completeness={safeCompleteness}
      data-result-stale={status === 'stale' || undefined}
      data-result-completeness-indicator
      role="img"
      title={description}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 h-full w-full -rotate-90"
        data-completeness-ring
        viewBox="0 0 36 36"
      >
        <circle
          cx="18"
          cy="18"
          fill="none"
          r="15.5"
          stroke="var(--ui-chart-grid)"
          strokeWidth="3"
        />
        <circle
          cx="18"
          cy="18"
          fill="none"
          r="15.5"
          stroke="var(--ui-status-info)"
          strokeDasharray={`${(safeCompleteness / 100) * 97.39} 97.39`}
          strokeLinecap="round"
          strokeWidth="3"
          data-completeness-value
        />
      </svg>
      <span
        aria-hidden="true"
        className="candidate-card-ready-completeness__value relative z-10"
      >
        {safeCompleteness}%
      </span>
      <span className="sr-only">
        {COMPLETENESS_TEXT.title} {safeCompleteness}%
      </span>
    </span>
  );
};
