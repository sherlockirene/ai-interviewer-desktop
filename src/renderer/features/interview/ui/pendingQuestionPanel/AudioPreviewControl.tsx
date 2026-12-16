import { Pause, Play } from 'lucide-react';
// AudioPreviewControl renders audio preview play/pause and seek controls.
import type * as React from 'react';
import { STT_CAPTURE_PANEL_TEXT } from './sttCapturePanelText';

export type AudioPreviewControlProps = {
  previewPlayable: boolean;
  previewPlaying: boolean;
  previewPositionSec: number;
  previewDurationSec: number;
  bufferedSec: number;
  previewErrorMessage?: string | null;
  onPreviewPlayToggle: () => void;
  onPreviewPositionChange: (seconds: number) => void;
};

/**
 * Renders audio preview controls: play/pause button and seek slider.
 */
export const AudioPreviewControl = (
  props: AudioPreviewControlProps
): React.ReactElement => {
  const {
    previewPlayable,
    previewPlaying,
    previewPositionSec,
    previewDurationSec,
    bufferedSec,
    previewErrorMessage,
    onPreviewPlayToggle,
    onPreviewPositionChange,
  } = props;

  const maxValue = Math.max(
    1,
    Math.floor(previewPlaying ? previewDurationSec || bufferedSec : bufferedSec)
  );

  const currentValue = Math.min(
    Math.max(0, Math.floor(previewPositionSec)),
    maxValue
  );

  const playBtnClass = previewPlaying
    ? 'rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-2 py-1.5 text-xs text-foreground transition hover:bg-[var(--ui-selected-surface)] disabled:cursor-not-allowed disabled:opacity-50 shadow-[0_0_10px_var(--ui-selected-surface)]'
    : 'rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1.5 text-xs text-foreground transition hover:bg-[var(--ui-neutral-hover)] disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPreviewPlayToggle}
          disabled={!previewPlayable}
          className={playBtnClass}
          aria-label={
            previewPlaying
              ? STT_CAPTURE_PANEL_TEXT.previewPause
              : STT_CAPTURE_PANEL_TEXT.previewPlay
          }
        >
          <span className="flex items-center gap-1">
            {previewPlaying ? (
              <Pause size={14} aria-hidden />
            ) : (
              <Play size={14} aria-hidden />
            )}
            <span>
              {previewPlaying
                ? STT_CAPTURE_PANEL_TEXT.previewPause
                : STT_CAPTURE_PANEL_TEXT.previewPlay}
            </span>
          </span>
        </button>
        <input
          data-testid="pending-stt-preview-seek"
          type="range"
          min={0}
          max={maxValue}
          step={1}
          value={currentValue}
          onChange={event => {
            onPreviewPositionChange(Number(event.currentTarget.value));
          }}
          aria-label={STT_CAPTURE_PANEL_TEXT.previewSeek}
          className="stt-slider w-full"
        />
        <span className="min-w-[45px] text-right text-[length:var(--ui-font-size-11px)] font-mono tabular-nums text-muted-foreground/70">
          {Math.floor(currentValue)}s / {Math.floor(maxValue)}s
        </span>
      </div>
      {previewErrorMessage ? (
        <p
          data-testid="pending-stt-preview-error"
          className="mt-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-status-warning)]"
        >
          {previewErrorMessage}
        </p>
      ) : null}
    </div>
  );
};
