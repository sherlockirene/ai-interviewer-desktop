// 复习计划总览中的单条聚合诊断卡。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import type { ReviewPlanDiagnosisDisplayModel } from '../../model/reviewPlanDisplayModels';
import { REVIEW_PLAN_SUPPORT_SURFACE } from '../reviewPlanVisualStyles';

/** 聚合诊断卡参数。 */
export interface ReviewPlanDiagnosisCardProps {
  /** 已完成展示聚合的诊断。 */
  diagnosis: ReviewPlanDiagnosisDisplayModel;
  /** 用户进入具体卡片成长详情。 */
  onOpenCard?: (cardId: string) => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.diagnosisCard', {
  ai: 'AI 分析（AI 诊断）',
  aggregate: '聚合计算',
  collapse: '收起',
  scheduler: 'FSRS 排期',
  user: '用户记录',
  expand: '展开其余 {{count}} 张',
  suggestedDirection: '建议方向：{{action}}',
});

const DEFAULT_VISIBLE_CARD_COUNT = 3;

const TONE_STYLE = {
  focus: 'border-l-2 border-l-[var(--ui-status-error)]',
  stable: 'border-l-2 border-l-[var(--ui-status-success)]',
  watch: 'border-l-2 border-l-[var(--ui-status-warning)]',
} as const;

/** 展示一条聚合诊断及其可核对的逐卡证据。 */
export const ReviewPlanDiagnosisCard = ({
  diagnosis,
  onOpenCard,
}: ReviewPlanDiagnosisCardProps) => {
  const [expanded, setExpanded] = useState(false);
  const relatedCards = diagnosis.relatedCards ?? [];
  const visibleCards = expanded
    ? relatedCards
    : relatedCards.slice(0, DEFAULT_VISIBLE_CARD_COUNT);
  const hiddenCount = relatedCards.length - DEFAULT_VISIBLE_CARD_COUNT;
  const expandLabel = expanded
    ? TEXT.collapse
    : translateI18nText(
        'reviewPlan',
        'ui.diagnosisCard.expand',
        '展开其余 {{count}} 张',
        { count: hiddenCount }
      );

  return (
    <article
      className={`${REVIEW_PLAN_SUPPORT_SURFACE} min-h-32 min-w-0 p-4 ${TONE_STYLE[diagnosis.tone]}`}
      data-review-plan-diagnosis={diagnosis.id}
    >
      <div className="flex items-center justify-between gap-2">
        {diagnosis.tone === 'stable' ? (
          <ShieldCheck
            aria-hidden="true"
            className="h-4 w-4 text-[var(--ui-status-success)]"
          />
        ) : diagnosis.tone === 'focus' ? (
          <CircleAlert
            aria-hidden="true"
            className="h-4 w-4 text-[var(--ui-status-error)]"
          />
        ) : (
          <ArrowUpRight
            aria-hidden="true"
            className="h-4 w-4 text-[var(--ui-status-warning)]"
          />
        )}
        <span className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
          {TEXT[diagnosis.provenance]}
        </span>
      </div>
      <h4 className="mt-2 break-words text-[length:var(--ui-font-size-11px)] font-semibold leading-4 text-[var(--ui-text-primary)] [overflow-wrap:anywhere]">
        {diagnosis.title}
      </h4>
      <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
        {diagnosis.detail}
      </p>
      {diagnosis.confidenceLabel || diagnosis.completenessLabel ? (
        <div className="mt-3 space-y-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
          {diagnosis.confidenceLabel ? (
            <p data-diagnosis-confidence>{diagnosis.confidenceLabel}</p>
          ) : null}
          {diagnosis.completenessLabel ? (
            <p data-diagnosis-completeness>{diagnosis.completenessLabel}</p>
          ) : null}
        </div>
      ) : null}
      {diagnosis.suggestedAction ? (
        <p className="mt-2 rounded-md bg-[var(--ui-status-info-surface)] px-2.5 py-2 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-status-info)]">
          {translateI18nText(
            'reviewPlan',
            'ui.diagnosisCard.suggestedDirection',
            '建议方向：{{action}}',
            { action: diagnosis.suggestedAction }
          )}
        </p>
      ) : null}
      {relatedCards.length > 0 ? (
        <div className="mt-3 space-y-1.5">
          {visibleCards.map(card => (
            <button
              className="group flex min-w-0 w-full items-center gap-2 rounded-md bg-[var(--ui-surface-card)] px-3 py-2 text-left transition-colors hover:bg-[var(--ui-selected-surface)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--ui-action)]"
              data-diagnosis-related-card={card.cardId}
              key={card.cardId}
              onClick={() => onOpenCard?.(card.cardId)}
              type="button"
            >
              <span
                className="min-w-0 flex-1 whitespace-normal break-words text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-primary)] [overflow-wrap:anywhere]"
                data-diagnosis-card-title={card.cardId}
              >
                {card.title}
              </span>
              <span className="shrink-0 rounded bg-[var(--ui-surface-raised)] px-1.5 py-0.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                {card.ratingPathLabel}
              </span>
              <ChevronRight
                aria-hidden="true"
                className="h-3 w-3 shrink-0 text-[var(--ui-text-subtle)] transition-colors group-hover:text-[var(--ui-status-info)]"
              />
            </button>
          ))}
          {hiddenCount > 0 ? (
            <button
              className="inline-flex items-center gap-1 px-1 py-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)]"
              data-expand-diagnosis-cards
              onClick={() => setExpanded(value => !value)}
              type="button"
            >
              {expanded ? (
                <ChevronUp aria-hidden="true" className="h-3 w-3" />
              ) : (
                <ChevronDown aria-hidden="true" className="h-3 w-3" />
              )}
              {expandLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
};
