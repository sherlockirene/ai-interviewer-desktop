// 整轮复盘各报告区块共享的展示常量、格式化函数与图表容器。
import { createI18nTextProxy } from 'i18n/proxyText';
import type { ReactNode } from 'react';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import {
  ChartScrollRevealCardContext,
  useChartScrollRevealCard,
} from 'renderer/shared/ui/primitives/charts/ChartScrollRevealCard';
import { REVIEW_DIMENSION_COLORS } from 'renderer/shared/ui/reviewDimensionSemantics';

/** 五维业务名称映射。 */
export const CANDIDATE_SESSION_DIMENSION_LABELS: Record<
  ReviewDimensionId,
  string
> = createI18nTextProxy('interview', 'reviewInsights.dimensions', {
  relevance: '切题度',
  reliability: '可靠性',
  coverage: '完整度',
  substantiation: '说服力',
  clarity: '清晰度',
});

/** 五维逐题趋势的固定辨识色。 */
export const CANDIDATE_SESSION_TREND_COLORS: Record<ReviewDimensionId, string> =
  REVIEW_DIMENSION_COLORS;

/** 综合分档位对应的展示文案。 */
export const CANDIDATE_SESSION_SCORE_BAND_LABELS = createI18nTextProxy(
  'interview',
  'reviewInsights.candidateSession.scoreBand',
  {
    critical: '需要重点补强',
    partial: '基础可用',
    good: '表现良好',
    strong: '表现扎实',
  }
);

const CANDIDATE_SESSION_STABILITY_LABELS = createI18nTextProxy(
  'interview',
  'reviewInsights.candidateSession.stability',
  {
    stable: '较稳定',
    mild: '轻微波动',
    volatile: '波动明显',
  }
);

/** 常驻图表的紧凑标题、解释与内容容器参数。 */
export interface CandidateSessionChartPanelProps {
  /** 图表标题。 */
  title: string;
  /** 无需悬停即可理解的图表说明。 */
  description: string;
  /** 成熟图表 Primitive。 */
  children: ReactNode;
  /** 响应式布局附加样式。 */
  className?: string;
  /** 标题右侧的紧凑指标。 */
  accessory?: ReactNode;
  /** 是否把标题与说明作为图表边缘的悬浮卡片。 */
  floatingHeader?: boolean;
  /** 报告中需要跨行排布的图表身份，避免依赖子节点序号。 */
  kind?: 'trend' | 'leverage';
}

/** 保持各报告区块图表标题、说明和间距一致。 */
export const CandidateSessionChartPanel = ({
  title,
  description,
  children,
  className = '',
  accessory,
  floatingHeader = false,
  kind,
}: CandidateSessionChartPanelProps) => {
  const revealRef = useChartScrollRevealCard<HTMLElement>();

  return (
    <section
      className={[
        'min-w-0 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-3',
        floatingHeader ? 'relative' : '',
        className,
      ].join(' ')}
      data-chart-reveal-card
      data-floating-chart-panel={floatingHeader ? '' : undefined}
      data-session-report-chart
      data-session-chart-panel={kind}
      ref={revealRef}
    >
      <ChartScrollRevealCardContext.Provider value>
        {floatingHeader ? (
          <>
            <div
              className="pointer-events-none absolute left-3 top-3 z-10 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-2.5 py-1.5 shadow-[var(--ui-panel-shadow)] backdrop-blur-md"
              data-floating-chart-title
            >
              <h4 className="text-xs font-medium text-[var(--ui-text-primary)]">
                {title}
              </h4>
            </div>
            <p
              className="pointer-events-none absolute bottom-3 left-3 z-10 max-w-[62%] rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-secondary)] shadow-[var(--ui-panel-shadow)] backdrop-blur-md"
              data-chart-description
              data-floating-chart-description
            >
              {description}
            </p>
          </>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-xs font-medium text-[var(--ui-text-primary)]">
                {title}
              </h4>
              <p
                className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]"
                data-chart-description
              >
                {description}
              </p>
            </div>
            {accessory ? <div className="shrink-0">{accessory}</div> : null}
          </div>
        )}
        <div className={floatingHeader ? '' : 'mt-2'} data-review-chart-content>
          {children}
        </div>
      </ChartScrollRevealCardContext.Provider>
    </section>
  );
};

/** 把 0–1 覆盖率转成稳定百分数。 */
export const formatCandidateSessionRatio = (
  /** 原始覆盖比例。 */ ratio: number
) => `${String(Math.round(ratio * 100))}%`;

/** 把带方向的分数变化转成紧凑文本。 */
export const formatCandidateSessionChange = (
  /** 首尾有效题分差。 */ change: number
) => (change > 0 ? '+' : '') + String(change);

/** 根据总体标准差生成不夸大的稳定性标签。 */
export const getCandidateSessionStabilityLabel = (
  /** 有效单卡总分标准差。 */ volatility: number
) =>
  volatility <= 6
    ? CANDIDATE_SESSION_STABILITY_LABELS.stable
    : volatility <= 12
      ? CANDIDATE_SESSION_STABILITY_LABELS.mild
      : CANDIDATE_SESSION_STABILITY_LABELS.volatile;

/** 前后段变化视觉使用的静态颜色类。 */
export interface CandidateSessionChangeVisualTone {
  /** 方向连接线的渐变类。 */
  lineClassName: string;
  /** 连接线末端箭头的边框类。 */
  arrowClassName: string;
  /** 后半段分数的文字类。 */
  afterClassName: string;
  /** 变化值徽章的颜色类。 */
  valueClassName: string;
}

/** 根据前后段分差选择提升、下降或持平的语义颜色。 */
export const getCandidateSessionChangeVisualTone = (
  /** 后半段均分减前半段均分。 */ change: number
): CandidateSessionChangeVisualTone => {
  if (change > 0) {
    return {
      lineClassName:
        'from-[var(--ui-status-success)] to-[var(--ui-status-success)]',
      arrowClassName: 'border-[var(--ui-status-success-border)]',
      afterClassName: 'text-[var(--ui-status-success)]',
      valueClassName:
        'bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]',
    };
  }
  if (change < 0) {
    return {
      lineClassName:
        'from-[var(--ui-status-error)] to-[var(--ui-status-error)]',
      arrowClassName: 'border-[var(--ui-status-error-border)]',
      afterClassName: 'text-[var(--ui-status-error)]',
      valueClassName:
        'bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]',
    };
  }
  return {
    lineClassName: 'from-[var(--ui-border)] to-[var(--ui-border)]',
    arrowClassName: 'border-[var(--ui-border)]',
    afterClassName: 'text-[var(--ui-text-primary)]',
    valueClassName:
      'bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]',
  };
};
