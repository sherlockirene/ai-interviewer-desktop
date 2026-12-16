// 单卡五维雷达与环绕式关键指标展示。
import {
  RadarScoreChart,
  getScoreColor,
  getScoreTone,
} from 'renderer/shared/ui/primitives/charts';
import { SingleCardChartPanel as ChartPanel } from './SingleCardChartPanel';
import type { SingleCardOverviewDimension } from './SingleCardOverviewGrid';
import { SINGLE_CARD_OVERVIEW_TEXT as OVERVIEW_TEXT } from './singleCardOverviewText';

/** 单卡雷达当前维度的可执行结论。 */
export interface SingleCardRadarGuidance {
  /** 结论的短标签。 */
  label: string;
  /** 来自当前维度诊断的行动或追问建议。 */
  text: string;
}

/** SingleCardRadarOverview 的展示参数。 */
export interface SingleCardRadarOverviewProps {
  /** 当前模式使用的固定维度槽位。 */
  dimensions: SingleCardOverviewDimension[];
  /** 五维齐全时由客户端确定性计算的单卡总分。 */
  totalScore?: number;
  /** 当前选中的稳定维度 ID。 */
  activeDimensionId: string;
  /** 点击雷达轴名称时触发的统一维度选择回调。 */
  onDimensionSelect: (id: string) => void;
  /** 决定改进杠杆结论使用复盘还是评分语义。 */
  mode: 'candidate' | 'interviewer';
  /** 随当前维度切换的可执行结论。 */
  activeGuidance?: SingleCardRadarGuidance;
}

const FLOATING_CARD_CLASS =
  'absolute z-20 w-[7.75rem] rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-2.5 py-2 shadow-sm backdrop-blur-sm';

