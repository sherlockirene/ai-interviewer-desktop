// ReplayConfirmationDialog renders replay confirmations through the shared global modal.

import { createI18nTextProxy } from 'i18n/proxyText';
import { AlertTriangle, Sparkles } from 'lucide-react';
import * as React from 'react';
import type { ReplayConfirmationDialogState } from 'renderer/features/replay/model/replayConfirmationDialog';
import { Modal } from 'renderer/shared/ui/Modal/Modal';

export type { ReplayConfirmationDialogState } from 'renderer/features/replay/model/replayConfirmationDialog';

export interface ReplayConfirmationDialogProps {
  /** 当前待确认事项；为空时不渲染。 */
  dialog: ReplayConfirmationDialogState | null;
  /** 关闭当前全局确认框。 */
  onClose: () => void;
  /** 确认先补齐缺失单卡结果。 */
  onCompleteMissing: (cardIds: string[]) => void;
  /** 确认仅基于已有单卡结果生成整轮结论。 */
  onGenerateDirectly: () => void;
  /** 确认删除指定卡片。 */
  onConfirmDelete: (cardId: string) => void;
}

const TEXT = createI18nTextProxy('interview', 'replayConfirmation', {
  close: '关闭',
  cancel: '取消',
  coverageIntervieweeTitle: '生成整轮复盘',
  coverageInterviewerTitle: '生成整轮评分',
  coverageDetail:
    '待补齐单卡结果 {missing} 张，另有 {text} 处文本缺口；直接生成可能影响准确性。',
  totalLabel: '总计',
  readyLabel: '已完成',
  missingLabel: '待补齐',
  missingQuestionLabel: '缺问题',
  missingAnswerLabel: '缺回答',
  audioBackedLabel: '有音频',
  unavailableAudioLabel: '无音频',
  completeMissing: '补齐后生成',
  generateDirectly: '直接生成',
  deleteTitle: '永久删除这张卡片？',
  deleteSummary:
    '将同时删除历次回答、音频、AI 复盘和记忆状态，删除后无法恢复。',
  questionLabel: '问题',
  deleteConfirm: '永久删除',
});

