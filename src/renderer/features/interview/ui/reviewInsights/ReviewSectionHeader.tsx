// 单题与整轮复盘评分共用的局部吸附章节标题。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { ClipboardCheck, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CandidateReviewPriority } from './CandidateReviewContext';
import type { ReviewInsightVisualStatus } from './ReviewInsightSurface';

/** 章节标题所表达的用户视角。 */
export type ReviewSectionPerspective = 'candidate' | 'interviewer';

/** 章节标题所表达的数据范围。 */
export type ReviewSectionScope = 'card' | 'session';

/** 单题标题所需的稳定定位信息。 */
export interface ReviewCardHeaderContext {
  /** 当前问题在整轮中的一基序号。 */
  order: number;
  /** 当前问题的完整文本，标题区会单行截断。 */
  questionTitle: string;
}

/** 整轮标题所需的确定性聚合数量。 */
export interface ReviewSessionHeaderContext {
  /** 本轮全部题目数量。 */
  totalCardCount: number;
  /** 实际纳入复盘或评分的题目数量。 */
  validCardCount: number;
}

/** 局部吸附章节标题的展示参数。 */
export interface ReviewSectionHeaderProps {
  /** 区分面试者复盘与面试官评分。 */
  perspective: ReviewSectionPerspective;
  /** 区分当前单题与整轮报告。 */
  scope: ReviewSectionScope;
  /** 单题的问题定位或整轮题量说明。 */
  context?: string;
  /** 单题优先级；与具体问题同排显示。 */
  priority?: CandidateReviewPriority;
  /** 标题旁的紧凑质量或进度指标。 */
  metadata?: ReactNode;
  /** 生成中、过期、不完整和失败等当前视觉状态。 */
  status?: ReviewInsightVisualStatus;
  /** 保留重新生成、取消等既有操作。 */
  action?: ReactNode;
}

const HEADER_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.sectionHeader',
  {
    candidate: {
      perspective: '面试者视角',
      card: '单题复盘',
      session: '整轮复盘报告',
    },
    interviewer: {
      perspective: '面试官视角',
      card: '单题评分',
      session: '整轮评分报告',
    },
    status: {
      empty: '暂无结果',
      error: '生成失败',
      generating: '生成中',
      partial: '结果不完整',
      stale: '结果已过期',
    },
    priority: {
      high: '高优先级',
      low: '低优先级',
      medium: '中优先级',
    },
  }
);

const COMPLETENESS_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.completeness',
  { title: '洞察完整度' }
);

const PERSPECTIVE_STYLE: Record<ReviewSectionPerspective, string> = {
  candidate: 'border-[var(--ui-series-3-border)] text-[var(--chart-3)]',
  interviewer:
    'border-[var(--ui-status-info-border)] text-[var(--ui-status-info)]',
};

/** 中文：吸顶标题与所属复盘分区同色，避免滚动内容从标题下透出。 */
const HEADER_AREA_SURFACE: Record<ReviewSectionScope, string> = {
  card: 'bg-[var(--ui-review-area-single-surface)]',
  session: 'bg-[var(--ui-review-area-session-surface)]',
};

/** 将结构化单题定位信息格式化为紧凑副标题。 */
export const formatReviewCardHeaderContext = (
  /** 当前问题的序号和标题。 */ context: ReviewCardHeaderContext | undefined
): string | undefined =>
  context
    ? translateI18nText(
        'interview',
        'reviewInsights.sectionHeader.cardContext',
        'Q{{order}} · {{questionTitle}}',
        { order: context.order, questionTitle: context.questionTitle }
      )
    : undefined;

/** 将聚合数量格式化为对应视角的整轮副标题。 */
export const formatReviewSessionHeaderContext = (
  /** 区分复盘中的“已聚合”与评分中的“纳入评分”。 */
  perspective: ReviewSectionPerspective,
  /** 当前整轮的总题数和有效题数。 */
  context: ReviewSessionHeaderContext
): string =>
  translateI18nText(
    'interview',
    perspective === 'candidate'
      ? 'reviewInsights.sectionHeader.candidateSessionContext'
      : 'reviewInsights.sectionHeader.interviewerSessionContext',
    perspective === 'candidate'
      ? 'This session has {{total}} questions · {{valid}} reviewed'
      : 'This session has {{total}} questions · {{valid}} assessed',
    { total: context.totalCardCount, valid: context.validCardCount }
  );

/** 在所属卡片滚动范围内保持当前章节身份可见。 */
export const ReviewSectionHeader = ({
  perspective,
  scope,
  context,
  priority,
  metadata,
  status,
  action,
}: ReviewSectionHeaderProps) => {
  const Icon = perspective === 'candidate' ? UserRound : ClipboardCheck;
  const statusText =
    status && status !== 'ready' ? HEADER_TEXT.status[status] : undefined;

  return (
    <header
      className={`sticky top-0 z-20 flex min-w-0 flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-md border border-transparent ${HEADER_AREA_SURFACE[scope]} px-3 py-2 shadow-none`}
      data-review-section-header
      data-review-section-perspective={perspective}
      data-review-section-scope={scope}
    >
      <div
        className={`min-w-0 flex-1 border-l-2 pl-2.5 ${PERSPECTIVE_STYLE[perspective]}`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          <span className="text-[length:var(--ui-font-size-10px)] font-medium tracking-wide">
            {HEADER_TEXT[perspective].perspective}
          </span>
          <span aria-hidden="true" className="text-[var(--ui-text-subtle)]">
            ·
          </span>
          <h3 className="truncate text-sm font-semibold text-[var(--ui-text-primary)]">
            {HEADER_TEXT[perspective][scope]}
          </h3>
          {statusText ? (
            <span className="shrink-0 rounded border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-1.5 py-0.5 text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-status-warning)]">
              {statusText}
            </span>
          ) : null}
        </div>
        {context || priority ? (
          <div
            className="review-section-context-row"
            data-review-section-context
          >
            {context ? <p title={context}>{context}</p> : null}
            {priority ? (
              <span
                className="review-section-priority"
                data-review-priority={priority}
              >
                {HEADER_TEXT.priority[priority]}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {metadata || action ? (
        <div
          className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2"
          data-review-section-tools
        >
          {metadata ? (
            <div
              className="flex shrink-0 items-center gap-2.5"
              data-review-section-completeness
            >
              {metadata}
              <span
                className="whitespace-nowrap text-xs text-[var(--ui-text-secondary)]"
                data-review-section-completeness-label
              >
                {COMPLETENESS_TEXT.title}
              </span>
            </div>
          ) : null}
          {action ? (
            <div
              className={`flex shrink-0 items-center ${metadata ? 'border-l border-[var(--ui-border)] pl-4' : ''}`}
              data-review-section-action
            >
              {action}
            </div>
          ) : null}
        </div>
      ) : null}
    </header>
  );
};