/** 放大雷达并用四个悬浮信息岛填充外围解释空间。 */
export const SingleCardRadarOverview = ({
  dimensions,
  totalScore,
  activeDimensionId,
  onDimensionSelect,
  mode,
  activeGuidance,
}: SingleCardRadarOverviewProps) => {
  const scoredDimensions = dimensions.filter(
    (item): item is SingleCardOverviewDimension & { score: number } =>
      typeof item.score === 'number'
  );
  const activeDimension =
    scoredDimensions.find(item => item.id === activeDimensionId) ??
    scoredDimensions[0];
  const contributionScore = activeDimension
    ? (activeDimension.score * activeDimension.weight) / 100
    : undefined;
  const improvementSpace = activeDimension
    ? (activeDimension.weight * (100 - activeDimension.score)) / 100
    : undefined;
  const priorityDimension = scoredDimensions.reduce<
    (SingleCardOverviewDimension & { score: number }) | undefined
  >((current, item) => {
    if (!current) return item;
    const currentOpportunity = (current.weight * (100 - current.score)) / 100;
    const nextOpportunity = (item.weight * (100 - item.score)) / 100;
    return nextOpportunity > currentOpportunity ? item : current;
  }, undefined);
  const priorityOpportunity = priorityDimension
    ? (priorityDimension.weight * (100 - priorityDimension.score)) / 100
    : undefined;
  const totalTone =
    typeof totalScore === 'number' ? getScoreTone(totalScore) : undefined;

  return (
    <ChartPanel
      className="row-span-2 flex flex-col"
      contentClassName="flex flex-1 flex-col"
      description={OVERVIEW_TEXT.radarDescription}
      title={OVERVIEW_TEXT.radarTitle}
    >
      <div
        className="relative min-h-[22rem] flex-1 overflow-hidden"
        data-single-card-radar-stage
      >
        <div
          className="absolute left-1/2 top-1/2 w-[21rem] max-w-full -translate-x-1/2 -translate-y-1/2"
          data-single-card-radar-plot
          style={{ height: 300 }}
        >
          <RadarScoreChart
            activeItemId={activeDimensionId}
            ariaLabel={OVERVIEW_TEXT.aria.radar}
            emptyMessage={OVERVIEW_TEXT.radarEmpty}
            height={300}
            items={dimensions.map(item => ({
              ...item,
              max: 100,
              value: item.score,
            }))}
            missingValueLabel={OVERVIEW_TEXT.radarDimensionMissing}
            onSelect={onDimensionSelect}
          />
        </div>

        <div
          className="pointer-events-none absolute left-1/2 top-[52%] z-10 -translate-x-1/2 -translate-y-1/2 text-center"
          data-radar-center-metric
          data-radar-summary
        >
          <span className="block text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
            {OVERVIEW_TEXT.totalScore}
          </span>
          <div
            className="mt-0.5 flex items-baseline justify-center gap-0.5"
            data-score-tone={totalTone}
            data-total-score
          >
            {typeof totalScore === 'number' ? (
              <>
                <strong
                  className="text-xl font-semibold tabular-nums"
                  style={{ color: getScoreColor(totalScore) }}
                >
                  {totalScore}
                </strong>
                <span className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                  {OVERVIEW_TEXT.totalScoreMaximum}
                </span>
              </>
            ) : (
              <strong className="text-xs font-medium text-[var(--ui-status-warning)]">
                {OVERVIEW_TEXT.totalScoreMissing}
              </strong>
            )}
          </div>
          {totalTone ? (
            <span className="mt-0.5 block text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)]">
              {OVERVIEW_TEXT.scoreBand[totalTone]}
            </span>
          ) : null}
        </div>

        <article
          className={`${FLOATING_CARD_CLASS} left-0 top-1`}
          data-radar-float="active-dimension"
        >
          <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
            {OVERVIEW_TEXT.activeDimension}
          </p>
          <div className="mt-1 flex items-end justify-between gap-2">
            <strong className="text-xs text-[var(--ui-text-primary)]">
              {activeDimension?.label ?? OVERVIEW_TEXT.radarDimensionMissing}
            </strong>
            <span
              className="text-base font-semibold tabular-nums"
              style={{
                color: activeDimension
                  ? getScoreColor(activeDimension.score)
                  : undefined,
              }}
            >
              {activeDimension?.score ?? OVERVIEW_TEXT.radarDimensionMissing}
            </span>
          </div>
        </article>

        <article
          className={`${FLOATING_CARD_CLASS} right-0 top-1`}
          data-radar-float="contribution"
        >
          <div className="flex items-center justify-between gap-2 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
            <span>{OVERVIEW_TEXT.weight}</span>
            <strong className="font-medium tabular-nums text-[var(--ui-text-primary)]">
              {activeDimension?.weight ?? 0}%
            </strong>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--ui-surface-raised)]">
            <span
              className="block h-full rounded-full transition-[width] duration-200"
              data-radar-mini-meter
              style={{
                backgroundColor: activeDimension
                  ? getScoreColor(activeDimension.score)
                  : undefined,
                width: `${activeDimension?.score ?? 0}%`,
              }}
            />
          </div>
          <p className="mt-1.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
            {OVERVIEW_TEXT.contributionScore}
            <strong className="ml-1 font-medium tabular-nums text-[var(--ui-text-primary)]">
              {typeof contributionScore === 'number'
                ? Number(contributionScore.toFixed(1))
                : OVERVIEW_TEXT.radarDimensionMissing}
            </strong>
          </p>
        </article>

        <article
          className={`${FLOATING_CARD_CLASS} bottom-1 left-0`}
          data-radar-float="opportunity"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
              {OVERVIEW_TEXT.improvementSpace}
            </p>
            <strong className="text-xs tabular-nums text-[var(--ui-status-warning)]">
              {typeof improvementSpace === 'number'
                ? Number(improvementSpace.toFixed(1))
                : OVERVIEW_TEXT.radarDimensionMissing}
            </strong>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--ui-surface-raised)]">
            <span
              className="block h-full rounded-full bg-[var(--ui-status-warning)] transition-[width] duration-200"
              data-radar-mini-meter
              style={{ width: `${100 - (activeDimension?.score ?? 100)}%` }}
            />
          </div>
          {priorityDimension ? (
            <p
              className="mt-1.5 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]"
              data-leverage-conclusion
            >
              {mode === 'candidate'
                ? OVERVIEW_TEXT.candidateLeveragePrefix
                : OVERVIEW_TEXT.interviewerLeveragePrefix}
              <strong className="mx-0.5 text-[var(--ui-text-primary)]">
                {priorityDimension.label}
              </strong>
              {mode === 'candidate'
                ? OVERVIEW_TEXT.candidateLeverageMiddle
                : OVERVIEW_TEXT.interviewerLeverageMiddle}
              <strong className="mx-0.5 tabular-nums text-[var(--ui-text-primary)]">
                {Number(priorityOpportunity?.toFixed(1))}
              </strong>
              {mode === 'candidate'
                ? OVERVIEW_TEXT.candidateLeverageSuffix
                : OVERVIEW_TEXT.interviewerLeverageSuffix}
            </p>
          ) : null}
        </article>

        <article
          className={`${FLOATING_CARD_CLASS} bottom-1 right-0`}
          data-active-guidance
          data-radar-float="guidance"
          style={{ width: 112 }}
        >
          <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
            {activeGuidance?.label ?? OVERVIEW_TEXT.guidance}
          </p>
          <p className="mt-1 select-text text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-primary)]">
            {activeGuidance?.text ?? OVERVIEW_TEXT.guidanceMissing}
          </p>
        </article>
      </div>
    </ChartPanel>
  );
};
