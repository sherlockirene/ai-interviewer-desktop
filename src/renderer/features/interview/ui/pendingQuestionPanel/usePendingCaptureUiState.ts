// Hook for pending capture panel transient UI state and actions.
import * as React from 'react';

type SttRefinePatch = {
  kind: 'drop' | 'tighten' | 'unchanged';
  startMs: number;
  endMs: number;
  seq?: number;
};

type UsePendingCaptureUiStateInput = {
  sttState: 'idle' | 'capturing' | 'error';
  effectiveCaptureBufferedSec: number;
  showCapturePanel: boolean;
  previewPlayable: boolean;
  sttRefinePatch?: SttRefinePatch;
  onPreviewAudio?: (input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }) => void;
  onResetTranscript?: () => void;
  onCommitWindow?: () => void;
};

export const usePendingCaptureUiState = (
  input: UsePendingCaptureUiStateInput
) => {
  const {
    sttState,
    effectiveCaptureBufferedSec,
    showCapturePanel,
    previewPlayable,
    sttRefinePatch,
    onPreviewAudio,
    onResetTranscript,
    onCommitWindow,
  } = input;
  const [detailsExpanded, setDetailsExpanded] = React.useState(false);
  const [previewPlaying, setPreviewPlaying] = React.useState(false);
  const [previewPositionSec, setPreviewPositionSec] = React.useState(0);
  const [previewDurationSec, setPreviewDurationSec] = React.useState(0);
  const [refineSummary, setRefineSummary] = React.useState<{
    dropMs: number;
    tightenCount: number;
    unchangedCount: number;
    lastSeq: number | null;
  }>({
    dropMs: 0,
    tightenCount: 0,
    unchangedCount: 0,
    lastSeq: null,
  });

  React.useEffect(() => {
    if (previewPlaying) {
      return;
    }
    if (previewPositionSec <= effectiveCaptureBufferedSec) {
      return;
    }
    setPreviewPositionSec(Math.max(0, Math.floor(effectiveCaptureBufferedSec)));
  }, [previewPlaying, previewPositionSec, effectiveCaptureBufferedSec]);

  React.useEffect(() => {
    if (!previewPlaying) {
      return;
    }
    const maxSeconds = Math.max(
      1,
      Math.floor(previewDurationSec || effectiveCaptureBufferedSec)
    );
    const timer = window.setInterval(() => {
      setPreviewPositionSec(previous => Math.min(maxSeconds, previous + 0.25));
    }, 250);
    return () => {
      window.clearInterval(timer);
    };
  }, [previewPlaying, previewDurationSec, effectiveCaptureBufferedSec]);

  React.useEffect(() => {
    if (!previewPlaying) {
      return;
    }
    const maxSeconds = Math.max(
      1,
      Math.floor(previewDurationSec || effectiveCaptureBufferedSec)
    );
    if (previewPositionSec >= maxSeconds) {
      setPreviewPlaying(false);
    }
  }, [
    previewPlaying,
    previewPositionSec,
    previewDurationSec,
    effectiveCaptureBufferedSec,
  ]);

  React.useEffect(() => {
    if (!sttRefinePatch || typeof sttRefinePatch.seq !== 'number') {
      return;
    }
    const patchSeq = sttRefinePatch.seq;
    setRefineSummary(previous => {
      if (previous.lastSeq === patchSeq) {
        return previous;
      }
      const patchDurationMs = Math.max(
        0,
        sttRefinePatch.endMs - sttRefinePatch.startMs
      );
      if (sttRefinePatch.kind === 'drop') {
        return {
          dropMs: previous.dropMs + patchDurationMs,
          tightenCount: previous.tightenCount,
          unchangedCount: previous.unchangedCount,
          lastSeq: patchSeq,
        };
      }
      if (sttRefinePatch.kind === 'tighten') {
        return {
          dropMs: previous.dropMs,
          tightenCount: previous.tightenCount + 1,
          unchangedCount: previous.unchangedCount,
          lastSeq: patchSeq,
        };
      }
      return {
        dropMs: previous.dropMs,
        tightenCount: previous.tightenCount,
        unchangedCount: previous.unchangedCount + 1,
        lastSeq: patchSeq,
      };
    });
  }, [sttRefinePatch]);

  React.useEffect(() => {
    if (sttState === 'capturing' && effectiveCaptureBufferedSec > 0) {
      return;
    }
    setRefineSummary({
      dropMs: 0,
      tightenCount: 0,
      unchangedCount: 0,
      lastSeq: null,
    });
  }, [sttState, effectiveCaptureBufferedSec]);

  React.useEffect(() => {
    if (showCapturePanel) {
      return;
    }
    setDetailsExpanded(false);
  }, [showCapturePanel]);

  const pausePreviewPlayback = () => {
    if (!previewPlaying) {
      return;
    }
    onPreviewAudio?.({ mode: 'pause' });
    setPreviewPlaying(false);
  };

  const handleCommitWindow = () => {
    onCommitWindow?.();
    pausePreviewPlayback();
  };

  const handleToggleDetails = () => {
    setDetailsExpanded(value => !value);
  };

  const handlePreviewPlayToggle = () => {
    if (!previewPlayable) {
      return;
    }
    if (previewPlaying) {
      onPreviewAudio?.({ mode: 'pause' });
      setPreviewPlaying(false);
      return;
    }
    const nextDuration = Math.max(1, Math.floor(effectiveCaptureBufferedSec));
    setPreviewDurationSec(nextDuration);
    onPreviewAudio?.({
      mode: 'play',
      startSeconds: previewPositionSec,
    });
    setPreviewPlaying(true);
  };

  const handlePreviewPositionChange = (seconds: number) => {
    const next = Math.max(
      0,
      Math.min(
        Math.floor(previewDurationSec || effectiveCaptureBufferedSec),
        Math.floor(seconds)
      )
    );
    setPreviewPositionSec(next);
    if (previewPlaying) {
      onPreviewAudio?.({ mode: 'pause' });
      setPreviewPlaying(false);
    }
  };

  const handleClearBuffer = () => {
    pausePreviewPlayback();
    setPreviewDurationSec(0);
    setPreviewPositionSec(0);
    onResetTranscript?.();
  };

  return {
    detailsExpanded,
    previewPlaying,
    previewPositionSec,
    previewDurationSec,
    refineSummary,
    handleCommitWindow,
    pausePreviewPlayback,
    handleToggleDetails,
    handlePreviewPlayToggle,
    handlePreviewPositionChange,
    handleClearBuffer,
  };
};
