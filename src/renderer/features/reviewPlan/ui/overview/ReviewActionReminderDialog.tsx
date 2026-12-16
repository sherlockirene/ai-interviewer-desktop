// 复习总览的单一行动提醒，避免多个到期与草稿弹框相互堆叠。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { Clock3, Play, RotateCcw } from 'lucide-react';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import type { ReviewEntrySegment } from '../../model/reviewActionDescriptor';

/** 复习行动提醒的稳定业务类型。 */
export type ReviewActionReminderKind = 'resume' | 'ready' | 'new_due';

/** 复习行动提醒参数。 */
export interface ReviewActionReminderDialogProps {
  /** 是否展示全局提醒。 */
  isOpen: boolean;
  /** 恢复草稿、首次可练或新卡到期。 */
  kind: ReviewActionReminderKind;
  /** 当前可立即复习的卡片数。 */
  readyCount: number;
  /** 当前可立即复习队列的预计用时。 */
  estimatedMinutes: number;
  /** 用户暂时关闭提醒。 */
  onDismiss: () => void;
  /** 用户继续最近一次未完成复习。 */
  onResume: () => void;
  /** 用户明确放弃未完成草稿并重新开始。 */
  onRestart: () => void;
  /** 用户从当前正式队首开始复习。 */
  onStart: () => void;
  /** 当前恢复会话的模式；模拟考试只能继续，不能重考。 */
  resumablePracticeMode?:
    | 'scheduled'
    | 'reinforcement'
    | 'consolidation'
    | 'exam';
  /** 当前恢复会话属于建议今日批次还是提前批次。 */
  resumableSessionSegment?: ReviewEntrySegment;
  /** 当前可开始队列属于建议今日批次还是提前批次。 */
  readySegment?: ReviewEntrySegment;
  /** 当前提醒对应的训练行动；考试入口使用独立文案。 */
  trainingAction?: 'exam';
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.actionReminder', {
  ariaLabel: '复习行动提醒',
  close: '稍后处理复习提醒',
  later: '稍后处理',
  resumeTitle: '继续未完成复习',
  examResumeTitle: '继续模拟考试',
  examResumeDescription:
    '检测到未完成的模拟考试，将从上次位置继续；本次考试不提供重考入口。',
  aheadResumeTitle: '继续后续复习',
  aheadResumeDescription:
    '你已经开始后续复习，本轮会从上次位置继续，不会重新排列已完成卡片。',
  aheadReadyTitle: '提前开始后续复习',
  aheadReadyDescription:
    '今天建议的卡片已经完成；还有 {{count}} 张后续卡片可提前复习，预计 {{minutes}} 分钟。',
  resumeWithReadyDescription:
    '上次回答仍可继续；另有 {{count}} 张卡片已可复习，将自动排在本次队列后方。',
  resumeDraftDescription: '上次回答仍可继续，将从原卡片和已保存草稿恢复。',
  resume: '继续上次复习',
  continueExam: '继续模拟考试',
  restart: '重新开始今日复习',
  restartAhead: '重新开始后续复习',
  readyTitle: '今日复习已准备好',
  dueTitle: '下一张卡已可复习',
  readyDescription: '当前 {{count}} 张卡片可立即复习，预计 {{minutes}} 分钟。',
  examReadyTitle: '开始模拟考试',
  examReadyDescription:
    '本次将乱序作答 {{count}} 张计划卡并统一结算，预计 {{minutes}} 分钟。',
  start: '开始今日复习',
  startExam: '开始模拟考试',
});

const formatText = (
  key: string,
  fallback: string,
  options: Record<string, unknown>
): string =>
  translateI18nText(
    'reviewPlan',
    `ui.actionReminder.${key}`,
    fallback,
    options
  );

/** 用一个全局模态框承载当前最高优先级的复习行动。 */
export const ReviewActionReminderDialog = ({
  isOpen,
  kind,
  readyCount,
  estimatedMinutes,
  onDismiss,
  onResume,
  onRestart,
  onStart,
  resumablePracticeMode,
  resumableSessionSegment,
  readySegment,
  trainingAction,
}: ReviewActionReminderDialogProps) => {
  const isResume = kind === 'resume';
  const isExamResume = isResume && resumablePracticeMode === 'exam';
  const isAheadResume =
    isResume && !isExamResume && resumableSessionSegment === 'ahead';
  const isAheadReady = !isResume && readySegment === 'ahead';
  const isExamReady = !isResume && trainingAction === 'exam';
  return (
    <Modal
      appearance="native-utility"
      ariaLabel={TEXT.ariaLabel}
      closeLabel={TEXT.close}
      isOpen={isOpen}
      mountScope="window"
      onClose={onDismiss}
      showHeader={false}
      size="compact"
      title={TEXT.ariaLabel}
    >
      <div className="space-y-4" data-review-action-reminder={kind}>
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
            {isResume ? (
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Clock3 aria-hidden="true" className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--ui-text-primary)]">
              {isExamResume
                ? TEXT.examResumeTitle
                : isAheadResume
                  ? TEXT.aheadResumeTitle
                  : isResume
                    ? TEXT.resumeTitle
                    : isExamReady
                      ? TEXT.examReadyTitle
                      : isAheadReady
                        ? TEXT.aheadReadyTitle
                        : kind === 'new_due'
                          ? TEXT.dueTitle
                          : TEXT.readyTitle}
            </h2>
            <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
              {isExamResume
                ? TEXT.examResumeDescription
                : isAheadResume
                  ? TEXT.aheadResumeDescription
                  : isResume
                    ? readyCount > 0
                      ? formatText(
                          'resumeWithReadyDescription',
                          '上次回答仍可继续；另有 {{count}} 张卡片已可复习，将自动排在本次队列后方。',
                          { count: readyCount }
                        )
                      : TEXT.resumeDraftDescription
                    : isExamReady
                      ? formatText(
                          'examReadyDescription',
                          '本次将乱序作答 {{count}} 张计划卡并统一结算，预计 {{minutes}} 分钟。',
                          { count: readyCount, minutes: estimatedMinutes }
                        )
                      : isAheadReady
                        ? formatText(
                            'aheadReadyDescription',
                            '今天建议的卡片已经完成；还有 {{count}} 张后续卡片可提前复习，预计 {{minutes}} 分钟。',
                            { count: readyCount, minutes: estimatedMinutes }
                          )
                        : formatText(
                            'readyDescription',
                            '当前 {{count}} 张卡片可立即复习，预计 {{minutes}} 分钟。',
                            { count: readyCount, minutes: estimatedMinutes }
                          )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)]"
            data-product-tour="dismiss-review-reminder"
            onClick={onDismiss}
            type="button"
          >
            {TEXT.later}
          </button>
          {isResume && readyCount > 0 && !isExamResume ? (
            <button
              className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-primary)]"
              onClick={onRestart}
              type="button"
            >
              {isAheadResume ? TEXT.restartAhead : TEXT.restart}
            </button>
          ) : null}
          <button
            className="inline-flex items-center gap-2 rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-4 py-2 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-action)]"
            onClick={isResume ? onResume : onStart}
            type="button"
          >
            <Play aria-hidden="true" className="h-3.5 w-3.5" />
            {isExamResume
              ? TEXT.continueExam
              : isAheadResume
                ? TEXT.aheadResumeTitle
                : isResume
                  ? TEXT.resume
                  : isExamReady
                    ? TEXT.startExam
                    : isAheadReady
                      ? TEXT.aheadReadyTitle
                      : TEXT.start}
          </button>
        </div>
      </div>
    </Modal>
  );
};
