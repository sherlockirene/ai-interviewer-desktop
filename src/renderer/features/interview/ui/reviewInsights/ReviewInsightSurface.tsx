// 复盘与评分共用的纯展示外壳，不连接业务状态机。
import { createI18nTextProxy } from 'i18n/proxyText';
import type { ReactNode } from 'react';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import { PrimitivesStructuredInfoCard } from '../interviewContext/PrimitivesStructuredInfoCard';
import {
  ReviewSectionHeader,
  type ReviewSectionHeaderProps,
} from './ReviewSectionHeader';

/** 视觉演示使用的通用状态，不代表领域任务状态机。 */
export type ReviewInsightVisualStatus =
  | 'ready'
  | 'generating'
  | 'stale'
  | 'partial'
  | 'empty'
  | 'error';

/** 单卡部分结果的缺失类型与可选完整度。 */
export interface ReviewInsightIncompleteState {
  /** scoring 表示分值字段缺失，insight 表示诊断内容缺失。 */
  kind: 'scoring' | 'insight';
  /** 由客户端根据有效字段确定性计算的 0–100 完整度。 */
  completeness?: number;
}

/** ReviewInsightSurface 的纯展示参数。 */
export interface ReviewInsightSurfaceProps {
  /** 向用户展示的区域标题。 */
  title: string;
  /** 通用展示模型，不携带复盘或评分领域对象。 */
  displayModel: DisplayModel;
  /** 控制生成、过期、部分结果和错误的视觉状态。 */
  status: ReviewInsightVisualStatus;
  /** 标题右侧保留的既有操作插槽。 */
  headerAction?: ReactNode;
  /** 复盘或评分组件提供的章节身份与滚动定位信息。 */
  sectionHeader?: Omit<ReviewSectionHeaderProps, 'action' | 'status'>;
  /** 错误状态下显示的安全、可复制错误提示。 */
  errorMessage?: string;
  /** partial 状态下解释缺失范围与完整度。 */
  incompleteState?: ReviewInsightIncompleteState;
  /** empty 状态下解释没有可复盘回答的原因。 */
  emptyMessage?: string;
  /** 标题下方的高优先级内容，例如下一题草稿。 */
  priorityContent?: ReactNode;
  /** 评分或复盘详情前的稳定 DOM 标记。 */
  detailTestId?: string;
  /** 摘要与图表之后的证据、风险和行动内容。 */
  supportingContent?: ReactNode;
}

const STATUS_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.surface.status',
  {
    empty: '暂无可复盘回答',
    error: '生成失败',
    generating: '正在生成',
    partial: '评分不完整',
    ready: '',
    stale: '结果已过期',
  }
);

const INCOMPLETE_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.surface.incomplete',
  {
    insightAdvice: '当前模型能力较弱，建议选择能力更强的模型重新生成。',
    insightTitle: '洞察完整度',
    scoringAdvice: '仅展示可验证内容，不补造缺失分值、图表或结论。',
  }
);

/** 渲染复盘、评分和整轮界面的共用紧凑视觉骨架。 */
export const ReviewInsightSurface = ({
  title,
  displayModel,
  status,
  headerAction,
  sectionHeader,
  errorMessage,
  incompleteState,
  emptyMessage,
  priorityContent,
  detailTestId,
  supportingContent,
}: ReviewInsightSurfaceProps) => {
  const completeness = Math.max(
    0,
    Math.min(100, incompleteState?.completeness ?? 0)
  );
  const showDetail = !['empty', 'error', 'generating'].includes(status);

  return (
    <section className="min-w-0 space-y-3" data-review-insight-surface>
      {sectionHeader ? (
        <ReviewSectionHeader
          {...sectionHeader}
          action={headerAction}
          status={status}
        />
      ) : (
        <header className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-[var(--ui-text-primary)]">
            {title}
          </h3>
          {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
        </header>
      )}
      {status !== 'ready' && status !== 'empty' ? (
        <p
          className={
            status === 'error'
              ? 'text-xs text-[var(--ui-status-error)]'
              : 'text-xs text-[var(--ui-status-warning)]'
          }
          data-review-insight-status={status}
        >
          {status === 'error'
            ? (errorMessage ?? STATUS_TEXT.error)
            : status === 'partial' && incompleteState?.kind === 'insight'
              ? `${INCOMPLETE_TEXT.insightTitle} ${completeness}%`
              : STATUS_TEXT[status]}
        </p>
      ) : null}
      {status === 'partial' && incompleteState ? (
        <div
          className="rounded-md border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] p-2.5 text-xs leading-5 text-[var(--ui-text-primary)]"
          data-review-insight-completeness={
            incompleteState.kind === 'insight' ? completeness : undefined
          }
        >
          {incompleteState.kind === 'insight'
            ? INCOMPLETE_TEXT.insightAdvice
            : INCOMPLETE_TEXT.scoringAdvice}
        </div>
      ) : null}
      {status === 'empty' ? (
        <div
          className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-4 text-xs leading-5 text-[var(--ui-text-secondary)]"
          data-review-insight-empty
        >
          {emptyMessage ?? STATUS_TEXT.empty}
        </div>
      ) : null}
      {priorityContent ? (
        <div data-review-insight-priority>{priorityContent}</div>
      ) : null}
      {status === 'generating' ? (
        <div
          aria-hidden="true"
          className="grid min-h-28 grid-cols-[minmax(0,1fr)_7.5rem] gap-3"
          data-review-insight-skeleton
        >
          <div className="space-y-2 py-2">
            <div className="h-3 w-20 rounded bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
            <div className="h-3 w-full rounded bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
            <div className="h-3 w-4/5 rounded bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
          </div>
          <div className="m-auto h-24 w-24 rounded-full bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
        </div>
      ) : showDetail ? (
        <div
          data-interviewer-assessment-detail={detailTestId ? true : undefined}
        >
          <PrimitivesStructuredInfoCard
            displayModel={displayModel}
            emptyState={{ title, message: title }}
          />
        </div>
      ) : null}
      {showDetail && supportingContent ? supportingContent : null}
    </section>
  );
};
