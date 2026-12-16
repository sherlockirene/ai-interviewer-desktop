// 中文：实验摘要环只映射给定数值与分母，提示支持鼠标和键盘。
import { type ReactNode, useId, useState } from 'react';
import './singleCardReviewMetricRings.css';

interface SingleCardReviewReadingFlowMetricRingProps {
  kind: 'score' | 'weight' | 'opportunity';
  label: string;
  value?: number;
  maximum?: number;
  valueText: string;
  denominator?: string;
  caption: ReactNode;
  description: string;
  color: string;
  contribution?: number;
}

/** 中文：比例仅用于绘图，不重新计算维度分、贡献或改进机会。 */
const ringPercentage = (value?: number, maximum?: number) => {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    typeof maximum !== 'number' ||
    !Number.isFinite(maximum) ||
    maximum <= 0
  ) {
    return undefined;
  }
  return Number(Math.min(100, Math.max(0, (value / maximum) * 100)).toFixed(3));
};

/** 中文：用评分环、占比环及双段环表达不同单位，关键单位始终可见。 */
export const SingleCardReviewReadingFlowMetricRing = ({
  kind,
  label,
  value,
  maximum,
  valueText,
  denominator,
  caption,
  description,
  color,
  contribution,
}: SingleCardReviewReadingFlowMetricRingProps) => {
  const tooltipId = useId();
  const [showDescription, setShowDescription] = useState(false);
  const percentage = ringPercentage(value, maximum);
  const contributedPercentage = ringPercentage(contribution, maximum) ?? 0;

  return (
    <div
      className={`reading-flow-metric-ring reading-flow-metric-ring--${kind}`}
      data-reading-metric={kind}
      data-ring-maximum={maximum}
      onMouseEnter={() => setShowDescription(true)}
      onMouseLeave={() => setShowDescription(false)}
    >
      <button
        aria-describedby={tooltipId}
        aria-label={`${label} ${valueText}${denominator ?? ''}`}
        className="reading-flow-metric-ring__trigger"
        onBlur={() => setShowDescription(false)}
        onClick={() => setShowDescription(true)}
        onFocus={() => setShowDescription(true)}
        onKeyDown={event => {
          if (event.key === 'Escape') setShowDescription(false);
        }}
        type="button"
      >
        <span className="reading-flow-metric-ring__graphic">
          <svg aria-hidden="true" viewBox="0 0 120 120">
            <circle
              className="reading-flow-metric-ring__track"
              cx="60"
              cy="60"
              fill="none"
              pathLength="100"
              r="49"
            />
            {contributedPercentage > 0 ? (
              <circle
                className="reading-flow-metric-ring__contribution"
                cx="60"
                cy="60"
                data-ring-contribution-segment
                fill="none"
                pathLength="100"
                r="49"
                strokeDasharray={`${contributedPercentage} 100`}
                transform="rotate(-90 60 60)"
              />
            ) : null}
            {percentage !== undefined && percentage > 0 ? (
              <circle
                className="reading-flow-metric-ring__value"
                cx="60"
                cy="60"
                data-ring-value-segment
                fill="none"
                pathLength="100"
                r="49"
                stroke={color}
                strokeDasharray={`${percentage} 100`}
                strokeDashoffset={-contributedPercentage}
                transform="rotate(-90 60 60)"
              />
            ) : null}
          </svg>
          <span className="reading-flow-metric-ring__number">
            <strong
              data-radar-active-opportunity={
                kind === 'opportunity' || undefined
              }
              data-radar-active-score={kind === 'score' || undefined}
              data-radar-active-weight={kind === 'weight' || undefined}
              style={{ color }}
            >
              {valueText}
            </strong>
            {denominator ? (
              <small data-ring-denominator>{denominator}</small>
            ) : null}
          </span>
        </span>
        <span className="reading-flow-metric-ring__label">{label}</span>
        <span className="reading-flow-metric-ring__caption">{caption}</span>
      </button>
      <div
        className="reading-flow-metric-ring__tooltip"
        hidden={!showDescription}
        id={tooltipId}
        role="tooltip"
      >
        {description}
      </div>
    </div>
  );
};
