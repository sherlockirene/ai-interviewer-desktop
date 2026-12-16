// 单卡 ready 的 A1 五图概览与统一维度选择入口。
import { useTranslation } from 'react-i18next';
import {
  ImprovementLeverageChart,
  SCORE_TONE_CLASSES,
  ScoreRingChart,
  SignalDistributionChart,
  WeightedContributionChart,
  getScoreTone,
} from 'renderer/shared/ui/primitives/charts';
import { SingleCardChartPanel as ChartPanel } from './SingleCardChartPanel';
import { SingleCardRadarOverview } from './SingleCardRadarOverview';
import { SINGLE_CARD_OVERVIEW_TEXT as OVERVIEW_TEXT } from './singleCardOverviewText';

/** A1 概览使用的稳定维度。 */
export interface SingleCardOverviewDimension {
  id: string;
  label: string;
  /** 模型未返回该维度时为空，禁止使用 0 伪造。 */
  score?: number;
  weight: number;
}

/** 面试官模式的岗位信号分布项。 */
export interface SingleCardSignalCount {
  id: string;
  label: string;
  value: number;
  /** 信号类别的稳定语义色。 */
  color?: string;
}

/** SingleCardOverviewGrid 的展示参数。 */
export interface SingleCardOverviewGridProps {
  /** 当前模式使用的五个固定维度。 */
  dimensions: SingleCardOverviewDimension[];
  /** 五维齐全时由客户端确定性计算；任一维缺失时为空。 */
  totalScore?: number;
  /** 当前选中的稳定维度 ID。 */
  activeDimensionId: string;
  /** 任一维度入口触发的统一选择回调。 */
  onDimensionSelect: (id: string) => void;
  /** 决定模式专属图表的产品语义。 */
  mode: 'candidate' | 'interviewer';
  /** 面试官模式的定性信号计数。 */
  signalCounts?: SingleCardSignalCount[];
  /** 随当前维度切换的可执行结论。 */
  activeGuidance?: {
    /** 结论的短标签。 */
    label: string;
    /** 来自当前维度诊断的行动或追问建议。 */
    text: string;
  };
}

/** 使用四张语义不同的紧凑图表呈现单卡概览。 */
export const SingleCardOverviewGrid = ({
  dimensions,
  totalScore,
  activeDimensionId,
  onDimensionSelect,
  mode,
  signalCounts = [],
  activeGuidance,
}: SingleCardOverviewGridProps) => {
  const { t } = useTranslation('interview');
  const scoredDimensions = dimensions.filter(
    (item): item is SingleCardOverviewDimension & { score: number } =>
      typeof item.score === 'number'
  );
  return (
    <div className="space-y-2.5" data-single-card-overview>
      <div className="grid min-w-0 gap-2 md:grid-cols-[minmax(19rem,1.35fr)_minmax(15rem,1fr)]">
        <SingleCardRadarOverview
          activeDimensionId={activeDimensionId}
          activeGuidance={activeGuidance}
          dimensions={dimensions}
          mode={mode}
          onDimensionSelect={onDimensionSelect}
          totalScore={totalScore}
        />
        <ChartPanel
          description={OVERVIEW_TEXT.contributionDescription}
          title={OVERVIEW_TEXT.contributionTitle}
        >
          <WeightedContributionChart
            ariaLabel={OVERVIEW_TEXT.aria.weightedContribution}
            items={dimensions.map(item => ({
              id: item.id,
              label: item.label,
              maxValue: item.weight,
              toneValue: item.score,
              value:
                typeof item.score === 'number'
                  ? (item.score * item.weight) / 100
                  : undefined,
            }))}
            onSelect={onDimensionSelect}
            opportunityTooltipLabel={t(
              'reviewInsights.singleCard.overview.candidateOpportunityTooltip'
            )}
          />
        </ChartPanel>
        <ChartPanel
          description={OVERVIEW_TEXT.exactDescription}
          title={OVERVIEW_TEXT.exactTitle}
        >
          <ScoreRingChart
            activeItemId={activeDimensionId}
            ariaLabel={OVERVIEW_TEXT.aria.exactScore}
            items={dimensions.map(item => ({
              id: item.id,
              label: item.label,
              value: item.score,
            }))}
            onSelect={onDimensionSelect}
          />
        </ChartPanel>
      </div>
      <ChartPanel
        description={
          mode === 'candidate'
            ? OVERVIEW_TEXT.candidateModeDescription
            : OVERVIEW_TEXT.interviewerModeDescription
        }
        title={
          mode === 'candidate'
            ? OVERVIEW_TEXT.candidateModeTitle
            : OVERVIEW_TEXT.interviewerModeTitle
        }
      >
        {mode === 'candidate' ? (
          <ImprovementLeverageChart
            ariaLabel={OVERVIEW_TEXT.aria.improvementLeverage}
            items={scoredDimensions.map(item => ({
              id: item.id,
              label: item.label,
              opportunity: (item.weight * (100 - item.score)) / 100,
              score: item.score,
              scoreGap: 100 - item.score,
              weight: item.weight,
            }))}
            onSelect={onDimensionSelect}
          />
        ) : (
          <SignalDistributionChart
            ariaLabel={OVERVIEW_TEXT.aria.signalDistribution}
            items={signalCounts}
          />
        )}
      </ChartPanel>
      <div className="flex flex-wrap gap-1" role="tablist">
        {dimensions.map(item =>
          typeof item.score === 'number' ? (
            <button
              aria-selected={item.id === activeDimensionId}
              className={`rounded border px-2 py-1 text-[length:var(--ui-font-size-11px)] ${
                SCORE_TONE_CLASSES[getScoreTone(item.score)]
              } ${item.id === activeDimensionId ? 'ring-1 ring-[var(--ui-action)]' : ''}`}
              data-dimension-id={item.id}
              data-dimension-score
              key={item.id}
              onClick={() => onDimensionSelect(item.id)}
              role="tab"
              type="button"
            >
              {item.label} {item.score}
            </button>
          ) : (
            <span
              className="rounded border border-dashed border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-2 py-1 text-[length:var(--ui-font-size-11px)] text-[var(--ui-status-warning)]"
              data-dimension-missing={item.id}
              key={item.id}
            >
              {item.label}（{OVERVIEW_TEXT.dimensionMissing}）
            </span>
          )
        )}
      </div>
    </div>
  );
};
