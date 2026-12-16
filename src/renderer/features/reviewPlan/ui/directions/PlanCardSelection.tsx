// 计划创建弹框内的本轮候选卡片选择区。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { Minus, Plus } from 'lucide-react';
import type { ReviewPlanCreationDraft } from 'shared/review-plan/types';
import { REVIEW_PLAN_SUPPORT_SURFACE } from '../reviewPlanVisualStyles';

/** 本轮候选卡片选择区参数。 */
export interface PlanCardSelectionProps {
  /** 用户确认前的完整创建草稿。 */
  draft: ReviewPlanCreationDraft;
  /** 用户增加或移除本轮候选卡片。 */
  onCardSelectionChange?: (cardId: string, selected: boolean) => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.cardSelection', {
  addCard: '加入',
  description: '仅列出本轮已有有效单卡复盘的卡片。',
  noSelectedCards: '至少选择 1 张本轮有效卡片。',
  removeCard: '移除',
  title: '本轮复习卡片',
});

const cardCount = (selected: number, total: number) =>
  translateI18nText(
    'reviewPlan',
    'ui.legacy.cardSelection.cardCount',
    '已选 {{selected}} / {{total}} 张本轮卡片',
    { selected, total }
  );

const questionOrder = (order: number) =>
  translateI18nText(
    'reviewPlan',
    'ui.legacy.cardSelection.questionOrder',
    '第 {{order}} 题',
    { order }
  );

/** 展示本轮候选卡片，并仅回传用户的单次选择意图。 */
export const PlanCardSelection = ({
  draft,
  onCardSelectionChange,
}: PlanCardSelectionProps) => {
  const selectedCardIds = new Set(draft.selectedCardIds);
  const hasSelectedCards = selectedCardIds.size > 0;

  return (
    <section
      className={`space-y-2 ${REVIEW_PLAN_SUPPORT_SURFACE} p-3`}
      data-plan-card-selection
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-xs font-medium text-[var(--ui-text-primary)]">
            {TEXT.title}
          </h3>
          <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.description}
          </p>
        </div>
        <span className="shrink-0 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-secondary)]">
          {cardCount(draft.selectedCardIds.length, draft.candidateCards.length)}
        </span>
      </header>
      <div className="max-h-52 space-y-1.5 overflow-y-auto custom-scrollbar minimal">
        {draft.candidateCards.map(card => {
          const selected = selectedCardIds.has(card.cardId);
          return (
            <article
              className={[
                'flex items-start gap-2 rounded-md border px-2.5 py-2 transition-colors',
                selected
                  ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)]'
                  : 'border-transparent bg-[var(--ui-surface-card)] hover:bg-[var(--ui-neutral-hover)]',
              ].join(' ')}
              data-plan-card={card.cardId}
              key={card.cardId}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-text-subtle)]">
                    {questionOrder(card.order)}
                  </span>
                  <span className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                    {card.totalScore}
                  </span>
                </div>
                <p className="mt-0.5 text-[length:var(--ui-font-size-11px)] leading-4 text-[var(--ui-text-primary)]">
                  {card.questionTitle}
                </p>
                <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
                  {card.reviewFocus}
                </p>
              </div>
              <button
                aria-pressed={selected}
                className={[
                  'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[length:var(--ui-font-size-10px)] transition-colors',
                  selected
                    ? 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]'
                    : 'bg-[var(--ui-selected-surface)] text-[var(--ui-action)] hover:bg-[var(--ui-action-hover)] hover:text-[var(--ui-action-foreground)]',
                ].join(' ')}
                data-toggle-plan-card={card.cardId}
                onClick={() => onCardSelectionChange?.(card.cardId, !selected)}
                type="button"
              >
                {selected ? (
                  <Minus aria-hidden="true" className="h-3 w-3" />
                ) : (
                  <Plus aria-hidden="true" className="h-3 w-3" />
                )}
                {selected ? TEXT.removeCard : TEXT.addCard}
              </button>
            </article>
          );
        })}
      </div>
      {!hasSelectedCards ? (
        <p
          className="text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-status-warning)]"
          data-plan-card-selection-error
        >
          {TEXT.noSelectedCards}
        </p>
      ) : null}
    </section>
  );
};
