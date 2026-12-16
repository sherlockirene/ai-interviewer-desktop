import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
// 用逐条阶段条件和状态呈现最近一次复习的真实推进结果。
import { Check } from 'lucide-react';

/** 阶段条件结果。 */
export interface ReviewPlanStageCriterion {
  /** 已格式化的实际阶段条件。 */
  label: string;
  /** 最近一次确定性计算的条件结果。 */
  satisfied: boolean;
}

/** 阶段条件进度图参数。 */
export interface ReviewPlanStageImpactChartProps {
  /** 当前关联阶段标题。 */
  stageLabel?: string;
  /** 最近一次复习后的成功条件进度。 */
  progressPercent?: number;
  /** 已满足的实际成功条件数。 */
  satisfiedRuleCount?: number;
  /** 当前阶段成功条件总数。 */
  totalRuleCount?: number;
  /** 最近一次阶段评估中的逐条条件。 */
  criteria?: ReviewPlanStageCriterion[];
  /** 缺少结构化阶段信息时使用的说明。 */
  fallbackLabel: string;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.actionCenter', {
  stageProgressAria: '{{stage}} · 阶段进度 {{percent}}%',
  conditions: '阶段条件',
  criteriaSatisfied: '已满足',
  criteriaPending: '待满足',
});

/** 用阶段标题、比例和逐项状态填满宽卡，不再用单个小环撑开版面。 */
export const ReviewPlanStageImpactChart = ({
  criteria = [],
  fallbackLabel,
  progressPercent,
  satisfiedRuleCount,
  stageLabel,
  totalRuleCount,
}: ReviewPlanStageImpactChartProps) => {
  const safePercent =
    typeof progressPercent === 'number'
      ? Math.max(0, Math.min(100, progressPercent))
      : undefined;
  const hasRuleCount =
    typeof satisfiedRuleCount === 'number' &&
    typeof totalRuleCount === 'number' &&
    totalRuleCount > 0;
  const label = stageLabel || fallbackLabel;
  const countLabel = hasRuleCount
    ? `${satisfiedRuleCount}/${totalRuleCount}`
    : typeof safePercent === 'number'
      ? `${safePercent}%`
      : undefined;

  return (
    <section
      aria-label={
        typeof safePercent === 'number'
          ? translateI18nText(
              'reviewPlan',
              'ui.actionCenter.stageProgressAria',
              TEXT.stageProgressAria,
              { stage: label, percent: safePercent }
            )
          : label
      }
      className="mt-2 flex min-h-0 flex-1 flex-col justify-center gap-2"
      data-recent-stage-progress
    >
      <div className="flex min-w-0 items-center justify-between gap-3">
        <strong
          className="line-clamp-1 min-w-0 text-[length:var(--ui-font-size-12px)] font-semibold leading-4 text-[var(--ui-text-primary)]"
          data-recent-stage-progress-label
          title={label}
        >
          {label}
        </strong>
        {countLabel ? (
          <span
            className="shrink-0 text-[length:var(--ui-font-size-11px)] font-semibold tabular-nums text-[var(--ui-status-info)]"
            data-recent-stage-progress-count
          >
            {countLabel}
          </span>
        ) : null}
      </div>
      {typeof safePercent === 'number' ? (
        <div
          aria-label={translateI18nText(
            'reviewPlan',
            'ui.actionCenter.stageProgressAria',
            TEXT.stageProgressAria,
            { stage: label, percent: safePercent }
          )}
          className="h-1.5 overflow-hidden rounded-full bg-[var(--ui-border)]"
          data-recent-stage-progress-track
          role="img"
        >
          <span
            className="block h-full rounded-full bg-[var(--ui-status-info)]"
            data-stage-progress-arc
            style={{ width: `${safePercent}%` }}
          />
        </div>
      ) : null}
      {criteria.length > 0 ? (
        <ul
          aria-label={TEXT.conditions}
          className="grid grid-cols-2 gap-x-3 gap-y-1.5 lg:grid-cols-5"
          data-recent-stage-criteria
        >
          {criteria.map((criterion, index) => (
            <li
              aria-label={`${criterion.label}：${criterion.satisfied ? TEXT.criteriaSatisfied : TEXT.criteriaPending}`}
              className="flex min-w-0 items-start gap-1.5"
              data-criterion-satisfied={criterion.satisfied}
              data-recent-stage-criterion={criterion.label}
              key={`${criterion.label}-${index}`}
              title={criterion.label}
            >
              {criterion.satisfied ? (
                <Check
                  aria-hidden="true"
                  className="mt-px h-3.5 w-3.5 shrink-0 text-[var(--ui-status-success)]"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="mt-0.5 h-3 w-3 shrink-0 rounded-full border border-[var(--ui-border)]"
                />
              )}
              <span className="line-clamp-2 min-w-0 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-secondary)]">
                {criterion.label}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
};
