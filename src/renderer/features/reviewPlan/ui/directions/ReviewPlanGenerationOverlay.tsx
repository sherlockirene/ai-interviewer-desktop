// 从持久化生成任务展示全局计划生成阶段，并提供可恢复的取消入口。
import { createI18nTextProxy } from 'i18n/proxyText';
import { LoaderCircle } from 'lucide-react';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import {
  type ReviewPlanGenerationJob,
  isReviewPlanGenerationActiveStatus,
} from 'shared/review-plan/types';

/** 全局计划生成遮罩参数。 */
export interface ReviewPlanGenerationOverlayProps {
  /** 当前持久化生成任务；界面不复制业务阶段。 */
  job: ReviewPlanGenerationJob;
  /** 用户主动终止当前生成；未提供时兼容只读视觉 Story。 */
  onCancel?: () => void;
  /** 取消请求落盘期间只锁定取消按钮，不锁定其他页面动作。 */
  isCancelling?: boolean;
}

const STATUS_TEXT = createI18nTextProxy(
  'reviewPlan',
  'ui.legacy.generationOverlay.status',
  {
    failed: {
      title: '计划生成未完成',
      description: '创建草稿仍然保留，可以返回后重试。',
    },
    generating: {
      title: '正在生成完整复习计划',
      description: '正在把已选卡片组织为可执行的训练阶段。',
    },
    queued: {
      title: '正在准备本轮证据',
      description: '正在冻结方向、卡片和训练约束。',
    },
    repairing: {
      title: '正在补齐计划缺失项',
      description: '首次结果未通过完整度校验，正在进行一次串行修复。',
    },
    succeeded: {
      title: '计划生成完成',
      description: '正在进入复习计划总览。',
    },
    validating: {
      title: '正在校验计划结构',
      description: '正在核对阶段、卡片分配和可计算的完成标准。',
    },
    cancelled: {
      title: '计划生成已取消',
      description: '创建草稿仍然保留，可以调整后重试。',
    },
  } satisfies Record<
    ReviewPlanGenerationJob['status'],
    { description: string; title: string }
  >
);

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.generationOverlay', {
  ariaLabel: '正在生成复习计划',
  closeLabel: '生成期间不可关闭',
  cancelLabel: '取消生成',
  missingLabel: '正在补齐',
  title: '创建复习计划',
  cancelling: '正在取消…',
});

/** 阻塞背景交互并展示持久化 Job 的真实业务阶段。 */
export const ReviewPlanGenerationOverlay = ({
  job,
  onCancel,
  isCancelling = false,
}: ReviewPlanGenerationOverlayProps) => {
  const presentation = STATUS_TEXT[job.status];

  return (
    <Modal
      appearance="native-utility"
      ariaLabel={TEXT.ariaLabel}
      closeLabel={TEXT.closeLabel}
      disableEscapeClose
      isOpen
      mountScope="window"
      onClose={() => undefined}
      showHeader={false}
      title={TEXT.title}
    >
      <div
        className="flex min-h-48 flex-col items-center justify-center px-5 py-6 text-center"
        data-review-plan-generation-overlay
        data-review-plan-generation-status={job.status}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
          <LoaderCircle
            aria-hidden="true"
            className="h-5 w-5 motion-safe:animate-spin"
          />
        </span>
        <p className="mt-4 text-sm font-semibold text-[var(--ui-text-primary)]">
          {presentation.title}
        </p>
        <p className="mt-1.5 max-w-sm text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
          {presentation.description}
        </p>
        {job.status === 'repairing' && job.missingLabels.length > 0 ? (
          <p className="mt-3 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]">
            <span className="font-medium text-[var(--ui-text-primary)]">
              {TEXT.missingLabel}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{job.missingLabels.join('、')}</span>
          </p>
        ) : null}
        {onCancel && isReviewPlanGenerationActiveStatus(job.status) ? (
          <button
            className="mt-5 rounded-md border border-[var(--ui-border)] px-3 py-1.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-primary)] transition hover:border-[var(--ui-status-error-border)] hover:bg-[var(--ui-status-error-surface)] hover:text-[var(--ui-status-error)]"
            data-cancel-review-plan-generation
            disabled={isCancelling}
            onClick={onCancel}
            type="button"
          >
            {isCancelling ? TEXT.cancelling : TEXT.cancelLabel}
          </button>
        ) : null}
      </div>
    </Modal>
  );
};
