// 复习方向建议的纯展示与选择入口。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { getReviewDimensionColor } from 'renderer/shared/ui/reviewDimensionSemantics';
import type {
  ReviewDirectionSectionDisplayModel,
  ReviewPlanDisplayStatus,
} from '../../model/reviewPlanDisplayModels';
import { REVIEW_PLAN_SUPPORT_SURFACE } from '../reviewPlanVisualStyles';

/** 复习方向建议区域参数。 */
export interface ReviewDirectionSectionProps {
  /** 已完成来源映射的正常态展示模型。 */
  model: ReviewDirectionSectionDisplayModel;
  /** 用户选择某个方向时触发。 */
  onSelectDirection: (directionId: string) => void;
  /** 重新生成当前来源的方向建议。 */
  onRegenerate?: () => void;
  /** 当前来源无建议时，改从跨会话卡池寻找方向。 */
  onRequestCardPoolDirections?: () => void;
  /** 当前来源无有效方向时，基于本轮有效卡片自行创建计划。 */
  onCreateManualPlan?: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.directionSection', {
  description: '先选择值得投入的训练方向，再决定创建或加入计划。',
  emptyAction: '从卡池推荐方向',
  emptyPlaceholder: '当前没有可用方向，已完成的复盘报告仍然保留。',
  expectedOutcome: '预期改善',
  focusDimensions: '重点维度',
  loadingCount: '正在准备方向',
  manualCreate: '自行创建复习计划',
  regenerate: '重新生成方向',
  sectionTitle: '建议优先从这些方向开始',
  selectDirection: '选择这个方向',
});

const cardCount = (count: number) =>
  translateI18nText(
    'reviewPlan',
    'ui.legacy.directionSection.cardCount',
    '关联 {{count}} 张卡片',
    { count }
  );

const directionCount = (count: number) =>
  translateI18nText(
    'reviewPlan',
    'ui.legacy.directionSection.directionCount',
    '{{count}} 个可选方向',
    { count }
  );

const PRIORITY_TEXT = createI18nTextProxy(
  'reviewPlan',
  'ui.legacy.directionSection.priority',
  {
    high: '优先建议',
    low: '可选补充',
    medium: '建议改善',
  }
);

const DEFAULT_STATUS_MESSAGE = createI18nTextProxy(
  'reviewPlan',
  'ui.legacy.directionSection.statusMessage',
  {
    empty: '当前证据不足，暂时没有可推荐的复习方向。',
    error: '方向建议生成失败，整轮复盘报告不受影响。',
    loading: '正在根据有效复盘证据归纳复习方向。',
    partial: '部分方向信息缺失，可以先使用有效结果或重新生成。',
    stale: '复盘内容已经更新，请重新生成方向后再创建计划。',
  } satisfies Record<Exclude<ReviewPlanDisplayStatus, 'ready'>, string>
);

const STATUS_LABEL = createI18nTextProxy(
  'reviewPlan',
  'ui.legacy.directionSection.status',
  {
    empty: '暂无建议',
    error: '生成失败',
    loading: '生成中',
    partial: '结果不完整',
    stale: '建议已过期',
  } satisfies Record<Exclude<ReviewPlanDisplayStatus, 'ready'>, string>
);

/** 将非正常状态映射为用户可见标题和说明。 */
const getStatusPresentation = (
  /** 当前方向区块展示状态。 */ status: ReviewPlanDisplayStatus,
  /** 上游已经准备好的状态说明。 */ statusMessage?: string
) => {
  if (status === 'ready') return undefined;
  return {
    label: STATUS_LABEL[status],
    message: statusMessage ?? DEFAULT_STATUS_MESSAGE[status],
  };
};

