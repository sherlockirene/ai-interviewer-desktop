import type { ComponentProps } from 'react';
import { ImageLightbox } from 'renderer/shared/ui/ImageLightbox';
import {
  PendingQuestionEditor,
  type PendingQuestionEditorProps,
} from './PendingQuestionEditor';
import {
  PendingQuestionTranscriptOverlay,
  type PendingQuestionTranscriptOverlayProps,
} from './PendingQuestionTranscriptOverlay';
import { SttCapturePanel } from './SttCapturePanel';
import { PENDING_QUESTION_PANEL_TEXT } from './pendingQuestionPanelText';
import type { PendingScreenshotMode } from './usePendingScreenshotManager';

const TEXT = PENDING_QUESTION_PANEL_TEXT;

export interface PendingQuestionPanelScreenshotViewState {
  items: ReadonlyArray<{ id: string; previewUrl: string }>;
  mode: PendingScreenshotMode;
  feedback: string | null;
  images: string[];
  previewIndex: number | null;
  openLabel: (index: number) => string;
  imageAlt: (index: number, total: number) => string;
  onOpen: (index: number) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export interface PendingQuestionPanelViewProps {
  selectedSessionId: string | null;
  hasTranscript: boolean;
  /** 中文：由冻结 STT 执行形态决定是否显示按次转写浮层。 */
  showTranscriptOverlay: boolean;
  transcript: PendingQuestionTranscriptOverlayProps;
  screenshot: PendingQuestionPanelScreenshotViewState;
  editor: PendingQuestionEditorProps;
  /** 中文：失败且输入框已有新题时，独立保留旧题的重试入口。 */
  failedSubmission?: {
    text: string;
    retry: () => void;
    discard: () => void;
    disabled: boolean;
    retryUnavailable?: boolean;
  };
  capturePanel: {
    visible: boolean;
    props: ComponentProps<typeof SttCapturePanel>;
  };
}

/** 只渲染复合提问区，不访问服务、Store 或 React 状态。 */
export const PendingQuestionPanelView = ({
  selectedSessionId,
  hasTranscript,
  showTranscriptOverlay,
  transcript,
  screenshot,
  editor,
  failedSubmission,
  capturePanel,
}: PendingQuestionPanelViewProps) => {
  return (
    <section
      className="relative w-full"
      data-session-id={selectedSessionId ?? undefined}
      data-has-session={selectedSessionId ? 'true' : 'false'}
    >
      {hasTranscript && showTranscriptOverlay ? (
        <PendingQuestionTranscriptOverlay {...transcript} />
      ) : null}
      <div
        data-testid="pending-question-card"
        className={[
          'pending-composer-card relative z-[2] rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]',
          'backdrop-blur shadow-[var(--ui-panel-shadow)]',
        ].join(' ')}
      >
        {failedSubmission ? (
          <div
            data-testid="failed-pending-question"
            className="flex items-center gap-2 border-b border-[var(--ui-border)] px-3 py-2 text-[color:var(--ui-text-muted)]"
          >
            <span className="shrink-0 text-xs">
              {TEXT.actions.previousQuestionFailed}
            </span>
            <span
              className="min-w-0 flex-1 truncate text-xs"
              title={failedSubmission.text}
            >
              {failedSubmission.text}
            </span>
            {failedSubmission.retryUnavailable ? (
              <output className="shrink-0 text-xs text-[color:var(--ui-text-muted)]">
                {TEXT.actions.automaticRetryUnavailable}
              </output>
            ) : null}
            <button
              type="button"
              aria-label={TEXT.actions.retryPreviousQuestion}
              disabled={
                failedSubmission.disabled || failedSubmission.retryUnavailable
              }
              onClick={failedSubmission.retry}
              className="shrink-0 text-xs text-[color:var(--ui-action)] disabled:opacity-50"
            >
              {TEXT.actions.retryPreviousQuestion}
            </button>
            <button
              type="button"
              aria-label={TEXT.actions.discardFailedQuestion}
              disabled={failedSubmission.disabled}
              onClick={failedSubmission.discard}
              className="shrink-0 text-xs text-[color:var(--ui-text-muted)] disabled:opacity-50"
            >
              {TEXT.actions.discardFailedQuestion}
            </button>
          </div>
        ) : null}
        {screenshot.items.length > 0 ? (
          <div className="flex flex-wrap gap-2 px-3 pb-2 pt-2">
            {screenshot.items.map((item, index) => (
              <div
                key={item.id}
                data-testid="pending-screenshot-thumb"
                className="relative"
              >
                <button
                  type="button"
                  data-testid="pending-screenshot-open"
                  aria-label={screenshot.openLabel(index)}
                  onClick={() => screenshot.onOpen(index)}
                  className="block cursor-zoom-in rounded-md"
                >
                  <img
                    src={item.previewUrl}
                    alt={screenshot.imageAlt(index, screenshot.items.length)}
                    className="h-14 w-24 rounded-md border border-[var(--ui-border)] object-cover"
                  />
                </button>
                <button
                  type="button"
                  data-testid="pending-screenshot-delete"
                  aria-label={TEXT.actions.removeScreenshot}
                  title={TEXT.actions.removeScreenshot}
                  onClick={event => {
                    event.stopPropagation();
                    screenshot.onDelete(item.id);
                  }}
                  className="absolute -right-1 -top-1 rounded-full border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-1 text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-primary)]"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : null}
        {screenshot.feedback ? (
          <output
            data-testid="pending-screenshot-feedback"
            aria-live="polite"
            className="block px-3 pb-2 text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-text-muted)]"
          >
            {screenshot.feedback}
          </output>
        ) : null}
        <PendingQuestionEditor {...editor} />
        {capturePanel.visible ? (
          <div className="border-t border-[var(--ui-border)] px-3 pb-0.5 pt-1.5">
            <SttCapturePanel {...capturePanel.props} />
          </div>
        ) : null}
      </div>
      <ImageLightbox
        images={screenshot.images}
        initialIndex={screenshot.previewIndex ?? 0}
        isOpen={screenshot.previewIndex !== null}
        onClose={screenshot.onClose}
      />
    </section>
  );
};

PendingQuestionPanelView.displayName = 'PendingQuestionPanelView';
