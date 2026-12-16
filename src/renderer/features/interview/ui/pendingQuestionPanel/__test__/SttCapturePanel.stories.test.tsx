// @vitest-environment jsdom
// Tests for SttCapturePanel stories - WYSIWYG verification
import * as React from 'react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { SttCapturePanel } from '../SttCapturePanel';
import { PendingQuestionPanel } from 'renderer/features/interview/ui';
import {
  __resetSttLevelTelemetryStoreForTests,
  publishSttLevelTelemetry,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';

// Import story configs
import storiesMeta, {
  Capturing,
  CapturingWithPreview,
  MixedSpeechActivity,
  Retry,
  Sending,
  RefinePatchedReplace,
  RefinePatchedDrop,
  LayeredStablePendingLive,
} from '../__storybooks__/SttCapturePanel.stories';
import {
  SttCaptureActive as PQSttCaptureActive,
  SttCaptureSilenceBand as PQSttCaptureSilenceBand,
  SttCommitRetry as PQSttCommitRetry,
} from '../__storybooks__/PendingQuestionPanel.stories';

declare global {
  interface Window {
    __STT_WAVEFORM_RENDERER__?: 'canvas' | 'dom';
  }
}

const STT_WAVE_BIN_COUNT = 48;

// ============================ Helpers ============================

/** Merge meta default args with story-specific args */
function getStoryArgs(
  story: { args?: Record<string, unknown> }
): Record<string, unknown> {
  return { ...storiesMeta.args, ...(story.args ?? {}) };
}

/**
 * Check if an array of numbers matches the exact baseWaveform sine pattern.
 * baseWaveform = Math.max(0.08, Math.sin(ratio * PI) * 0.92)
 */
function isPerfectSine(arr: number[]): boolean {
  if (arr.length < 3) return false;
  for (let idx = 0; idx < arr.length; idx += 1) {
    const ratio = idx / (arr.length - 1);
    const expected = Math.max(0.08, Math.sin(ratio * Math.PI) * 0.92);
    if (Math.abs(arr[idx] - expected) > 0.05) return false;
  }
  return true;
}

/**
 * Check that a cumulative waveform is sparse (has zeros on the right)
 * and the non-zero region is a single contiguous block.
 */
function isSparseContiguousCumulative(arr: number[]): boolean {
  if (arr.length !== STT_WAVE_BIN_COUNT) return false;
  const hasZeros = arr.some(v => v === 0);
  if (!hasZeros) return false;

  const firstNonZero = arr.findIndex(v => v > 0);
  if (firstNonZero === -1) return false; // all zeros

  let lastNonZero = -1;
  for (let idx = 0; idx < arr.length; idx += 1) {
    if (arr[idx] > 0) lastNonZero = idx;
  }

  // Must be contiguous: no zeros between first and last non-zero
  for (let idx = firstNonZero; idx <= lastNonZero; idx += 1) {
    if (arr[idx] === 0) return false;
  }

  // Must have a meaningful block (at least 3 bins)
  if (lastNonZero - firstNonZero < 2) return false;

  return true;
}

/**
 * Check if the non-zero region of an array forms a sine arch
 * (monotonic increase then decrease, like a partial sine wave).
 * Catches LayeredStablePendingLive's current cumulativeWaveform.
 */
function isSineArch(arr: number[], peakValue = 0.8): boolean {
  const firstNonZero = arr.findIndex(v => v > 0);
  if (firstNonZero < 0) return false;
  let lastNonZero = -1;
  for (let idx = 0; idx < arr.length; idx += 1) {
    if (arr[idx] > 0) lastNonZero = idx;
  }
  if (lastNonZero <= firstNonZero) return false;

  const rangeLen = lastNonZero - firstNonZero;
  for (let idx = firstNonZero; idx <= lastNonZero; idx += 1) {
    const ratio = (idx - firstNonZero) / rangeLen;
    const expected = Math.max(0.08, Math.sin(ratio * Math.PI) * peakValue);
    if (Math.abs(arr[idx] - expected) > 0.1) return false;
  }
  return true;
}

/**
 * Check that speechActivity has a single contiguous true region
 * (not all-true, not checkerboard).
 */
function isContiguousSpeechActivity(arr: boolean[]): boolean {
  if (arr.length !== STT_WAVE_BIN_COUNT) return false;
  const trueCount = arr.filter(Boolean).length;
  if (trueCount === 0 || trueCount === arr.length) return false;

  const firstTrue = arr.indexOf(true);
  let lastTrue = -1;
  for (let idx = 0; idx < arr.length; idx += 1) {
    if (arr[idx]) lastTrue = idx;
  }

  for (let idx = firstTrue; idx <= lastTrue; idx += 1) {
    if (!arr[idx]) return false;
  }
  return true;
}

// ============================ Cleanup ============================

afterEach(() => {
  // Properly unmount React components to cancel pending RAF/timers
  cleanup();
  delete (window as any).__STT_WAVEFORM_RENDERER__;
  __resetSttLevelTelemetryStoreForTests();
  vi.restoreAllMocks();
});

// ================================================================
//  1) CANVAS RENDERING
//  Each SttCapturePanel story should render <canvas>, not DOM bins
// ================================================================

describe('SttCapturePanel story canvas rendering', () => {
  beforeEach(() => {
    // Simulate storybook environment: auto resolves to canvas
    (window as any).__STT_WAVEFORM_RENDERER__ = 'canvas';
  });

  it.each([
    ['Capturing', Capturing],
    ['CapturingWithPreview', CapturingWithPreview],
    ['MixedSpeechActivity', MixedSpeechActivity],
    ['Retry', Retry],
    ['Sending', Sending],
    ['RefinePatchedReplace', RefinePatchedReplace],
    ['RefinePatchedDrop', RefinePatchedDrop],
    ['LayeredStablePendingLive', LayeredStablePendingLive],
  ] as const)(
    '%s renders <canvas> not DOM <span> bins',
    (_name, story) => {
      const args = getStoryArgs(story);
      const { container } = render(
        React.createElement(SttCapturePanel, args as any)
      );

      expect(
        container.querySelector(
          '[data-testid="pending-stt-waveform-canvas"]'
        )
      ).not.toBeNull();

      expect(
        container.querySelectorAll(
          '[data-testid="pending-stt-wave-bin"]'
        ).length
      ).toBe(0);
    }
  );
});

// ================================================================
//  2) WAVEFORM DATA REALISM
//  Each story should provide realistic waveform data
// ================================================================

describe('SttCapturePanel story waveform data realism', () => {
  describe('Capturing', () => {
    const args = getStoryArgs(Capturing);

    it('cumulativeWaveform is not a perfect sine and has realistic shape', () => {
      const wf = args.cumulativeWaveform as number[];
      expect(isPerfectSine(wf)).toBe(false);
      expect(isSparseContiguousCumulative(wf)).toBe(true);
    });

    it('liveWaveform has non-zero values', () => {
      const lw = args.liveWaveform as number[];
      expect(lw.some(v => v > 0)).toBe(true);
    });

    it('speechActivity has contiguous true region', () => {
      const sa = args.speechActivity as boolean[];
      expect(isContiguousSpeechActivity(sa)).toBe(true);
    });

    it('provides stableWaveform and pendingWaveform arrays', () => {
      const sw = args.stableWaveform as boolean[] | undefined;
      const pw = args.pendingWaveform as boolean[] | undefined;
      expect(Array.isArray(sw)).toBe(true);
      expect(Array.isArray(pw)).toBe(true);
      expect(sw).toHaveLength(STT_WAVE_BIN_COUNT);
      expect(pw).toHaveLength(STT_WAVE_BIN_COUNT);
    });
  });

  describe('CapturingWithPreview', () => {
    const args = getStoryArgs(CapturingWithPreview);

    it('cumulativeWaveform has realistic shape', () => {
      expect(
        isPerfectSine(args.cumulativeWaveform as number[])
      ).toBe(false);
      expect(
        isSparseContiguousCumulative(args.cumulativeWaveform as number[])
      ).toBe(true);
    });

    it('liveWaveform has non-zero values', () => {
      expect(
        (args.liveWaveform as number[]).some(v => v > 0)
      ).toBe(true);
    });

    it('speechActivity has contiguous true region', () => {
      expect(
        isContiguousSpeechActivity(args.speechActivity as boolean[])
      ).toBe(true);
    });
  });

  describe('MixedSpeechActivity', () => {
    const args = getStoryArgs(MixedSpeechActivity);

    it('speechActivity has contiguous true region (not checkerboard)', () => {
      expect(
        isContiguousSpeechActivity(args.speechActivity as boolean[])
      ).toBe(true);
    });

    it('cumulativeWaveform has realistic shape', () => {
      expect(
        isPerfectSine(args.cumulativeWaveform as number[])
      ).toBe(false);
      expect(
        isSparseContiguousCumulative(args.cumulativeWaveform as number[])
      ).toBe(true);
    });
  });

  describe('Retry', () => {
    const args = getStoryArgs(Retry);

    it('cumulativeWaveform has realistic shape', () => {
      expect(
        isPerfectSine(args.cumulativeWaveform as number[])
      ).toBe(false);
      expect(
        isSparseContiguousCumulative(args.cumulativeWaveform as number[])
      ).toBe(true);
    });

    it('provides stableWaveform and pendingWaveform arrays', () => {
      expect(
        Array.isArray(args.stableWaveform as boolean[] | undefined)
      ).toBe(true);
      expect(
        Array.isArray(args.pendingWaveform as boolean[] | undefined)
      ).toBe(true);
    });
  });

  describe('Sending', () => {
    const args = getStoryArgs(Sending);

    it('cumulativeWaveform has realistic shape', () => {
      expect(
        isPerfectSine(args.cumulativeWaveform as number[])
      ).toBe(false);
      expect(
        isSparseContiguousCumulative(args.cumulativeWaveform as number[])
      ).toBe(true);
    });

    it('provides stableWaveform and pendingWaveform arrays', () => {
      expect(
        Array.isArray(args.stableWaveform as boolean[] | undefined)
      ).toBe(true);
      expect(
        Array.isArray(args.pendingWaveform as boolean[] | undefined)
      ).toBe(true);
    });
  });

  describe('RefinePatchedReplace', () => {
    const args = getStoryArgs(RefinePatchedReplace);

    it('cumulativeWaveform has realistic shape', () => {
      expect(
        isPerfectSine(args.cumulativeWaveform as number[])
      ).toBe(false);
      expect(
        isSparseContiguousCumulative(args.cumulativeWaveform as number[])
      ).toBe(true);
    });

    it('provides stableWaveform array', () => {
      expect(
        Array.isArray(args.stableWaveform as boolean[] | undefined)
      ).toBe(true);
    });
  });

  describe('RefinePatchedDrop', () => {
    const args = getStoryArgs(RefinePatchedDrop);

    it('cumulativeWaveform has realistic shape', () => {
      expect(
        isPerfectSine(args.cumulativeWaveform as number[])
      ).toBe(false);
      expect(
        isSparseContiguousCumulative(args.cumulativeWaveform as number[])
      ).toBe(true);
    });
  });

  describe('LayeredStablePendingLive', () => {
    const args = getStoryArgs(LayeredStablePendingLive);

    it('cumulativeWaveform is not a sine arch', () => {
      const wf = args.cumulativeWaveform as number[];
      // This catches LayeredStablePendingLive's current partial sine
      expect(isSineArch(wf)).toBe(false);
      expect(isSparseContiguousCumulative(wf)).toBe(true);
    });
  });
});

// ================================================================
//  3) PENDING QUESTION PANEL STORIES - NON-EMPTY WAVEFORM
//  Stories with capturing state + buffered sec should show content
// ================================================================

describe('PendingQuestionPanel story waveform content', () => {
  const renderPQ = (props: Record<string, unknown>) => {
    const { container } = render(
      React.createElement(PendingQuestionPanel, props as any)
    );
    return container;
  };

  it('SttCaptureActive has non-zero active waveform bins', () => {
    const args = PQSttCaptureActive.args ?? {};

    // Publish telemetry matching the story's scenario
    act(() => {
      publishSttLevelTelemetry({
        level: 0.52,
        speechActive: true,
        bufferedSeconds: 18,
        cloudBufferedSeconds: 18,
        waveformBins: Array.from({ length: STT_WAVE_BIN_COUNT }, (_, i) =>
          i < 14 ? 0.45 + Math.random() * 0.3 : 0
        ),
      });
    });

    const container = renderPQ(args);

    const activeBins = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    );
    expect(activeBins.length).toBeGreaterThan(0);
  });

  it('SttCaptureSilenceBand has non-zero active waveform bins', () => {
    const args = PQSttCaptureSilenceBand.args ?? {};

    act(() => {
      publishSttLevelTelemetry({
        level: 0.16,
        speechActive: false,
        bufferedSeconds: 37,
        cloudBufferedSeconds: 37,
        waveformBins: Array.from({ length: STT_WAVE_BIN_COUNT }, (_, i) =>
          i < 29 ? 0.35 + Math.random() * 0.25 : 0
        ),
      });
    });

    const container = renderPQ(args);

    const activeBins = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    );
    expect(activeBins.length).toBeGreaterThan(0);
  });

  it('SttCommitRetry has non-zero active waveform bins', () => {
    const args = PQSttCommitRetry.args ?? {};

    act(() => {
      publishSttLevelTelemetry({
        level: 0.44,
        speechActive: true,
        bufferedSeconds: 24,
        cloudBufferedSeconds: 24,
        waveformBins: Array.from({ length: STT_WAVE_BIN_COUNT }, (_, i) =>
          i < 19 ? 0.4 + Math.random() * 0.3 : 0
        ),
      });
    });

    const container = renderPQ(args);

    expect(
      container.querySelector(
        '[data-testid="pending-stt-capture-panel"]'
      )
    ).not.toBeNull();

    const activeBins = container.querySelectorAll(
      '[data-testid="pending-stt-wave-bin"][data-cumulative-active="true"]'
    );
    expect(activeBins.length).toBeGreaterThan(0);
  });
});