/** 展示可执行的复习方向建议。 */
export const ReviewDirectionSection = (
  /** 正常态展示数据与交互回调。 */ {
    model,
    onSelectDirection,
    onRegenerate,
    onRequestCardPoolDirections,
    onCreateManualPlan,
  }: ReviewDirectionSectionProps
) => {
  const isLoading = model.status === 'loading';
  const canSelectDirection = ['ready', 'partial'].includes(model.status);
  const statusPresentation = getStatusPresentation(
    model.status,
    model.statusMessage
  );
  const canRegenerate = ['partial', 'stale', 'error'].includes(model.status);

  return (
    <section
      className="space-y-4 p-4"
      data-review-direction-section
      data-review-direction-status={model.status}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
            <BookOpenCheck aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--ui-text-primary)]">
              {TEXT.sectionTitle}
            </h3>
            <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-4 text-[var(--ui-text-secondary)]">
              {TEXT.description}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
            {model.sourceLabel}
          </p>
          <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {isLoading
              ? TEXT.loadingCount
              : directionCount(model.directions.length)}
          </p>
        </div>
      </header>

      {statusPresentation ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--ui-review-diagnosis-border)] bg-[var(--ui-review-diagnosis-surface)] px-3 py-2.5"
          data-review-direction-status-message
        >
          <div className="flex min-w-0 items-start gap-2">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ui-text-secondary)]"
            />
            <div className="min-w-0">
              <p className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
                {statusPresentation.label}
              </p>
              <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
                {statusPresentation.message}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canRegenerate && onRegenerate ? (
              <button
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)] transition-colors hover:bg-[var(--ui-neutral-hover)]"
                data-regenerate-directions
                onClick={onRegenerate}
                type="button"
              >
                <RefreshCw aria-hidden="true" className="h-3 w-3" />
                {TEXT.regenerate}
              </button>
            ) : null}
            {model.status === 'empty' && onRequestCardPoolDirections ? (
              <button
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)] transition-colors hover:bg-[var(--ui-neutral-hover)]"
                data-request-card-pool-directions
                onClick={onRequestCardPoolDirections}
                type="button"
              >
                <Search aria-hidden="true" className="h-3 w-3" />
                {TEXT.emptyAction}
              </button>
            ) : null}
            {model.directions.length === 0 && onCreateManualPlan ? (
              <button
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-action)] transition-colors hover:bg-[var(--ui-selected-surface)]"
                data-create-manual-review-plan
                onClick={onCreateManualPlan}
                type="button"
              >
                <Plus aria-hidden="true" className="h-3 w-3" />
                {TEXT.manualCreate}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 xl:grid-cols-3">
        {isLoading
          ? [0, 1, 2].map(index => (
              <div
                aria-hidden="true"
                className="min-h-64 space-y-3 rounded-md border border-[var(--ui-review-diagnosis-border)] bg-[var(--ui-review-diagnosis-surface)] p-3.5"
                data-review-direction-skeleton
                key={index}
              >
                <div className="h-3 w-20 rounded bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
                <div className="h-4 w-3/4 rounded bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
                <div className="h-3 w-full rounded bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
                <div className="h-14 rounded bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
                <div className="h-8 rounded bg-[var(--ui-surface-raised)] motion-safe:animate-pulse" />
              </div>
            ))
          : null}
        {!isLoading && model.directions.length === 0 ? (
          <div
            className={`col-span-full flex min-h-48 flex-col items-center justify-center ${REVIEW_PLAN_SUPPORT_SURFACE} px-4 text-center`}
          >
            <Search
              aria-hidden="true"
              className="h-5 w-5 text-[var(--ui-text-subtle)]"
            />
            <p className="mt-2 max-w-md text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-subtle)]">
              {TEXT.emptyPlaceholder}
            </p>
          </div>
        ) : null}
        {!isLoading
          ? model.directions.map(direction => (
              <article
                className={`flex min-w-0 flex-col ${REVIEW_PLAN_SUPPORT_SURFACE} p-4 ${model.status === 'stale' ? 'opacity-65' : ''}`}
                data-review-direction={direction.id}
                key={direction.id}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-info)]">
                    <Sparkles aria-hidden="true" className="h-3 w-3" />
                    {PRIORITY_TEXT[direction.priority]}
                  </span>
                  <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
                    {cardCount(direction.relatedCardCount)}
                  </span>
                </div>
                <h4 className="mt-2 text-sm font-semibold leading-5 text-[var(--ui-text-primary)]">
                  {direction.title}
                </h4>
                <p className="mt-1.5 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
                  {direction.reason}
                </p>

                <div className="mt-3 pt-1">
                  <p className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
                    {TEXT.expectedOutcome}
                  </p>
                  <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-primary)]">
                    {direction.expectedOutcome}
                  </p>
                </div>

                <div className="mt-3">
                  <p className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
                    {TEXT.focusDimensions}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {direction.focusDimensions.map(dimension => {
                      const color = getReviewDimensionColor(dimension);
                      return (
                        <span
                          className="rounded border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)]"
                          data-review-dimension={dimension}
                          key={dimension}
                          style={
                            color
                              ? {
                                  // 分类色只派生透明表面；CSS 变量不能拼接 HEX 后缀。
                                  backgroundColor: `color-mix(in srgb, ${color} 9%, var(--ui-surface-card))`,
                                  borderColor: `color-mix(in srgb, ${color} 33%, var(--ui-border))`,
                                  color,
                                }
                              : undefined
                          }
                        >
                          {dimension}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-auto pt-4" data-review-direction-action>
                  <button
                    className="inline-flex w-full items-center justify-between rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-2.5 py-2 text-left text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-action)] transition-colors hover:bg-[var(--ui-action-hover)] hover:text-[var(--ui-action-foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ui-action)]"
                    data-select-review-direction={direction.id}
                    disabled={!canSelectDirection}
                    onClick={() => onSelectDirection(direction.id)}
                    type="button"
                  >
                    {TEXT.selectDirection}
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))
          : null}
      </div>

      <div
        className="flex items-start gap-2 pt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]"
        data-review-direction-provenance
      >
        <span className="shrink-0 font-medium text-[var(--ui-text-primary)]">
          {model.provenance.label}
        </span>
        <span aria-hidden="true">·</span>
        <span>{model.provenance.explanation}</span>
      </div>
    </section>
  );
};
