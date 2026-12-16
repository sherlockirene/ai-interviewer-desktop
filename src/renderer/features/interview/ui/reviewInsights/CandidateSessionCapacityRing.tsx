const clampPercent = (value: number) => Math.min(100, Math.max(0, value));
const CAPACITY_RING_CIRCUMFERENCE = 270.18;
export const CapacityRing = ({
  value,
  denominator,
  fraction,
  color,
  ariaLabel,
  testId,
  valueTestId,
}: {
  value: string;
  denominator: string;
  fraction: number;
  color: string;
  ariaLabel: string;
  testId: string;
  valueTestId?: string;
}) => (
  <div
    aria-label={ariaLabel}
    className="session-dimension-diagnosis__capacity-ring"
    data-diagnosis-capacity-ring
    data-diagnosis-ring-kind={testId}
    data-diagnosis-ring-size="large"
    data-diagnosis-score-ring={testId === 'score' ? '' : undefined}
    data-diagnosis-weight-chart={testId === 'weight' ? '' : undefined}
    data-diagnosis-opportunity-chart={testId === 'opportunity' ? '' : undefined}
    role="img"
  >
    <svg
      aria-hidden="true"
      className="session-dimension-diagnosis__ring"
      viewBox="0 0 100 100"
    >
      <circle
        className="session-dimension-diagnosis__ring-track"
        cx="50"
        cy="50"
        r="43"
      />
      <circle
        className="session-dimension-diagnosis__ring-value"
        cx="50"
        cy="50"
        r="43"
        stroke={color}
        strokeDasharray={CAPACITY_RING_CIRCUMFERENCE}
        strokeDashoffset={
          CAPACITY_RING_CIRCUMFERENCE * (1 - clampPercent(fraction * 100) / 100)
        }
        data-diagnosis-ring-fraction={fraction}
      />
    </svg>
    <span className="session-dimension-diagnosis__ring-center">
      <strong
        data-diagnosis-ring-value={valueTestId}
        data-diagnosis-score={testId === 'score' ? '' : undefined}
        data-diagnosis-weight={testId === 'weight' ? '' : undefined}
        data-diagnosis-opportunity={testId === 'opportunity' ? '' : undefined}
        style={{ color }}
      >
        {value}
      </strong>
      <small>{denominator}</small>
    </span>
  </div>
);
