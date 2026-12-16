// 最近一次 AI 评分的三种紧凑视图，只呈现评分档案中已有的真实值。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import {
  type ChartValueItem,
  RadarScoreChart,
  type RadarScoreItem,
  ScoreBarChart,
  ScoreGaugeChart,
} from 'renderer/shared/ui/primitives/charts';
import type { ReviewPlanCompletionDeltaDisplayModel } from '../../model/reviewPlanDisplayModels';

/** 最近一次评分卡的紧凑展示所需真实数据。 */
export interface ReviewPlanScoreBreakdownProps {
  /** AI 确定性总分。 */
  aiScore?: number;
  /** 加入复习计划时保存的真实基线分。 */
  baselineScore?: number;
  /** 当前分数相对基线的变化。 */
  scoreDelta?: number;
  /** AI 评分档案中的固定五维得分。 */
  scoreDimensions?: ReviewPlanCompletionDeltaDisplayModel['scoreDimensions'];
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.actionCenter', {
  aiScore: 'AI 评分',
  aiAria: '最近一次复习的 AI 评分',
  baseline: '入池基线',
  baselineComparison: '基线对比',
  current: '本次',
  delta: '本次变化',
  dimensionProfile: '五维评分',
  dimensionComparison: '分项对比',
  dimensionOutline: '能力轮廓',
  missing: '暂缺',
  scoreRange: '0 到 100',
  totalScore: '总分',
  unavailableDimensions: '评分维度暂缺',
});

const DIMENSION_LABELS = createI18nTextProxy(
  'interview',
  'reviewInsights.dimensions',
  {
    relevance: '切题度',
    reliability: '可靠性',
    coverage: '完整度',
    substantiation: '说服力',
    clarity: '清晰度',
  }
);

const DIMENSION_IDS: readonly ReviewDimensionId[] = [
  'relevance',
  'reliability',
  'coverage',
  'substantiation',
  'clarity',
];

const clampScore = (score: number): number => Math.max(0, Math.min(100, score));

const formatDelta = (value: number | undefined): string =>
  typeof value === 'number' ? `${value > 0 ? '+' : ''}${value}` : TEXT.missing;

const ScoreTotalPanel = ({ score }: { score?: number }) => (
  <div className="min-w-0 sm:col-span-4" data-score-panel="total">
    <ScoreGaugeChart
      ariaLabel={`${TEXT.aiAria} ${score ?? TEXT.missing} /100`}
      height={88}
      label={TEXT.totalScore}
      value={score}
    />
  </div>
);

const BaselineComparisonPanel = ({
  aiScore,
  baselineScore,
  scoreDelta,
}: Pick<
  ReviewPlanScoreBreakdownProps,
  'aiScore' | 'baselineScore' | 'scoreDelta'
>) => {
  const safeCurrent =
    typeof aiScore === 'number' ? clampScore(aiScore) : undefined;
  const safeBaseline =
    typeof baselineScore === 'number' ? clampScore(baselineScore) : undefined;
  const currentLabel = aiScore ?? TEXT.missing;
  const baselineLabel = baselineScore ?? TEXT.missing;

  return (
    <div
      aria-label={`${TEXT.aiScore}${currentLabel}，${TEXT.baseline} ${baselineLabel}，${TEXT.current} ${currentLabel}，${TEXT.delta} ${formatDelta(scoreDelta)}，${TEXT.scoreRange}`}
      className="min-w-0 sm:col-span-8"
      data-score-panel="baseline"
      data-recent-score-comparison
      role="img"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-secondary)]">
          {TEXT.baselineComparison}
        </span>
        <strong className="shrink-0 text-[length:var(--ui-font-size-10px)] tabular-nums text-[var(--ui-status-success)]">
          {TEXT.delta} {formatDelta(scoreDelta)}
        </strong>
      </div>
      <div className="relative mx-1 mt-2 h-5" data-recent-score-range>
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[var(--ui-border)]" />
        <span className="absolute left-0 top-1/2 h-1.5 w-px -translate-y-1/2 bg-[var(--ui-border)]" />
        <span className="absolute left-1/2 top-1/2 h-1.5 w-px -translate-y-1/2 bg-[var(--ui-border)]" />
        <span className="absolute right-0 top-1/2 h-1.5 w-px -translate-y-1/2 bg-[var(--ui-border)]" />
        {typeof safeBaseline === 'number' && typeof safeCurrent === 'number' ? (
          <span
            aria-hidden="true"
            className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-[var(--ui-action)] opacity-50"
            data-recent-score-connector
            style={{
              left: `${Math.min(safeBaseline, safeCurrent)}%`,
              width: `${Math.max(Math.abs(safeCurrent - safeBaseline), 0.5)}%`,
            }}
          />
        ) : null}
        {[
          {
            id: 'baseline',
            value: safeBaseline,
            label: baselineLabel,
            color: 'bg-[var(--ui-text-subtle)]',
          },
          {
            id: 'current',
            value: safeCurrent,
            label: currentLabel,
            color: 'bg-[var(--ui-action)]',
          },
        ].map(point =>
          typeof point.value === 'number' ? (
            <span
              aria-hidden="true"
              className={`absolute left-0 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--ui-surface-raised)] ${point.color}`}
              data-recent-score-point={point.id}
              key={point.id}
              style={{ left: `${point.value}%` }}
              title={`${point.id === 'baseline' ? TEXT.baseline : TEXT.current} ${point.label}`}
            />
          ) : null
        )}
      </div>
      <div className="mt-1 flex justify-between gap-2 text-[length:var(--ui-font-size-10px)] tabular-nums text-[var(--ui-text-subtle)]">
        <span className="truncate">
          {TEXT.baseline} {baselineLabel}
        </span>
        <span className="truncate text-right">
          {TEXT.current} {currentLabel}
        </span>
      </div>
    </div>
  );
};

