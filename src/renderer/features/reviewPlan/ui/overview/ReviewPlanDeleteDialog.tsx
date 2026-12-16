// 永久删除复习计划前的全局边界确认弹框。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { Trash2 } from 'lucide-react';
import { Modal } from 'renderer/shared/ui/Modal/Modal';

const TEXT = createI18nTextProxy('reviewPlan', 'deleteDialog', {
  ariaLabel: '永久删除复习计划',
  closeLabel: '取消删除计划',
  deletionBoundary:
    '计划结构、阶段、卡片归属和专属 AI 工作流将永久删除，无法恢复。',
  retainedFacts:
    '卡片、历次回答、音频、单卡复盘和记忆状态都会保留，可继续在其他计划和卡片详情中使用。',
  cancel: '取消',
  deleting: '正在删除…',
  confirm: '永久删除计划',
});

/** 永久删除计划确认弹框参数。 */
export interface ReviewPlanDeleteDialogProps {
  /** 是否显示全局确认弹框。 */
  isOpen: boolean;
  /** 正在执行删除时锁定重复操作。 */
  isDeleting: boolean;
  /** 当前计划标题。 */
  planTitle: string;
  /** 删除被执行中工作流阻止时的用户可读说明。 */
  errorMessage?: string;
  /** 用户取消永久删除。 */
  onCancel: () => void;
  /** 用户理解边界后确认永久删除。 */
  onConfirm: () => void;
}

/** 明确“删除计划但保留卡片成长事实”的不可逆操作边界。 */
export const ReviewPlanDeleteDialog = ({
  isOpen,
  isDeleting,
  planTitle,
  errorMessage,
  onCancel,
  onConfirm,
}: ReviewPlanDeleteDialogProps) => (
  <Modal
    appearance="native-utility"
    ariaLabel={TEXT.ariaLabel}
    closeLabel={TEXT.closeLabel}
    disableEscapeClose={isDeleting}
    isOpen={isOpen}
    mountScope="window"
    onClose={isDeleting ? () => undefined : onCancel}
    showHeader={false}
    size="compact"
    title={TEXT.ariaLabel}
  >
    <div className="space-y-4" data-review-plan-delete-dialog>
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]">
          <Trash2 aria-hidden="true" className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--ui-text-primary)]">
            {translateI18nText(
              'reviewPlan',
              'deleteDialog.title',
              'Permanently delete “{{planTitle}}”',
              { planTitle }
            )}
          </h2>
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
            {TEXT.deletionBoundary}
          </p>
        </div>
      </div>
      <div className="rounded-md border border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] px-3 py-2 text-[length:var(--ui-font-size-10px)] leading-5 text-[var(--ui-status-success)]">
        {TEXT.retainedFacts}
      </div>
      {errorMessage ? (
        <p className="rounded-md border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2 text-[length:var(--ui-font-size-10px)] leading-5 text-[var(--ui-status-warning)]">
          {errorMessage}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <button
          className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)] disabled:opacity-50"
          disabled={isDeleting}
          onClick={onCancel}
          type="button"
        >
          {TEXT.cancel}
        </button>
        <button
          className="rounded-md border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] px-3 py-2 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-status-error)] disabled:opacity-50"
          data-confirm-delete-review-plan
          disabled={isDeleting}
          onClick={onConfirm}
          type="button"
        >
          {isDeleting ? TEXT.deleting : TEXT.confirm}
        </button>
      </div>
    </div>
  </Modal>
);
