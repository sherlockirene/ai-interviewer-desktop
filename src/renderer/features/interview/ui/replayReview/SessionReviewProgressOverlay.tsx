// Session review progress overlay for serial review and assessment batches.

import { AlertTriangle, Check, Layers3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SessionReviewProgress } from 'renderer/application/types/InterviewReplayTypes';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import { SessionReviewStageTrack } from './SessionReviewStageTrack';
import { REPLAY_REVIEW_TEXT } from './replayReviewText';

export interface SessionReviewProgressOverlayProps {
  /** 当前整轮处理模式，用于选择复盘或评分文案。 */
  mode: 'interviewee' | 'interviewer';
  /** 应用层提供的阶段化进度，不含卡片原文。 */
  progress: SessionReviewProgress;
  /** 当前弹框状态；缺失时兼容既有调用并按处理中展示。 */
  status?: 'generating' | 'ready' | 'error';
  /** 同一轮任务在本组件挂载前已经运行的整秒数。 */
  initialElapsedSeconds?: number;
  /** 失败状态展示的脱敏错误信息。 */
  errorMessage?: string;
  /** 用户请求停止尚未开始的串行任务。 */
  onCancel?: () => void;
  /** 用户从当前失败阶段重新发起整轮任务。 */
  onRetry?: () => void;
  /** 用户关闭成功或失败结束弹框。 */
  onClose?: () => void;
}

