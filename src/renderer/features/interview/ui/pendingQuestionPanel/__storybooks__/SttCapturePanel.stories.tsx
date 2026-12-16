// Storybook stories for the STT capture panel component.
// WYSIWYG: uses canvas renderer by default (waveformRenderer: 'auto' → canvas in Storybook)
// Waveform data is realistic (sparse, contiguous, not perfect sine).
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SttCapturePanel } from '../SttCapturePanel';

const BIN_COUNT = 48;

// ── Waveform generators ──────────────────────────────────────────

/** Generate a realistic buffered (cumulative) waveform.
 *  Only indices 0..bufferedBins-1 have values; values grow linearly
 *  from 0.08 to maxVal (default 0.92). Remaining bins are 0. */
const makeBufferedWaveform = (
  bufferedBins: number,
  maxVal = 0.92
): number[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => {
    if (index >= bufferedBins) return 0;
    if (bufferedBins <= 1) return maxVal;
    const fraction = index / (bufferedBins - 1);
    return Math.max(0.08, fraction * (maxVal - 0.08) + 0.08);
  });

/** Generate a realistic live waveform.
 *  Only the rightmost `activeBins` have non-zero values (decaying
 *  from right to left, simulating recent audio input). */
const makeLiveWaveform = (activeBins: number): number[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => {
    const rightEdge = BIN_COUNT - 1;
    const leftEdge = BIN_COUNT - activeBins;
    if (index < leftEdge) return 0;
    if (activeBins <= 1) return 0.85;
    const fraction = (index - leftEdge) / (activeBins - 1);
    // Increase from 0.08 (leftmost active) to 0.85 (rightmost)
    return 0.08 + fraction * 0.77;
  });

/** Build a speech-activity mask: first `activeBins` bins are true. */
const makeSpeechActivity = (activeBins: number): boolean[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => index < activeBins);

/** Build a stable mask: first `stableBins` bins are true. */
const makeStableMask = (stableBins: number): boolean[] =>
  Array.from({ length: BIN_COUNT }, (_, index) => index < stableBins);

/** Build a pending mask: true for indices in [start, end). */
const makePendingMask = (start: number, end: number): boolean[] =>
  Array.from(
    { length: BIN_COUNT },
    (_, index) => index >= start && index < end
  );

// ── Mapping bufferedSec to bin count ─────────────────────────────
// windowSec = 60, BIN_COUNT = 48 → each bin ≈ 1.25 seconds
const bufferedSecToBins = (sec: number): number =>
  Math.round((sec / 60) * BIN_COUNT);

// ── Meta / default args ─────────────────────────────────────────

const meta = {
  title: 'Renderer/Components/PendingQuestionPanel/SttCapturePanel',
  component: SttCapturePanel,
  tags: ['autodocs'],
  args: {
    level: 0.55,
    bufferedSec: 22,
    windowSec: 60,
    commitInFlight: false,
    commitFailed: false,
    sendEnabled: true,
    previewPlayable: false,
    detailsExpanded: false,
    previewPositionSec: 0,
    previewDurationSec: 0,
    previewPlaying: false,
    refineState: 'idle',
    onClear: () => {},
    onToggleDetails: () => {},
    onPreviewPlayToggle: () => {},
    onPreviewPositionChange: () => {},
  },
} satisfies Meta<typeof SttCapturePanel>;

export default meta;

type Story = StoryObj<typeof meta>;

// ── Stories ──────────────────────────────────────────────────────

/**
 * Default capturing state with ~22 s buffered audio.
 * Demonstrates: buffered waveform on left, live audio on right,
 * stable/pending mask separation.
 */
export const Capturing: Story = {
  args: {
    cumulativeWaveform: makeBufferedWaveform(bufferedSecToBins(22)),
    liveWaveform: makeLiveWaveform(6),
    speechActivity: makeSpeechActivity(bufferedSecToBins(22)),
    stableWaveform: makeStableMask(8),
    pendingWaveform: makePendingMask(8, bufferedSecToBins(22)),
  },
};

/**
 * Capturing with preview panel expanded. ~34 s buffered,
 * showing more waveform content.
 */
