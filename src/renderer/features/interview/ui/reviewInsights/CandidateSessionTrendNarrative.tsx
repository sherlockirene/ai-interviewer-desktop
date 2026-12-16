// 面试者整轮复盘的客户端确定性趋势结论与 AI 次级补充。

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CandidateSessionStatistics } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';

/** 客户端按逐题分数变化派生的稳定趋势类型。 */
type CandidateSessionTrendPattern =
  | 'unavailable'
  | 'single'
  | 'stable'
  | 'rising'
  | 'declining'
  | 'dipRecovery'
  | 'peakFallback'
  | 'fluctuating';

/** 趋势主结论渲染所需的全部确定性参数。 */
interface CandidateSessionTrendSummary {
  /** 不依赖模型文本的稳定趋势类型。 */
  pattern: CandidateSessionTrendPattern;
  /** 首道有效题分数。 */
  firstScore?: number;
  /** 末道有效题分数。 */
  lastScore?: number;
  /** 末道有效题题序。 */
  lastOrder?: number;
  /** 全轮最低分。 */
  minimumScore?: number;
  /** 全轮最高分。 */
  maximumScore?: number;
  /** 单次转折轨迹的极值题序。 */
  turningOrder?: number;
  /** 单次转折轨迹的极值分数。 */
  turningScore?: number;
  /** 末题相对首题的分差。 */
  change: number;
}

/** 根据相邻分数方向构造不受 AI 文本影响的趋势事实。 */
const buildCandidateSessionTrendSummary = (
  /** 客户端按真实题序计算的趋势点。 */ points: CandidateSessionStatistics['scoreTrend']
): CandidateSessionTrendSummary => {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return { pattern: 'unavailable', change: 0 };
  if (points.length === 1) {
    return {
      pattern: 'single',
      firstScore: first.value,
      lastScore: last.value,
      lastOrder: last.order,
      minimumScore: first.value,
      maximumScore: first.value,
      change: 0,
    };
  }

  const directions = points.slice(1).flatMap((point, index) => {
    const previous = points[index];
    if (!previous || point.value === previous.value) return [];
    return [point.value > previous.value ? 1 : -1];
  });
  const minimum = points.reduce((current, point) =>
    point.value < current.value ? point : current
  );
  const maximum = points.reduce((current, point) =>
    point.value > current.value ? point : current
  );
  const common = {
    firstScore: first.value,
    lastScore: last.value,
    lastOrder: last.order,
    minimumScore: minimum.value,
    maximumScore: maximum.value,
    change: last.value - first.value,
  };
  if (directions.length === 0) return { pattern: 'stable', ...common };
  if (directions.every(direction => direction > 0)) {
    return { pattern: 'rising', ...common };
  }
  if (directions.every(direction => direction < 0)) {
    return { pattern: 'declining', ...common };
  }

  const directionChanges = directions
    .slice(1)
    .filter((direction, index) => direction !== directions[index]).length;
  if (directionChanges === 1 && directions[0] === -1) {
    return {
      pattern: 'dipRecovery',
      turningOrder: minimum.order,
      turningScore: minimum.value,
      ...common,
    };
  }
  if (directionChanges === 1 && directions[0] === 1) {
    return {
      pattern: 'peakFallback',
      turningOrder: maximum.order,
      turningScore: maximum.value,
      ...common,
    };
  }
  return { pattern: 'fluctuating', ...common };
};

/** 确定性趋势说明组件参数。 */
export interface CandidateSessionTrendNarrativeProps {
  /** 客户端确定性计算的趋势和波动统计。 */
  statistics: Pick<
    CandidateSessionStatistics,
    'scoreTrend' | 'scoreVolatility'
  >;
  /** AI 生成的语义补充；不得覆盖客户端主结论。 */
  aiExplanation?: string;
  /** 可选的独立卡片形态，供实验布局把说明移出趋势图表卡。 */
  layout?: 'inline' | 'separate-cards';
}

/** 优先展示客户端事实，并把 AI 解释降为带边界提示的次级内容。 */
export const CandidateSessionTrendNarrative = ({
  statistics,
  aiExplanation,
  layout = 'inline',
}: CandidateSessionTrendNarrativeProps) => {
  const { t } = useTranslation('interview');
  const [isAiExpanded, setIsAiExpanded] = useState(false);
  const summary = buildCandidateSessionTrendSummary(statistics.scoreTrend);
  const deterministicText = t(
    `sessionReview.deterministicTrend.pattern.${summary.pattern}`,
    {
      first: summary.firstScore,
      last: summary.lastScore,
      lastOrder: summary.lastOrder,
      minimum: summary.minimumScore,
      maximum: summary.maximumScore,
      turningOrder: summary.turningOrder,
      turning: summary.turningScore,
      change: summary.change > 0 ? `+${summary.change}` : summary.change,
      volatility: statistics.scoreVolatility,
    }
  );

  if (layout === 'separate-cards') {
    return (
      <>
        <article
          className="min-w-0 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-3"
          data-session-deterministic-trend
        >
          <p className="text-xs font-medium text-[var(--ui-text-primary)]">
            {t('sessionReview.deterministicTrend.title')}
          </p>
          <p className="mt-2 text-xs leading-5 text-[var(--ui-text-secondary)]">
            {deterministicText}
          </p>
        </article>
        {aiExplanation?.trim() ? (
          <article
            className="min-w-0 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-3"
            data-session-ai-trend-supplement
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--ui-text-primary)]">
                  {t('sessionReview.deterministicTrend.aiTitle')}
                </p>
                <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                  {t('sessionReview.deterministicTrend.aiBoundary')}
                </p>
              </div>
              <button
                aria-controls="session-review-ai-trend-explanation"
                aria-expanded={isAiExpanded}
                className="shrink-0 rounded px-1.5 py-1 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-action)] outline-none transition-colors hover:bg-[var(--ui-neutral-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ui-action)]"
                data-session-ai-explanation-toggle
                onClick={() => setIsAiExpanded(expanded => !expanded)}
                type="button"
              >
                {isAiExpanded
                  ? t('sessionReview.deterministicTrend.collapse')
                  : t('sessionReview.deterministicTrend.expand')}
              </button>
            </div>
            <p
              className={`mt-2 text-xs leading-5 text-[var(--ui-text-secondary)] ${isAiExpanded ? '' : 'line-clamp-2'}`}
              data-collapsed={isAiExpanded ? 'false' : 'true'}
              data-session-ai-explanation-content
              id="session-review-ai-trend-explanation"
            >
              {aiExplanation}
            </p>
          </article>
        ) : null}
      </>
    );
  }

  return (
    <div className="mt-2 space-y-2">
      <div
        className="rounded-md border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] px-2.5 py-2"
        data-session-deterministic-trend
      >
        <p className="text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-status-info)]">
          {t('sessionReview.deterministicTrend.title')}
        </p>
        <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-primary)]">
          {deterministicText}
        </p>
      </div>
      {aiExplanation?.trim() ? (
        <div
          className="border-l border-[var(--ui-border)] pl-2.5"
          data-session-ai-trend-supplement
        >
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <p className="text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-text-secondary)]">
              {t('sessionReview.deterministicTrend.aiTitle')}
            </p>
            <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
              {t('sessionReview.deterministicTrend.aiBoundary')}
            </p>
          </div>
          <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
            {aiExplanation}
          </p>
        </div>
      ) : null}
    </div>
  );
};
