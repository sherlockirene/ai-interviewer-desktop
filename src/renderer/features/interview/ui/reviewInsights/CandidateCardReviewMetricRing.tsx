// 单题复盘主图下方的分数、权重与提升空间环。
import { type ReactNode, useId, useState } from 'react';
import './candidateCardReviewReadingLayout.css';

interface CandidateCardReviewMetricRingProps {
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

/** 把可视比例限制在圆环范围内；缺值不伪装成 0。 */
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

/** 三种分数语义共用圆环尺寸和交互，单位始终显示在图内。 */
export const CandidateCardReviewMetricRing = ({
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
}: CandidateCardReviewMetricRingProps) => {
  const tooltipId = useId();
  const [showDescription, setShowDescription] = useState(false);
  const percentage = ringPercentage(value, maximum);
  const contributedPercentage = ringPercentage(contribution, maximum) ?? 0;

  return (
    <div
      className={`candidate-review-metric-ring candidate-review-metric-ring--${kind}`}
      data-candidate-review-metric={kind}
      data-ring-maximum={maximum}
      onMouseEnter={() => setShowDescription(true)}
      onMouseLeave={() => setShowDescription(false)}
    >
      <button
        aria-describedby={tooltipId}
        aria-label={`${label} ${valueText}${denominator ?? ''}`}
        className="candidate-review-metric-ring__trigger"
        onBlur={() => setShowDescription(false)}
        onClick={() => setShowDescription(true)}
        onFocus={() => setShowDescription(true)}
        onKeyDown={event => {
          if (event.key === 'Escape') setShowDescription(false);
        }}
        type="button"
      >
        <span className="candidate-review-metric-ring__graphic">
          <svg aria-hidden="true" viewBox="0 0 120 120">
            <circle
              className="candidate-review-metric-ring__track"
              cx="60"
              cy="60"
              fill="none"
              pathLength="100"
              r="49"
            />
            {contributedPercentage > 0 ? (
              <circle
                className="candidate-review-metric-ring__contribution"
                cx="60"
                cy="60"
                fill="none"
                pathLength="100"
                r="49"
                strokeDasharray={`${contributedPercentage} 100`}
                transform="rotate(-90 60 60)"
              />
            ) : null}
            {percentage !== undefined && percentage > 0 ? (
              <circle
                className="candidate-review-metric-ring__value"
                cx="60"
                cy="60"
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
          <span className="candidate-review-metric-ring__number">
            <strong style={{ color }}>{valueText}</strong>
            {denominator ? <small>{denominator}</small> : null}
          </span>
        </span>
        <span className="candidate-review-metric-ring__label">{label}</span>
        <span className="candidate-review-metric-ring__caption">{caption}</span>
      </button>
      <div
        className="candidate-review-metric-ring__tooltip"
        hidden={!showDescription}
        id={tooltipId}
        role="tooltip"
      >
        {description}
      </div>
    </div>
  );
};