export const CapturingWithPreview: Story = {
  args: {
    previewPlayable: true,
    detailsExpanded: true,
    bufferedSec: 34,
    cumulativeWaveform: makeBufferedWaveform(bufferedSecToBins(34)),
    liveWaveform: makeLiveWaveform(6),
    speechActivity: makeSpeechActivity(bufferedSecToBins(34)),
    stableWaveform: makeStableMask(10),
    pendingWaveform: makePendingMask(10, bufferedSecToBins(34)),
  },
};

/**
 * Capturing with ~41 s buffered, roughly 85 % window utilised.
 * Speech-activity region is contiguous (not checkerboard).
 */
export const MixedSpeechActivity: Story = {
  args: {
    level: 0.23,
    bufferedSec: 41,
    cumulativeWaveform: makeBufferedWaveform(bufferedSecToBins(41)),
    liveWaveform: makeLiveWaveform(5),
    speechActivity: makeSpeechActivity(bufferedSecToBins(41)),
    stableWaveform: makeStableMask(12),
    pendingWaveform: makePendingMask(12, bufferedSecToBins(41)),
  },
};

/**
 * Commit failed state with degraded refinement.
 * Shows retry UI + debug facilities.
 */
export const Retry: Story = {
  args: {
    commitFailed: true,
    refineState: 'degraded',
    cumulativeWaveform: makeBufferedWaveform(bufferedSecToBins(22)),
    liveWaveform: makeLiveWaveform(5),
    speechActivity: makeSpeechActivity(bufferedSecToBins(22)),
    stableWaveform: makeStableMask(8),
    pendingWaveform: makePendingMask(8, bufferedSecToBins(22)),
  },
};

/**
 * Commit in flight (sending) with running refinement.
 * Shows the "spinner" state and disabled controls.
 */
export const Sending: Story = {
  args: {
    commitInFlight: true,
    refineState: 'running',
    cumulativeWaveform: makeBufferedWaveform(bufferedSecToBins(22)),
    liveWaveform: makeLiveWaveform(4),
    speechActivity: makeSpeechActivity(bufferedSecToBins(22)),
    stableWaveform: makeStableMask(8),
    pendingWaveform: makePendingMask(8, bufferedSecToBins(22)),
  },
};

/**
 * Refine patched — "tighten" patch replacing a section of the
 * waveform. Shows the highlighted patch region with live overlay.
 */
export const RefinePatchedReplace: Story = {
  args: {
    refineState: 'patched',
    refinePatchBins: {
      start: 24,
      end: 34,
      kind: 'tighten',
    },
    cumulativeWaveform: makeBufferedWaveform(bufferedSecToBins(34)),
    liveWaveform: Array.from({ length: BIN_COUNT }, (_, index) =>
      index >= 24 && index < 34 ? 0.75 : 0
    ),
    speechActivity: makeSpeechActivity(bufferedSecToBins(34)),
    stableWaveform: makeStableMask(10),
    pendingWaveform: makePendingMask(10, bufferedSecToBins(34)),
  },
};

/**
 * Refine patched — "drop" patch that removes a section.
 * The cumulative waveform has reduced amplitude in the drop zone,
 * and the dropped bins are animated.
 */
export const RefinePatchedDrop: Story = {
  args: {
    refineState: 'patched',
    refinePatchBins: {
      start: 8,
      end: 20,
      kind: 'drop',
    },
    cumulativeWaveform: (() => {
      const base = makeBufferedWaveform(bufferedSecToBins(22));
      // Reduce amplitude in the drop zone (bins 8-19)
      return base.map((value, index) =>
        index >= 8 && index < 20 ? Math.max(0.06, value * 0.45) : value
      );
    })(),
    liveWaveform: makeLiveWaveform(3),
    speechActivity: makeSpeechActivity(bufferedSecToBins(22)),
    stableWaveform: makeStableMask(8),
    pendingWaveform: makePendingMask(8, bufferedSecToBins(22)),
  },
};

/**
 * All three visual layers visible: stable (committed), pending
 * (buffered but not stable), and live (right-edge audio).
 */
export const LayeredStablePendingLive: Story = {
  args: {
    refineState: 'idle',
    cumulativeWaveform: makeBufferedWaveform(bufferedSecToBins(30)),
    liveWaveform: makeLiveWaveform(8),
    speechActivity: makeSpeechActivity(bufferedSecToBins(30)),
    stableWaveform: makeStableMask(18),
    pendingWaveform: makePendingMask(18, bufferedSecToBins(30)),
  },
};
