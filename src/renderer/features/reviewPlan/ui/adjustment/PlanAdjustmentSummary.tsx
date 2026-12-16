// 展示一次计划调整的版本来源与差异摘要。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  GitCompareArrows,
  Sparkles,
} from 'lucide-react';
import type { PlanAdjustmentDisplayModel } from '../../model/reviewPlanDisplayModels';

/** 计划调整摘要参数。 */
export interface PlanAdjustmentSummaryProps {
  /** 当前计划调整的展示模型。 */
  model: PlanAdjustmentDisplayModel;
  /** 返回当前调整所属的复习计划总览。 */
  onBackToPlan: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.adjustmentSummary', {
  applied: '已自动应用',
  approvalRequired: '等待你确认',
  back: '返回计划总览',
  major: '重大调整',
  minor: '小幅调整',
  decision: '最终决策',
  evidence: '练习证据',
  proposal: 'AI 调整建议',
  validation: '规则校验',
  version: '计划版本',
});

const changeCount = (count: number) =>
  translateI18nText(
    'reviewPlan',
    'ui.legacy.adjustmentSummary.changeCount',
    '{{count}} 项变更',
    { count }
  );

const STATUS_LABEL = createI18nTextProxy(
  'reviewPlan',
  'ui.legacy.adjustmentSummary.status',
  {
    applied: '已自动应用',
    approval_required: '等待你确认',
    rejected: '已保留当前计划',
    conflict: '计划版本已经更新',
    request_timeout: '调整生成超时',
    recovering: '正在恢复调整流程',
    checkpoint_error: '调整流程需要恢复',
    error: '调整暂不可用',
  } satisfies Record<PlanAdjustmentDisplayModel['status'], string>
);

/** 展示可追溯的版本来源和用户可读差异。 */
export const PlanAdjustmentSummary = ({
  model,
  onBackToPlan,
}: PlanAdjustmentSummaryProps) => {
  const isApplied = model.status === 'applied';

  return (
    <div className="space-y-2.5" data-plan-adjustment-detail={model.planId}>
      <nav className="flex items-center justify-between gap-3 px-1">
        <button
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
          data-back-to-review-plan
          onClick={onBackToPlan}
          type="button"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          {TEXT.back}
        </button>
        <span className="truncate text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          {model.planTitle}
        </span>
      </nav>
      <section
        className="overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]"
        data-plan-adjustment-summary={model.patchId}
      >
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--ui-border)] px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[length:var(--ui-font-size-10px)]">
              <span className="inline-flex items-center gap-1 rounded border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] px-1.5 py-0.5 text-[var(--ui-status-info)]">
                {isApplied ? (
                  <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
                ) : (
                  <Sparkles aria-hidden="true" className="h-3 w-3" />
                )}
                {STATUS_LABEL[model.status]}
              </span>
              <span className="text-[var(--ui-text-subtle)]">
                {model.changeLevel === 'minor' ? TEXT.minor : TEXT.major}
              </span>
            </div>
            <h1 className="mt-2 text-base font-semibold text-[var(--ui-text-primary)]">
              {model.title}
            </h1>
            <p className="mt-1 max-w-3xl text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
              {model.summary}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            <Clock3 aria-hidden="true" className="h-3 w-3" />
            {model.createdAtLabel}
          </span>
        </header>

        <div className="grid border-b border-[var(--ui-border)] sm:grid-cols-[0.72fr_1.28fr]">
          <div className="border-b border-[var(--ui-border)] px-4 py-3 sm:border-r sm:border-b-0">
            <p className="text-[length:var(--ui-font-size-9px)] uppercase tracking-[0.14em] text-[var(--ui-text-subtle)]">
              {TEXT.version}
            </p>
            <p className="mt-2 flex items-center gap-2 text-xs font-medium text-[var(--ui-text-primary)]">
              <span>{model.baseVersionLabel}</span>
              <ArrowRight
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[var(--ui-status-info)]"
              />
              <span className="text-[var(--ui-status-info)]">
                {model.targetVersionLabel}
              </span>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-4 py-3">
            {[
              [TEXT.evidence, model.provenance.evidenceLabel],
              [TEXT.proposal, model.provenance.proposalLabel],
              [TEXT.validation, model.provenance.validationLabel],
              [TEXT.decision, model.provenance.decisionLabel],
            ].map(([label, value]) => (
              <div className="min-w-0" key={label}>
                <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                  {label}
                </p>
                <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-secondary)]">
                  {value}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="px-4 py-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ui-text-primary)]">
              <GitCompareArrows
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[var(--ui-status-info)]"
              />
              {changeCount(model.changes.length)}
            </h2>
          </div>
          <div className="space-y-1" data-plan-change-list>
            {model.changes.map(change => (
              <div
                className="grid min-w-0 gap-2 rounded-lg bg-[var(--ui-surface-raised)] px-3 py-2.5 sm:grid-cols-[minmax(7rem,0.7fr)_minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center"
                data-plan-change={change.id}
                key={change.id}
              >
                <strong className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-secondary)]">
                  {change.label}
                </strong>
                <span className="min-w-0 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                  {change.before}
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="hidden h-3.5 w-3.5 text-[var(--ui-text-subtle)] sm:block"
                />
                <span className="min-w-0 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-primary)]">
                  {change.after}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
