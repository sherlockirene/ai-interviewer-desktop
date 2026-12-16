import { getScoreColor } from 'renderer/shared/ui/primitives/charts';
// 中文：实验贡献图扩大标记和可读文字，仍只使用正式贡献分与权重上限。
import type { WeightedContributionChartProps } from 'renderer/shared/ui/primitives/charts/WeightedContributionChart';

/** 中文：选中维度来自统一页面状态，绘图比例不替代评分计算。 */
interface SingleCardReviewReadingFlowContributionProps
  extends Omit<WeightedContributionChartProps, 'height'> {
  activeItemId: string;
}

const TEXT = { missing: '缺失', contribution: '实际贡献', maximum: '权重上限' };

/** 中文：维度名称、轨道和数值共用固定列基线，可用键盘直接选择。 */
export const SingleCardReviewReadingFlowContribution = ({
  activeItemId,
  ariaLabel,
  items,
  onSelect,
}: SingleCardReviewReadingFlowContributionProps) => (
  <fieldset aria-label={ariaLabel} className="reading-flow-contribution">
    {items.map(item => {
      const hasValue =
        typeof item.value === 'number' && Number.isFinite(item.value);
      const maximum = item.maxValue ?? item.value ?? 0;
      const value = hasValue ? Number(item.value?.toFixed(1)) : TEXT.missing;
      const percentage =
        hasValue && maximum > 0
          ? Math.min(100, Math.max(0, ((item.value ?? 0) / maximum) * 100))
          : 0;
      const description = `${item.label} · ${TEXT.contribution} ${value} · ${TEXT.maximum} ${maximum}`;
      return (
        <button
          aria-label={description}
          aria-pressed={item.id === activeItemId}
          data-reading-contribution-select={item.id}
          disabled={!hasValue}
          key={item.id}
          onClick={() => onSelect?.(item.id)}
          title={description}
          type="button"
        >
          <span>{item.label}</span>
          <span className="reading-flow-contribution__track" aria-hidden="true">
            {hasValue ? (
              <i
                style={{
                  left: `${percentage}%`,
                  background: getScoreColor(item.toneValue ?? item.value ?? 0),
                }}
              />
            ) : null}
          </span>
          <span className="reading-flow-contribution__value">
            <strong>{value}</strong>
            <small>{` / ${maximum}`}</small>
          </span>
        </button>
      );
    })}
  </fieldset>
);