const ScoreDimensionsPanel = ({
  dimensions,
}: {
  dimensions?: ReviewPlanCompletionDeltaDisplayModel['scoreDimensions'];
}) => {
  const dimensionById = new Map(
    (dimensions ?? []).map(item => [item.id, item])
  );
  const radarItems = DIMENSION_IDS.map<RadarScoreItem>(id => {
    const dimension = dimensionById.get(id);
    return {
      id,
      label: translateI18nText(
        'interview',
        `reviewInsights.dimensions.${id}`,
        DIMENSION_LABELS[id]
      ),
      value: dimension ? clampScore(dimension.score) : undefined,
      max: 100,
    };
  });
  const chartItems = radarItems.flatMap<ChartValueItem>(item =>
    typeof item.value === 'number'
      ? [{ id: item.id, label: item.label, value: item.value }]
      : []
  );
  const hasCompleteDimensionScores = radarItems.every(
    item => typeof item.value === 'number'
  );

  return (
    <section
      aria-label={`${TEXT.dimensionProfile}，${TEXT.scoreRange}`}
      className="min-w-0 pb-1 sm:col-span-12"
      data-score-panel="dimensions"
    >
      <p className="mb-3 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-secondary)]">
        {TEXT.dimensionProfile}
      </p>
      {chartItems.length ? (
        <div
          className="grid grid-cols-1 gap-2.5 lg:grid-cols-[0.9fr_1.1fr]"
          data-recent-score-dimension-visuals
        >
          <div className="min-w-0" data-recent-score-dimensions-chart>
            <p className="mb-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
              {TEXT.dimensionComparison}
            </p>
            <ScoreBarChart
              ariaLabel={`${TEXT.dimensionComparison}，${TEXT.scoreRange}：${chartItems.map(item => `${item.label} ${item.value}`).join('，')}`}
              height={216}
              items={chartItems}
              orientation="vertical"
            />
          </div>
          <div className="min-w-0" data-recent-score-profile-chart>
            <p className="mb-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
              {TEXT.dimensionOutline}
            </p>
            {hasCompleteDimensionScores ? (
              <RadarScoreChart
                ariaLabel={`${TEXT.dimensionOutline}：${chartItems.map(item => `${item.label} ${item.value}`).join('，')}`}
                axisLabelFontSize={11}
                compactRadius={70}
                height={216}
                items={radarItems}
                layout="compact"
                primarySeriesLabel={TEXT.dimensionOutline}
              />
            ) : (
              <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
                {TEXT.unavailableDimensions}
              </span>
            )}
          </div>
        </div>
      ) : (
        <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          {TEXT.unavailableDimensions}
        </span>
      )}
    </section>
  );
};

/** 以半圆仪表、基线双点图和五维柱图展示真实分数，不加入评分过程元数据。 */
export const ReviewPlanScoreBreakdown = ({
  aiScore,
  baselineScore,
  scoreDelta,
  scoreDimensions,
}: ReviewPlanScoreBreakdownProps) => (
  <div
    aria-label={`${TEXT.aiAria}：${baselineScore ?? TEXT.missing} → ${aiScore ?? TEXT.missing}`}
    className="mt-2 grid min-h-0 grid-cols-1 gap-x-3 gap-y-2 sm:grid-cols-12"
    data-recent-score-breakdown
  >
    <div
      className="grid min-w-0 grid-cols-1 gap-x-3 gap-y-2 border-b border-[var(--ui-border)] pb-2 sm:col-span-12 sm:grid-cols-12"
      data-score-primary-panels
    >
      <ScoreTotalPanel score={aiScore} />
      <BaselineComparisonPanel
        aiScore={aiScore}
        baselineScore={baselineScore}
        scoreDelta={scoreDelta}
      />
    </div>
    <ScoreDimensionsPanel dimensions={scoreDimensions} />
  </div>
);