export const ReplayConfirmationDialog = ({
  dialog,
  onClose,
  onCompleteMissing,
  onGenerateDirectly,
  onConfirmDelete,
}: ReplayConfirmationDialogProps) => {
  const deleteConfirmPendingRef = React.useRef(false);
  const [isDeleteConfirmPending, setIsDeleteConfirmPending] =
    React.useState(false);

  React.useEffect(() => {
    deleteConfirmPendingRef.current = false;
    setIsDeleteConfirmPending(false);
  }, [dialog?.kind, dialog?.kind === 'delete_card' ? dialog.cardId : null]);

  if (!dialog) {
    return null;
  }

  const isCoverage = dialog.kind === 'session_review_coverage';
  const title = isCoverage
    ? dialog.mode === 'interviewer'
      ? TEXT.coverageInterviewerTitle
      : TEXT.coverageIntervieweeTitle
    : TEXT.deleteTitle;
  const detail = isCoverage
    ? TEXT.coverageDetail
        .replace('{missing}', String(dialog.missingCount))
        .replace(
          '{text}',
          String(
            dialog.missingQuestionTextCount +
              dialog.missingCandidateAnswerTextCount
          )
        )
    : TEXT.deleteSummary;
  const HeaderIcon = isCoverage ? Sparkles : AlertTriangle;
  const headerIconClass = isCoverage
    ? 'bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]'
    : 'bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]';
  const handleConfirmDelete = () => {
    if (dialog.kind !== 'delete_card' || deleteConfirmPendingRef.current) {
      return;
    }
    deleteConfirmPendingRef.current = true;
    setIsDeleteConfirmPending(true);
    onConfirmDelete(dialog.cardId);
  };

  return (
    <Modal
      isOpen
      title={title}
      ariaLabel={title}
      closeLabel={TEXT.close}
      testId="replay-confirmation-dialog"
      size="compact"
      appearance="native-utility"
      showHeader={false}
      onClose={onClose}
    >
      <div className="min-w-0 text-xs text-[var(--ui-text-primary)]">
        <header className="flex items-start gap-3">
          <span
            className={[
              'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full',
              headerIconClass,
            ].join(' ')}
          >
            <HeaderIcon size={15} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="select-text break-words text-base font-semibold text-[var(--ui-text-primary)]">
              {title}
            </h2>
            <p className="mt-1 select-text break-words text-xs leading-5 text-[var(--ui-text-subtle)]">
              {detail}
            </p>
          </div>
        </header>

        {isCoverage ? (
          <>
            <div className="mt-5 flex items-center gap-5 rounded-lg bg-[var(--ui-surface-base)] px-4 py-3 ring-1 ring-[var(--ui-border)]">
              {[
                [TEXT.totalLabel, dialog.totalCount],
                [TEXT.readyLabel, dialog.readyCount],
                [TEXT.missingLabel, dialog.missingCount],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0 flex-1">
                  <p className="select-text text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
                    {label}
                  </p>
                  <p className="mt-1 select-text text-sm font-semibold text-[var(--ui-text-primary)]">
                    {value}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-4 gap-3 rounded-lg bg-[var(--ui-surface-base)] px-4 py-3 ring-1 ring-[var(--ui-border)]">
              {[
                [TEXT.missingQuestionLabel, dialog.missingQuestionTextCount],
                [
                  TEXT.missingAnswerLabel,
                  dialog.missingCandidateAnswerTextCount,
                ],
                [TEXT.audioBackedLabel, dialog.audioBackedTextFieldCount],
                [TEXT.unavailableAudioLabel, dialog.unavailableTextFieldCount],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <p className="select-text text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
                    {label}
                  </p>
                  <p className="mt-1 select-text text-sm font-semibold text-[var(--ui-text-primary)]">
                    {value}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md px-3 py-2 text-xs text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)]"
              >
                {TEXT.cancel}
              </button>
              {dialog.canGenerateDirectly ? (
                <button
                  type="button"
                  data-testid="replay-coverage-generate-directly"
                  onClick={onGenerateDirectly}
                  className="rounded-md border border-[var(--ui-border)] px-3 py-2 text-xs text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
                >
                  {TEXT.generateDirectly}
                </button>
              ) : null}
              <button
                type="button"
                data-testid="replay-coverage-complete-missing"
                onClick={() => onCompleteMissing(dialog.missingCardIds)}
                className="rounded-md bg-[var(--ui-action)] px-3 py-2 text-xs font-medium text-[var(--ui-action-foreground)] hover:bg-[var(--ui-action-hover)]"
              >
                {TEXT.completeMissing}
              </button>
            </div>
          </>
        ) : (
          <>
            <p
              className={[
                'mt-5 max-h-28 overflow-y-auto whitespace-pre-wrap break-words',
                'rounded-lg bg-[var(--ui-surface-base)] px-4 py-3 text-sm leading-6 text-[var(--ui-text-primary)]',
                'ring-1 ring-[var(--ui-border)]',
                'select-text custom-scrollbar minimal',
              ].join(' ')}
              title={dialog.questionText}
            >
              <span className="mb-1.5 block text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
                {TEXT.questionLabel}
              </span>
              {dialog.questionText}
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md px-3 py-2 text-xs text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)]"
              >
                {TEXT.cancel}
              </button>
              <button
                type="button"
                data-testid="replay-delete-confirm"
                onClick={handleConfirmDelete}
                disabled={isDeleteConfirmPending}
                className="rounded-md bg-[var(--ui-status-error-surface)] px-3 py-2 text-xs font-medium text-[var(--ui-status-error)] hover:bg-[var(--ui-status-error-surface)]"
              >
                {TEXT.deleteConfirm}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
