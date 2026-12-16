// 复习计划总览的跨练习诊断。
import { createI18nTextProxy } from 'i18n/proxyText';
import { RefreshCw, Sparkles } from 'lucide-react';
import type { ReviewPlanDiagnosisDisplayModel } from '../../model/reviewPlanDisplayModels';
import {
  REVIEW_PLAN_SECTION_SURFACE,
  REVIEW_PLAN_SECTION_TITLE,
  REVIEW_PLAN_SUPPORT_SURFACE,
} from '../reviewPlanVisualStyles';
import { ReviewPlanDiagnosisCard } from './ReviewPlanDiagnosisCard';

/** 跨练习诊断参数。 */
export interface ReviewPlanDiagnosesProps {
  /** 已按重要性排序的诊断结论。 */
  diagnoses: ReviewPlanDiagnosisDisplayModel[];
  /** 用户从具体诊断证据进入卡片成长详情。 */
  onOpenCard?: (cardId: string) => void;
  /** AI 洞察的独立生命周期，不替换确定性诊断。 */
  aiStatus?: 'not_requested' | 'pending' | 'ready' | 'partial' | 'failed';
  /** 用户明确重试计划级 AI 诊断。 */
  onRetryEvaluation?: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.diagnoses', {
  description:
    '聚合练习、自评、AI 与排期证据，指出当前最值得保持或修正的行为。',
  empty: '完成练习并产生有效证据后，这里会显示跨练习诊断。',
  title: '当前诊断',
  pending: '正在生成 AI 洞察；聚合诊断和复习流程仍可正常使用。',
  partial: '模型只分析了部分证据；当前有效洞察已保留，可更换更强模型后重试。',
  failed: 'AI 洞察生成失败；聚合诊断仍然有效，可以重新生成。',
  retry: '重新生成 AI 洞察',
});

/** 并列展示不同真相源产生的可执行诊断。 */
export const ReviewPlanDiagnoses = (
  /** AI、聚合或调度器诊断。 */ {
    diagnoses,
    onOpenCard,
    aiStatus,
    onRetryEvaluation,
  }: ReviewPlanDiagnosesProps
) => {
  const canRetry = aiStatus !== 'pending' && Boolean(onRetryEvaluation);
  const gridColumnsClass =
    diagnoses.length === 2
      ? 'grid-cols-1 lg:grid-cols-2'
      : 'grid-cols-1 lg:grid-cols-3';
  return (
    <section
      className={REVIEW_PLAN_SECTION_SURFACE}
      data-overview-section="diagnoses"
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            className={`flex items-center gap-2 ${REVIEW_PLAN_SECTION_TITLE}`}
          >
            <Sparkles
              aria-hidden="true"
              className="h-4 w-4 text-[var(--ui-status-info)]"
            />
            {TEXT.title}
          </h3>
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.description}
          </p>
        </div>
        {canRetry ? (
          <button
            className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
            data-retry-plan-ai-diagnosis
            onClick={onRetryEvaluation}
            type="button"
          >
            <RefreshCw aria-hidden="true" className="h-3 w-3" />
            {TEXT.retry}
          </button>
        ) : null}
      </header>
      {aiStatus && ['pending', 'partial', 'failed'].includes(aiStatus) ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] px-3 py-2 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-secondary)]">
          <span>{TEXT[aiStatus as 'pending' | 'partial' | 'failed']}</span>
        </div>
      ) : null}
      <div
        className={`mt-3 grid items-start gap-2 ${gridColumnsClass}`}
        data-review-plan-diagnosis-grid
      >
        {diagnoses.length === 0 ? (
          <div
            className={`col-span-full ${REVIEW_PLAN_SUPPORT_SURFACE} px-4 py-8 text-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]`}
          >
            {TEXT.empty}
          </div>
        ) : null}
        {diagnoses.map(diagnosis => (
          <ReviewPlanDiagnosisCard
            diagnosis={diagnosis}
            key={diagnosis.id}
            onOpenCard={onOpenCard}
          />
        ))}
      </div>
    </section>
  );
};
