// Card-level actions menu for replay cards.
import { createI18nTextProxy } from 'i18n/proxyText';
import { Copy, MoreHorizontal, Sparkles, Trash2 } from 'lucide-react';
import * as React from 'react';

import {
  type ReplayCardCopyAnswer,
  buildReplayCardCopyText,
} from './cardActions';

const CARD_ACTIONS_TEXT_FALLBACK = {
  actionsLabel: '卡片操作',
  copyCard: '复制卡片',
  generateReview: '生成复盘',
  regenerateReview: '重新生成复盘',
  generateAssessment: '生成评分',
  regenerateAssessment: '重新生成评分',
  generatingReview: '生成中...',
  deleteCard: '删除卡片',
  confirmTitle: '永久删除此卡片？',
  confirmBody: '此操作无法恢复。',
  cancel: '取消',
  confirmDelete: '永久删除',
  deleting: '删除中...',
} as const;

const TEXT = createI18nTextProxy(
  'interview',
  'cardActions',
  CARD_ACTIONS_TEXT_FALLBACK
);

export interface CardActionsMenuProps {
  cardId: string;
  questionText: string;
  answer?: ReplayCardCopyAnswer | null;
  reviewStatus?: 'idle' | 'generating' | 'ready' | 'stale' | 'error';
  reviewActionKind?: 'review' | 'assessment';
  onGenerateReview?: (cardId: string, options?: { force: boolean }) => void;
  onDeleteCard: (cardId: string) => void | Promise<void>;
  /** 请求主屏幕展示删除确认框。 */
  onRequestDelete?: (input: { cardId: string; questionText: string }) => void;
}

export const CardActionsMenu = ({
  cardId,
  questionText,
  answer,
  reviewStatus = 'idle',
  reviewActionKind = 'review',
  onGenerateReview,
  onDeleteCard,
  onRequestDelete,
}: CardActionsMenuProps) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const reviewActionLabel =
    reviewStatus === 'generating'
      ? TEXT.generatingReview
      : reviewStatus === 'ready' ||
          reviewStatus === 'stale' ||
          reviewStatus === 'error'
        ? reviewActionKind === 'assessment'
          ? TEXT.regenerateAssessment
          : TEXT.regenerateReview
        : reviewActionKind === 'assessment'
          ? TEXT.generateAssessment
          : TEXT.generateReview;

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(
      buildReplayCardCopyText({ questionText, answer })
    );
    setIsOpen(false);
  };

  const handleRequestDelete = () => {
    setIsOpen(false);
    if (onRequestDelete) {
      onRequestDelete({ cardId, questionText });
      return;
    }
    void onDeleteCard(cardId);
  };

  const handleGenerateReview = () => {
    if (reviewStatus === 'generating') {
      return;
    }
    onGenerateReview?.(
      cardId,
      reviewStatus === 'ready' ||
        reviewStatus === 'stale' ||
        reviewStatus === 'error'
        ? { force: true }
        : undefined
    );
    setIsOpen(false);
  };

  React.useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !containerRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        ref={triggerRef}
        type="button"
        data-testid="card-actions-menu-trigger"
        aria-label={TEXT.actionsLabel}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(value => !value)}
        className={[
          'flex h-7 w-7 items-center justify-center rounded-md',
          'border border-[var(--ui-border)] bg-[var(--ui-surface-card)] text-[var(--ui-text-secondary)]',
          'transition-colors hover:border-[var(--ui-border)] hover:bg-[var(--ui-neutral-hover)]',
          'hover:text-[var(--ui-text-primary)] focus:outline-none focus:ring-1',
          'focus:ring-[var(--ui-action)]',
        ].join(' ')}
      >
        <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {isOpen ? (
        <div
          className={[
            'absolute right-0 top-8 z-30 w-36 overflow-hidden rounded-md',
            'border border-[var(--ui-border)] bg-[var(--ui-surface-popover)] py-1 text-xs',
            'text-[var(--ui-text-primary)] shadow-[var(--ui-panel-shadow)] backdrop-blur',
          ].join(' ')}
        >
          <button
            type="button"
            data-card-action="copy"
            onClick={() => void handleCopy()}
            className={[
              'flex w-full items-center gap-2 px-2.5 py-1.5 text-left',
              'hover:bg-[var(--ui-neutral-hover)] focus:bg-[var(--ui-surface-raised)]',
              'focus:outline-none',
            ].join(' ')}
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{TEXT.copyCard}</span>
          </button>
          <button
            type="button"
            data-card-action="generate-review"
            onClick={handleGenerateReview}
            disabled={reviewStatus === 'generating'}
            className={[
              'flex w-full items-center gap-2 px-2.5 py-1.5 text-left',
              'hover:bg-[var(--ui-neutral-hover)] focus:bg-[var(--ui-surface-raised)]',
              'focus:outline-none disabled:cursor-not-allowed disabled:opacity-60',
            ].join(' ')}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{reviewActionLabel}</span>
          </button>
          <div className="my-1 h-px bg-[var(--ui-surface-raised)]" />
          <button
            type="button"
            data-card-action="delete"
            onClick={handleRequestDelete}
            className={[
              'flex w-full items-center gap-2 px-2.5 py-1.5 text-left',
              'text-[var(--ui-status-error)] hover:bg-[var(--ui-status-error-surface)] focus:bg-[var(--ui-status-error-surface)]',
              'focus:outline-none',
            ].join(' ')}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{TEXT.deleteCard}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
};