/** 展示当前阶段进度；阶段切换只由领域进度驱动。 */
const SessionReviewCurrentProgress = ({
  progress,
  elapsed,
}: {
  /** 当前领域进度。 */ progress: SessionReviewProgress;
  /** 已运行的格式化时长。 */ elapsed: string;
}) => {
  const isAudio = progress.phase === 'transcribing_audio';
  const isCards = progress.phase === 'reviewing_cards';
  const isDeterminate = isAudio || isCards;
  const percent =
    progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;
  const detail = isAudio
    ? REPLAY_REVIEW_TEXT.progress.transcribingDetail
    : isCards
      ? REPLAY_REVIEW_TEXT.progress.reviewingDetail
      : REPLAY_REVIEW_TEXT.progress.generatingDetail;
  const progressClassName = isAudio
    ? 'bg-[var(--ui-status-warning)]'
    : 'bg-[var(--ui-status-info)]';
  const leadingClassName = isAudio
    ? 'bg-[var(--ui-status-warning)]'
    : 'bg-[var(--ui-status-info)]';

  return (
    <div
      data-session-review-current-progress
      className="border-y border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-7 py-6"
    >
      <div className="grid grid-cols-[104px_1fr] items-center gap-6">
        <div className="border-r border-[var(--ui-border)] pr-6">
          <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {REPLAY_REVIEW_TEXT.progress.completedCards}
          </p>
          <p className="mt-1.5 text-3xl font-medium tracking-tight text-[var(--ui-text-primary)]">
            {String(progress.completed).padStart(2, '0')}
            <span className="ml-1 text-xs font-normal text-[var(--ui-text-subtle)]">
              {` / ${progress.total}`}
            </span>
          </p>
        </div>
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-4">
            <p className="truncate text-sm font-medium text-[var(--ui-text-primary)]">
              {detail}
            </p>
            <p className="shrink-0 text-[length:var(--ui-font-size-10px)] tabular-nums text-[var(--ui-text-subtle)]">
              {isDeterminate ? `${percent}%` : elapsed}
            </p>
          </div>
          <div className="relative mt-3 h-1 overflow-hidden rounded-full bg-[var(--ui-surface-raised)]">
            {isDeterminate ? (
              <>
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${progressClassName}`}
                  style={{ width: `${percent}%` }}
                />
                <span
                  data-session-review-progress-leading-edge
                  className={`session-review-motion-breathe absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ${leadingClassName}`}
                  style={{ left: `${percent}%` }}
                />
              </>
            ) : (
              <span
                data-session-review-motion-runner
                className="session-review-motion-runner block h-full w-1/3 rounded-full bg-[var(--ui-status-success)]"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const SessionReviewProgressOverlay = ({
  mode,
  progress,
  status = 'generating',
  initialElapsedSeconds = 0,
  errorMessage,
  onCancel,
  onRetry,
  onClose,
}: SessionReviewProgressOverlayProps) => {
  useAiRenderLifecycleDiagnostics('session-review-progress-overlay');
  /** 当前阻塞任务已运行的整秒数，仅用于给用户提供等待反馈。 */
  const [elapsedSeconds, setElapsedSeconds] = useState(initialElapsedSeconds);
  const isInterviewer = mode === 'interviewer';
  const isReady = status === 'ready';
  const isError = status === 'error';
  const title = isReady
    ? isInterviewer
      ? REPLAY_REVIEW_TEXT.progress.interviewerSuccessTitle
      : REPLAY_REVIEW_TEXT.progress.intervieweeSuccessTitle
    : isError
      ? isInterviewer
        ? REPLAY_REVIEW_TEXT.progress.interviewerErrorTitle
        : REPLAY_REVIEW_TEXT.progress.intervieweeErrorTitle
      : isInterviewer
        ? REPLAY_REVIEW_TEXT.progress.interviewerTitle
        : REPLAY_REVIEW_TEXT.progress.intervieweeTitle;
  const elapsed = `${String(Math.floor(elapsedSeconds / 60)).padStart(
    2,
    '0'
  )}:${String(elapsedSeconds % 60).padStart(2, '0')}`;

  useEffect(() => {
    if (status !== 'generating') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds(value => value + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  return createPortal(
    <div
      data-session-review-progress-overlay
      className="app-no-drag fixed inset-0 z-50 flex items-center justify-center bg-[var(--ui-overlay)] p-8 backdrop-blur-sm"
    >
      <output
        aria-live="polite"
        className="w-full max-w-[560px] overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] shadow-xl shadow-[var(--ui-panel-shadow)]"
      >
        <header className="px-7 pb-6 pt-6">
          <div className="flex items-start justify-between gap-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)]">
                {isReady ? (
                  <Check data-session-review-success size={15} aria-hidden />
                ) : isError ? (
                  <AlertTriangle size={15} aria-hidden />
                ) : (
                  <Layers3 size={15} aria-hidden />
                )}
              </span>
              <h2 className="truncate text-base font-semibold tracking-tight text-[var(--ui-text-primary)]">
                {title}
              </h2>
            </div>
            <p className="shrink-0 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] tabular-nums text-[var(--ui-text-subtle)]">
              {elapsed}
            </p>
          </div>
          <SessionReviewStageTrack phase={progress.phase} status={status} />
        </header>

        {status === 'generating' ? (
          <SessionReviewCurrentProgress progress={progress} elapsed={elapsed} />
        ) : (
          <div className="border-y border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-7 py-6">
            <p className="text-sm leading-6 text-[var(--ui-text-secondary)]">
              {isReady
                ? REPLAY_REVIEW_TEXT.progress.successDetail
                : REPLAY_REVIEW_TEXT.progress.errorDetail}
            </p>
            {isError ? (
              <p className="mt-2 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-subtle)]">
                {errorMessage || REPLAY_REVIEW_TEXT.progress.errorFallback}
              </p>
            ) : null}
          </div>
        )}

        <footer className="flex items-center justify-end gap-2 px-7 py-5">
          {status === 'generating' ? (
            onCancel ? (
              <button
                data-session-review-cancel
                type="button"
                onClick={onCancel}
                className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-1.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
              >
                {REPLAY_REVIEW_TEXT.progress.cancel}
              </button>
            ) : null
          ) : isReady ? (
            <button
              data-session-review-close
              type="button"
              onClick={onClose}
              className="rounded-md bg-[var(--ui-action)] px-3 py-1.5 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-action-foreground)] hover:bg-[var(--ui-action-hover)]"
            >
              {REPLAY_REVIEW_TEXT.progress.viewResult}
            </button>
          ) : (
            <>
              <button
                data-session-review-close
                type="button"
                onClick={onClose}
                className="rounded-md px-3 py-1.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
              >
                {REPLAY_REVIEW_TEXT.progress.close}
              </button>
              <button
                data-session-review-retry
                type="button"
                onClick={onRetry}
                className="rounded-md bg-[var(--ui-action)] px-3 py-1.5 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-action-foreground)] hover:bg-[var(--ui-action-hover)]"
              >
                {REPLAY_REVIEW_TEXT.progress.retry}
              </button>
            </>
          )}
        </footer>
      </output>
    </div>,
    document.body
  );
};
