import { createI18nTextProxy } from 'i18n/proxyText';

const STT_CAPTURE_PANEL_TEXT_FALLBACK = {
  refineLabel: 'Silero',
  refineRunning: 'Refining',
  refinePatched: 'Patched',
  refineDegraded: 'Fallback',
  send: 'Send',
  sending: 'Sending',
  retry: 'Retry',
  autoCommitLabel: 'Auto-commit after silence',
  autoQuestionLabel: 'Automatically ask after speech',
  autoCommitShort: 'Auto',
  clearBuffer: 'Clear STT buffer',
  previewAudio: 'Preview STT audio',
  previewControls: 'Preview controls',
  debugRefine: 'Apply Silero Patch',
  refinePatchInfo: (
    kind: 'drop' | 'tighten' | 'unchanged',
    start: number,
    end: number,
    seq?: number
  ) =>
    `${kind.toUpperCase()} ${start}-${end}${typeof seq === 'number' ? ` #${seq}` : ''}`,
  refineSummary: (
    dropMs: number,
    tightenCount: number,
    unchangedCount: number
  ) =>
    `Refine: drop ${dropMs}ms · tighten ${tightenCount} · unchanged ${unchangedCount}`,
  previewShow: 'Show preview',
  previewHide: 'Hide preview',
  detailsLabel: 'Details',
  previewPlay: 'Play',
  previewPause: 'Pause',
  previewSeek: 'Preview position',
  previewErrorRetryable: 'Preview unavailable. Try again.',
  audioLamp: 'Audio lamp',
  minimizeSttPanel: 'Minimize STT panel',
  windowLabel: (bufferedSec: number, windowSec: number, percent: number) =>
    `Window ${Math.round(bufferedSec)}s / ${windowSec}s (${percent}%)`,
} as const;

export const STT_CAPTURE_PANEL_TEXT = createI18nTextProxy(
  'interview',
  'pendingQuestionPanel.sttCapture',
  STT_CAPTURE_PANEL_TEXT_FALLBACK
);
