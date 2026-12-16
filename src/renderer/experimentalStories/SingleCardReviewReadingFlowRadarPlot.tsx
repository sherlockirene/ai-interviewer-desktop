// 中文：外围标签固定对齐五条轴，雷达半径按文字实际占位自适应。
import { useLayoutEffect, useRef, useState } from 'react';
import type { SingleCardOverviewDimension } from 'renderer/features/interview/ui/reviewInsights/SingleCardOverviewGrid';
import { SINGLE_CARD_OVERVIEW_TEXT as TEXT } from 'renderer/features/interview/ui/reviewInsights/singleCardOverviewText';
import {
  getScoreColor,
  getScoreTone,
} from 'renderer/shared/ui/primitives/charts';
import {
  type ReadingFlowRadarStyle,
  SingleCardReviewReadingFlowRadarChart,
} from './SingleCardReviewReadingFlowRadarChart';

// 中文：共享图表原始半径为36%；实验允许按轴标签安全区放大到42%。
const RADAR_BASE_RADIUS = 36;
const RADAR_MAX_RADIUS = 42;
const RADAR_AXIS_LABEL_RADIUS = 47;
const RADAR_LABEL_GAP_PX = 4;
const RADAR_CENTER_X = 50;
const RADAR_CENTER_Y = 52;

/** 中文：图形只接收正式维度、总分及统一选择回调。 */
export interface SingleCardReviewReadingFlowRadarPlotProps {
  dimensions: SingleCardOverviewDimension[];
  totalScore?: number;
  activeDimensionId: string;
  onDimensionSelect: (id: string) => void;
  radarStyle?: ReadingFlowRadarStyle;
}

