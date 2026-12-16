import { getScoreColor } from 'renderer/shared/ui/primitives/charts';
// 中文：实验自适应五环，只绘制传入的正式分值并复用统一评分色。
import type { ScoreRingChartProps } from 'renderer/shared/ui/primitives/charts/ScoreRingChart';

const TEXT = { missing: '缺失', maximum: '/100' };

/** 中文：非法输入与缺失一致展示，不让NaN成为有效得分或可选项。 */
const hasScore = (value?: number): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** 中文：沿用生产得分图的数据与选择接口，仅取消固定高度。 */
interface SingleCardReviewReadingFlowScoreRingProps
  extends Omit<ScoreRingChartProps, 'height'> {}

/** 中文：图形随容器缩放，不再沿用紧凑图表的固定像素半径。 */
export const SingleCardReviewReadingFlowScoreRing = ({
  activeItemId,
  ariaLabel,
  items,
  onSelect,
}: SingleCardReviewReadingFlowScoreRingProps) => {
  const active =
    items.find(item => item.id === activeItemId && hasScore(item.value)) ??
    items.find(item => hasScore(item.value));

  return (
    <div className="reading-flow-score-rings">
      <div
        className="reading-flow-score-rings__plot"
        data-reading-score-ring-plot
      >
        <svg aria-label={ariaLabel} role="img" viewBox="0 0 240 240">
          <title>{ariaLabel}</title>
          {items.map((item, index) => {
            const radius = 100 - index * 14;
            const score = item.value;
            const hasScore =
              typeof score === 'number' && Number.isFinite(score);
            const selected = item.id === active?.id;
            const percentage = hasScore ? Math.max(0, Math.min(100, score)) : 0;
            return (
              <g key={item.id}>
                <circle
                  className="reading-flow-score-rings__track"
                  cx="120"
                  cy="120"
                  fill="none"
                  pathLength="100"
                  r={radius}
                  strokeDasharray={hasScore ? undefined : '3 3'}
                />
                {hasScore ? (
                  <circle
                    className="reading-flow-score-rings__value"
                    cx="120"
                    cy="120"
                    data-reading-score-ring={item.id}
                    fill="none"
                    opacity={selected ? 1 : 0.72}
                    pathLength="100"
                    r={radius}
                    stroke={getScoreColor(score)}
                    strokeDasharray={`${percentage} 100`}
                    transform="rotate(-90 120 120)"
                  />
                ) : null}
              </g>
            );
          })}
        </svg>
        <div className="reading-flow-score-rings__center" aria-hidden="true">
          <span>{active?.label ?? TEXT.missing}</span>
          <strong
            data-reading-score-ring-value
            style={{
              color:
                active?.value !== undefined
                  ? getScoreColor(active.value)
                  : undefined,
            }}
          >
            {active?.value ?? TEXT.missing}
          </strong>
          <small>{TEXT.maximum}</small>
        </div>
      </div>
      <div className="reading-flow-score-rings__legend" data-score-ring-legend>
        {items.map(item => (
          <button
            aria-pressed={item.id === active?.id}
            data-score-ring-select={item.id}
            disabled={!hasScore(item.value)}
            key={item.id}
            onClick={() => onSelect?.(item.id)}
            type="button"
          >
            <span>
              <span
                aria-hidden="true"
                className="reading-flow-chart-swatch"
                style={{
                  background: hasScore(item.value)
                    ? getScoreColor(item.value)
                    : undefined,
                }}
              />
              {item.label}
            </span>
            <strong>{hasScore(item.value) ? item.value : TEXT.missing}</strong>
          </button>
        ))}
      </div>
    </div>
  );
};
