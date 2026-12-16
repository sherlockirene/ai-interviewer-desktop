// 最近一次正式复习的 FSRS 状态迁移和真实参数对照图。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import {
  MemoryTransitionGraphChart,
  PairedValueBarChart,
} from 'renderer/shared/ui/primitives/charts';

/** FSRS 状态变化可视化参数。 */
export interface ReviewPlanMemoryStateChartProps {
  beforeState?: string;
  afterState?: string;
  stabilityBefore?: number;
  stabilityAfter?: number;
  difficultyBefore?: number;
  difficultyAfter?: number;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.actionCenter', {
  reviewBefore: '复习前',
  reviewAfter: '复习后',
  dayUnit: '天',
  daysUnit: '天',
  difficulty: '难度',
  memory: 'FSRS 调度阶段',
  stability: '稳定性',
  difficultyShort: '难度',
  unavailable: '暂无状态变化',
  memoryStageNote: 'FSRS 调度阶段，不代表掌握度',
});

const formatValue = (value: number): string =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value);

const formatMetricValue = (value: number, unit: 'days' | 'none'): string => {
  const formattedValue = formatValue(value);
  if (unit === 'none') return formattedValue;
  const unitLabel = Math.abs(value) === 1 ? TEXT.dayUnit : TEXT.daysUnit;
  return `${formattedValue} ${unitLabel}`;
};

/** 用无权重节点连线表达分类状态迁移，不把状态伪装成数量图。 */
export const ReviewPlanMemoryTransitionChart = ({
  afterState,
  beforeState,
}: Pick<ReviewPlanMemoryStateChartProps, 'afterState' | 'beforeState'>) => {
  const ariaLabel = `${TEXT.memory}：${beforeState ?? TEXT.unavailable} → ${afterState ?? TEXT.unavailable}`;

  return (
    <div
      className="flex min-h-24 flex-1 flex-col justify-center gap-1 pt-1"
      data-recent-memory-transition
      data-memory-state-transition
    >
      {beforeState && afterState ? (
        <>
          <MemoryTransitionGraphChart
            afterLabel={TEXT.reviewAfter}
            afterState={afterState}
            ariaLabel={ariaLabel}
            beforeLabel={TEXT.reviewBefore}
            beforeState={beforeState}
            height={112}
          />
          <p className="text-center text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.memoryStageNote}
          </p>
        </>
      ) : (
        <span className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
          {TEXT.unavailable}
        </span>
      )}
    </div>
  );
};

interface MetricComparisonProps {
  id: 'stability' | 'difficulty';
  label: string;
  before: number;
  after: number;
  unit: 'days' | 'none';
}

const MetricComparison = ({
  after,
  before,
  id,
  label,
  unit,
}: MetricComparisonProps) => {
  const delta = after - before;
  const isFavorable = id === 'difficulty' ? delta < 0 : delta > 0;
  const deltaTone =
    delta === 0
      ? 'text-[var(--ui-text-subtle)]'
      : isFavorable
        ? 'text-[var(--ui-status-success)]'
        : 'text-[var(--ui-status-warning)]';
  const deltaLabel = `${delta > 0 ? '+' : ''}${formatMetricValue(delta, unit)}`;
  const ariaLabel = translateI18nText(
    'reviewPlan',
    'ui.actionCenter.memoryAria',
    '{{metric}}：复习前 {{before}}，复习后 {{after}}',
    {
      metric: label,
      before: formatMetricValue(before, unit),
      after: formatMetricValue(after, unit),
    }
  );
  const maxValue =
    id === 'difficulty'
      ? 10
      : Math.max(5, Math.ceil(Math.max(before, after) / 5) * 5);
  const afterColor =
    delta === 0
      ? 'var(--ui-status-info)'
      : isFavorable
        ? 'var(--ui-status-success)'
        : 'var(--ui-status-warning)';

  return (
    <div
      className="flex min-h-0 min-w-0 flex-col rounded-lg bg-[var(--ui-surface-raised)] px-2.5 pb-1 pt-2"
      data-recent-memory-metric={id}
    >
      <div className="flex items-center justify-between gap-1.5 text-[length:var(--ui-font-size-11px)] leading-4">
        <span className="truncate font-semibold text-[var(--ui-text-secondary)]">
          {label}
        </span>
        <span
          className={`shrink-0 font-semibold tabular-nums ${deltaTone}`}
          data-memory-delta
        >
          {deltaLabel}
        </span>
      </div>
      <div data-memory-comparison-chart={id}>
        <PairedValueBarChart
          afterColor={afterColor}
          afterLabel={TEXT.reviewAfter}
          afterValue={after}
          afterValueLabel={formatMetricValue(after, unit)}
          ariaLabel={ariaLabel}
          beforeLabel={TEXT.reviewBefore}
          beforeValue={before}
          beforeValueLabel={formatMetricValue(before, unit)}
          height={118}
          maxValue={maxValue}
        />
      </div>
    </div>
  );
};

/** 并列两个独立同单位柱图，分别比较稳定性和难度的前后变化。 */
export const ReviewPlanMemoryMetricsChart = ({
  difficultyAfter,
  difficultyBefore,
  stabilityAfter,
  stabilityBefore,
}: Pick<
  ReviewPlanMemoryStateChartProps,
  'difficultyAfter' | 'difficultyBefore' | 'stabilityAfter' | 'stabilityBefore'
>) => {
  const hasStability =
    typeof stabilityBefore === 'number' && typeof stabilityAfter === 'number';
  const hasDifficulty =
    typeof difficultyBefore === 'number' && typeof difficultyAfter === 'number';

  return (
    <div
      className="grid min-h-0 flex-1 grid-cols-2 items-stretch gap-2 pt-2"
      data-recent-memory-chart
    >
      {hasStability ? (
        <MetricComparison
          after={stabilityAfter}
          before={stabilityBefore}
          id="stability"
          label={TEXT.stability}
          unit="days"
        />
      ) : null}
      {hasDifficulty ? (
        <MetricComparison
          after={difficultyAfter}
          before={difficultyBefore}
          id="difficulty"
          label={TEXT.difficultyShort}
          unit="none"
        />
      ) : null}
      {!hasStability && !hasDifficulty ? (
        <span className="col-span-2 self-center text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
          {TEXT.memory}
        </span>
      ) : null}
    </div>
  );
};
