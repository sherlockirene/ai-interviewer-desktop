// 自主强化复习入口的选卡确认弹框。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { Check, Minus, Plus, Sparkles } from 'lucide-react';
import type { ReinforcementCandidate } from 'renderer/application/domain/reviewPlan/ReinforcementCandidateService';
import { Modal } from 'renderer/shared/ui/Modal/Modal';

/** 自主强化选卡弹框参数。 */
export interface ReinforcementCardSelectionDialogProps {
  /** 是否显示选卡弹框。 */
  isOpen: boolean;
  /** 当前计划内全部可练卡片，推荐项排在前面。 */
  candidates: ReinforcementCandidate[];
  /** 本次强化已选择的卡片标识。 */
  selectedCardIds: string[];
  /** 用户切换一张卡是否加入本次强化。 */
  onSelectionChange: (cardId: string, selected: boolean) => void;
  /** 用户取消本次选卡。 */
  onClose: () => void;
  /** 用户确认当前选择并进入专注复习。 */
  onConfirm: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.reinforcement', {
  title: '选择自主强化卡片',
  close: '关闭自主强化选卡',
  description:
    '系统优先推荐薄弱、未覆盖或自评存在偏差的卡片；本次练习会记录成长，但不改变正式 FSRS 到期时间。',
  recommended: '建议强化',
  manual: '可手动选择',
  add: '加入',
  remove: '移除',
  confirm: '开始强化复习',
  order: '选择顺序即本次练习顺序',
  count: '已选 {{selected}} / {{total}} 张',
  empty: '至少选择 1 张卡片。',
  aiScore: 'AI {{score}}',
});

/** 复用计划创建的紧凑选卡语言，只增加强化来源与边界说明。 */
export const ReinforcementCardSelectionDialog = ({
  isOpen,
  candidates,
  selectedCardIds,
  onSelectionChange,
  onClose,
  onConfirm,
}: ReinforcementCardSelectionDialogProps) => {
  const selected = new Set(selectedCardIds);
  return (
    <Modal
      ariaLabel={TEXT.title}
      closeLabel={TEXT.close}
      isOpen={isOpen}
      mountScope="window"
      onClose={onClose}
      size="compact"
      title={TEXT.title}
    >
      <div className="space-y-3" data-reinforcement-card-selection>
        <div className="rounded-md border border-[var(--ui-series-3-border)] bg-[var(--ui-series-3-surface)] p-3">
          <p className="flex items-center gap-2 text-xs font-medium text-[var(--chart-3)]">
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            {TEXT.title}
          </p>
          <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.description}
          </p>
        </div>
        <div className="flex items-center justify-between text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          <span>
            {translateI18nText(
              'reviewPlan',
              'ui.reinforcement.count',
              '已选 {{selected}} / {{total}} 张',
              { selected: selected.size, total: candidates.length }
            )}
          </span>
          <span>{TEXT.order}</span>
        </div>
        <div className="max-h-72 space-y-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {candidates.map(candidate => {
            const isSelected = selected.has(candidate.cardId);
            return (
              <article
                className={[
                  'flex items-start gap-2 rounded-md border px-2.5 py-2',
                  isSelected
                    ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)]'
                    : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)]',
                ].join(' ')}
                key={candidate.cardId}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[length:var(--ui-font-size-9px)]">
                    <span
                      className={
                        candidate.recommended
                          ? 'text-[var(--chart-3)]'
                          : 'text-[var(--ui-text-subtle)]'
                      }
                    >
                      {candidate.recommended ? TEXT.recommended : TEXT.manual}
                    </span>
                    {typeof candidate.latestAiScore === 'number' ? (
                      <span className="text-[var(--ui-text-subtle)]">
                        {translateI18nText(
                          'reviewPlan',
                          'ui.reinforcement.aiScore',
                          'AI {{score}}',
                          { score: candidate.latestAiScore }
                        )}
                      </span>
                    ) : null}
                    {candidate.reasons.map(reason => (
                      <span
                        className="rounded border border-[var(--ui-border)] px-1 py-0.5 text-[var(--ui-text-subtle)]"
                        key={reason}
                      >
                        {reason}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-4 text-[var(--ui-text-primary)]">
                    {candidate.title}
                  </p>
                  <p className="mt-0.5 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                    {candidate.detail}
                  </p>
                </div>
                <button
                  aria-pressed={isSelected}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)]"
                  onClick={() =>
                    onSelectionChange(candidate.cardId, !isSelected)
                  }
                  type="button"
                >
                  {isSelected ? (
                    <Minus aria-hidden="true" className="h-3 w-3" />
                  ) : (
                    <Plus aria-hidden="true" className="h-3 w-3" />
                  )}
                  {isSelected ? TEXT.remove : TEXT.add}
                </button>
              </article>
            );
          })}
        </div>
        {selected.size === 0 ? (
          <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]">
            {TEXT.empty}
          </p>
        ) : null}
        <div className="flex justify-end">
          <button
            className="inline-flex items-center gap-2 rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-4 py-2 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-action)] disabled:cursor-not-allowed disabled:opacity-40"
            disabled={selected.size === 0}
            onClick={onConfirm}
            type="button"
          >
            <Check aria-hidden="true" className="h-3.5 w-3.5" />
            {TEXT.confirm}
          </button>
        </div>
      </div>
    </Modal>
  );
};