/** 中文：画布随容器缩放，得分标签独立排版，指针由共享图表宿主校正。 */
export const SingleCardReviewReadingFlowRadarPlot = ({
  dimensions,
  totalScore,
  activeDimensionId,
  onDimensionSelect,
  radarStyle = 'semrush',
}: SingleCardReviewReadingFlowRadarPlotProps) => {
  const plotRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const [plotSize, setPlotSize] = useState(360);
  const [labelSizes, setLabelSizes] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const dimensionIdentity = dimensions
    .map(item => `${item.id}:${item.label}`)
    .join('|');
  const tone =
    typeof totalScore === 'number' ? getScoreTone(totalScore) : undefined;
  const labelPositions = dimensions.map((item, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / dimensions.length;
    const size = labelSizes[item.id] ?? { width: 82, height: 28 };
    const halfWidth = (size.width / plotSize) * 50;
    const halfHeight = (size.height / plotSize) * 50;
    const targetLeft =
      RADAR_CENTER_X + Math.cos(angle) * RADAR_AXIS_LABEL_RADIUS;
    const targetTop =
      RADAR_CENTER_Y + Math.sin(angle) * RADAR_AXIS_LABEL_RADIUS;
    const left = Math.max(halfWidth, Math.min(100 - halfWidth, targetLeft));
    const top = Math.max(halfHeight, Math.min(100 - halfHeight, targetTop));
    const radialLabelExtent =
      halfWidth * Math.abs(Math.cos(angle)) +
      halfHeight * Math.abs(Math.sin(angle));
    const radialCenterDistance =
      (left - RADAR_CENTER_X) * Math.cos(angle) +
      (top - RADAR_CENTER_Y) * Math.sin(angle);
    const safePlotRadius =
      radialCenterDistance -
      radialLabelExtent -
      (RADAR_LABEL_GAP_PX * 100) / plotSize;
    return {
      ...item,
      angle,
      halfWidth,
      halfHeight,
      left,
      top,
      safePlotRadius,
    };
  });
  // 中文：按最窄轴标签与绘图区边界之间的安全距离确定统一绘图半径。
  const radarRadius =
    labelPositions.length > 0
      ? Math.max(
          0,
          Math.min(
            RADAR_MAX_RADIUS,
            ...labelPositions.map(item => item.safePlotRadius)
          )
        )
      : RADAR_BASE_RADIUS;
  const radarScale = radarRadius / RADAR_BASE_RADIUS;

  useLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot) return undefined;
    const measure = () => {
      const width = Math.round(plot.getBoundingClientRect().width);
      if (width > 0) setPlotSize(width);
      const nextSizes: Record<string, { width: number; height: number }> = {};
      for (const label of labelsRef.current?.querySelectorAll<HTMLElement>(
        '[data-reading-radar-axis-select]'
      ) ?? []) {
        const bounds = label.getBoundingClientRect();
        const id = label.dataset.readingRadarAxisSelect;
        if (id && bounds.width > 0 && bounds.height > 0)
          nextSizes[id] = { width: bounds.width, height: bounds.height };
      }
      setLabelSizes(current =>
        Object.keys(nextSizes).length === Object.keys(current).length &&
        Object.entries(nextSizes).every(
          ([id, size]) =>
            current[id]?.width === size.width &&
            current[id]?.height === size.height
        )
          ? current
          : nextSizes
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(plot);
    for (const label of labelsRef.current?.querySelectorAll(
      '[data-reading-radar-axis-select]'
    ) ?? []) {
      observer.observe(label);
    }
    return () => observer.disconnect();
  }, [dimensionIdentity]);

  return (
    <div
      className="reading-flow-radar__plot"
      data-single-card-radar-plot
      data-radar-layout="square"
      data-radar-plot-radius={radarRadius.toFixed(3)}
      ref={plotRef}
    >
      <div
        className="reading-flow-radar__canvas"
        data-radar-emphasis-scale={radarScale.toFixed(4)}
        data-reading-radar-canvas
        style={{
          height: plotSize,
          top: 0,
          transform: `scale(${radarScale})`,
        }}
      >
        <SingleCardReviewReadingFlowRadarChart
          ariaLabel={TEXT.aria.radar}
          emptyMessage={TEXT.radarEmpty}
          height={plotSize}
          items={dimensions.map(item => ({
            ...item,
            max: 100,
            value: item.score,
          }))}
          radarStyle={radarStyle}
        />
      </div>
      <div
        aria-label="五项能力得分"
        className="reading-flow-radar__axis-labels"
        data-reading-radar-axis-labels
        ref={labelsRef}
      >
        {labelPositions.map(item => (
          <button
            aria-label={`${item.label} ${item.score ?? TEXT.radarDimensionMissing}`}
            aria-pressed={item.id === activeDimensionId}
            className="reading-flow-radar__axis-label"
            data-reading-radar-axis-select={item.id}
            data-label-radius={RADAR_AXIS_LABEL_RADIUS}
            data-label-placement="perimeter"
            data-score-radius={
              typeof item.score === 'number'
                ? (
                    (radarRadius * Math.max(0, Math.min(100, item.score))) /
                    100
                  ).toFixed(3)
                : '0'
            }
            key={item.id}
            onClick={() => onDimensionSelect(item.id)}
            style={{ left: `${item.left}%`, top: `${item.top}%` }}
            type="button"
          >
            <span>{item.label}</span>
            <strong
              style={{
                color:
                  typeof item.score === 'number'
                    ? getScoreColor(item.score)
                    : undefined,
              }}
            >
              {item.score ?? TEXT.radarDimensionMissing}
            </strong>
          </button>
        ))}
      </div>
      <div
        className="reading-flow-radar__center"
        data-radar-summary
        data-reading-radar-center
        style={{ left: `${RADAR_CENTER_X}%`, top: `${RADAR_CENTER_Y}%` }}
      >
        <span>{TEXT.totalScore}</span>
        <div data-total-score>
          <strong
            style={{
              color:
                typeof totalScore === 'number'
                  ? getScoreColor(totalScore)
                  : undefined,
            }}
          >
            {totalScore ?? TEXT.totalScoreMissing}
          </strong>
          <small>{TEXT.totalScoreMaximum}</small>
        </div>
        {tone ? <span>{TEXT.scoreBand[tone]}</span> : null}
      </div>
    </div>
  );
};
