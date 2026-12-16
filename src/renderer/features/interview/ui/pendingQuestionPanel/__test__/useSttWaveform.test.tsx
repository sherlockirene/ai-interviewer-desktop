// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useSttWaveform } from '../useSttWaveform';

type ProbeProps = Parameters<typeof useSttWaveform>[0];

let latestSnapshot: ReturnType<typeof useSttWaveform> | null = null;
let activeRoot: ReturnType<typeof createRoot> | null = null;

const HookProbe = (props: ProbeProps) => {
  latestSnapshot = useSttWaveform(props);
  return null;
};

const renderProbe = (props: ProbeProps) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  activeRoot = root;
  act(() => {
    root.render(React.createElement(HookProbe, props));
  });
  return {
    rerender: (nextProps: ProbeProps) => {
      act(() => {
        root.render(React.createElement(HookProbe, nextProps));
      });
    },
  };
};

afterEach(() => {
  if (activeRoot) {
    act(() => {
      activeRoot?.unmount();
    });
    activeRoot = null;
  }
  latestSnapshot = null;
});

describe('useSttWaveform', () => {
  it('uses authoritative waveform bins when provided', () => {
    renderProbe({
      sttState: 'capturing',
      sttAudioLevel: 0.1,
      sttSpeechActive: false,
      sttWindowBufferedSec: 10,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, (_, index) =>
        index === 10 ? 0.4 : 0
      ),
    });

    const snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Hook snapshot not captured');
    }
    expect(snapshot.cumulativeWaveform[10]).toBe(0.4);
    expect(snapshot.cumulativeWaveform.filter(value => value > 0)).toHaveLength(1);
  });

  it('resets cumulative waveform when stt returns idle', () => {
    const probe = renderProbe({
      sttState: 'capturing',
      sttAudioLevel: 0.2,
      sttSpeechActive: true,
      sttWindowBufferedSec: 3,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, () => 0.2),
    });

    probe.rerender({
      sttState: 'idle',
      sttAudioLevel: 0,
      sttSpeechActive: false,
      sttWindowBufferedSec: 0,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, () => 0),
    });

    const snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Hook snapshot not captured');
    }
    expect(snapshot.cumulativeWaveform.every(value => value === 0)).toBe(true);
    expect(snapshot.stableWaveform.every(value => value === false)).toBe(true);
    expect(snapshot.pendingWaveform.every(value => value === false)).toBe(true);
  });

  it('splits cumulative bins into stable and pending segments', () => {
    renderProbe({
      sttState: 'capturing',
      sttAudioLevel: 0.2,
      sttSpeechActive: true,
      sttWindowBufferedSec: 20,
      sttStableBufferedSec: 10,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, (_, index) =>
        index <= 15 ? 0.4 : 0
      ),
    });

    const snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Hook snapshot not captured');
    }
    expect(snapshot.stableWaveform[0]).toBe(true);
    expect(snapshot.stableWaveform[7]).toBe(true);
    expect(snapshot.pendingWaveform[7]).toBe(false);
    expect(snapshot.pendingWaveform[12]).toBe(true);
    expect(snapshot.pendingWaveform[24]).toBe(false);
  });

  it('advances stable frontier left-to-right and keeps pending after stable', () => {
    const probe = renderProbe({
      sttState: 'capturing',
      sttAudioLevel: 0.3,
      sttSpeechActive: true,
      sttWindowBufferedSec: 12,
      sttStableBufferedSec: 2,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, (_, index) =>
        index <= 10 ? 0.4 : 0
      ),
    });

    let snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Hook snapshot not captured');
    }
    expect(snapshot.stableWaveform[0]).toBe(true);
    expect(snapshot.stableWaveform[2]).toBe(false);
    expect(snapshot.pendingWaveform[0]).toBe(false);
    expect(snapshot.pendingWaveform[3]).toBe(true);

    probe.rerender({
      sttState: 'capturing',
      sttAudioLevel: 0.3,
      sttSpeechActive: true,
      sttWindowBufferedSec: 12,
      sttStableBufferedSec: 8,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, (_, index) =>
        index <= 10 ? 0.4 : 0
      ),
    });

    snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Hook snapshot not captured');
    }
    expect(snapshot.stableWaveform[6]).toBe(true);
    expect(snapshot.pendingWaveform[6]).toBe(false);
    expect(snapshot.pendingWaveform[7]).toBe(true);
  });

  it('pushes live bins from right edge and drifts old live bins to the left', () => {
    const probe = renderProbe({
      sttState: 'capturing',
      sttAudioLevel: 0.5,
      sttSpeechActive: true,
      sttWindowBufferedSec: 0,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, () => 0),
    });

    let snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Hook snapshot not captured');
    }
    expect(snapshot.liveWaveform[47]).toBeGreaterThan(0);

    probe.rerender({
      sttState: 'capturing',
      sttAudioLevel: 0.7,
      sttSpeechActive: true,
      sttWindowBufferedSec: 0,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, () => 0),
    });
    snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Hook snapshot not captured');
    }
    expect(snapshot.liveWaveform[47]).toBeGreaterThan(0);
    expect(snapshot.liveWaveform[46]).toBeGreaterThan(0);
  });

  it('keeps live waveform reactive to level even when speech flag is false', () => {
    const probe = renderProbe({
      sttState: 'capturing',
      sttAudioLevel: 0.55,
      sttSpeechActive: false,
      sttWindowBufferedSec: 0,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, () => 0),
    });

    let snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Hook snapshot not captured');
    }
    expect(snapshot.liveWaveform[47]).toBeGreaterThan(0);

    probe.rerender({
      sttState: 'capturing',
      sttAudioLevel: 0.8,
      sttSpeechActive: false,
      sttWindowBufferedSec: 0,
      sttWindowDurationSec: 60,
      sttWaveformBins: Array.from({ length: 48 }, () => 0),
    });
    snapshot = latestSnapshot;
    if (!snapshot) {
      throw new Error('Hook snapshot not captured');
    }
    expect(snapshot.liveWaveform[47]).toBeGreaterThan(snapshot.liveWaveform[46]);
    expect(snapshot.liveWaveform[46]).toBeGreaterThan(0);
  });

  it('keeps live trail drifting to the left before fully disappearing', () => {
    vi.useFakeTimers();
    try {
      const probe = renderProbe({
        sttState: 'capturing',
        sttAudioLevel: 0.9,
        sttSpeechActive: true,
        sttWindowBufferedSec: 0,
        sttWindowDurationSec: 60,
        sttWaveformBins: Array.from({ length: 48 }, () => 0),
      });

      for (let index = 0; index < 10; index += 1) {
        act(() => {
          vi.advanceTimersByTime(80);
        });
      }
      let snapshot = latestSnapshot;
      if (!snapshot) {
        throw new Error('Hook snapshot not captured');
      }
      expect(snapshot.liveWaveform[40]).toBeGreaterThan(0);

      probe.rerender({
        sttState: 'capturing',
        sttAudioLevel: 0,
        sttSpeechActive: false,
        sttWindowBufferedSec: 0,
        sttWindowDurationSec: 60,
        sttWaveformBins: Array.from({ length: 48 }, () => 0),
      });

      act(() => {
        vi.advanceTimersByTime(80 * 12);
      });
      snapshot = latestSnapshot;
      if (!snapshot) {
        throw new Error('Hook snapshot not captured');
      }
      const midLeftBand = snapshot.liveWaveform.slice(8, 30);
      expect(midLeftBand.some(value => value > 0)).toBe(true);
      expect(snapshot.liveWaveform[47]).toBeLessThan(0.08);

      act(() => {
        vi.advanceTimersByTime(80 * 120);
      });
      snapshot = latestSnapshot;
      if (!snapshot) {
        throw new Error('Hook snapshot not captured');
      }
      expect(snapshot.liveWaveform.some(value => value > 0.01)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('moves live trail with faster cadence to avoid right-edge stutter', () => {
    vi.useFakeTimers();
    try {
      const probe = renderProbe({
        sttState: 'capturing',
        sttAudioLevel: 0.85,
        sttSpeechActive: true,
        sttWindowBufferedSec: 0,
        sttWindowDurationSec: 60,
        sttWaveformBins: Array.from({ length: 48 }, () => 0),
      });

      probe.rerender({
        sttState: 'capturing',
        sttAudioLevel: 0,
        sttSpeechActive: false,
        sttWindowBufferedSec: 0,
        sttWindowDurationSec: 60,
        sttWaveformBins: Array.from({ length: 48 }, () => 0),
      });

      act(() => {
        vi.advanceTimersByTime(240);
      });

      const snapshot = latestSnapshot;
      if (!snapshot) {
        throw new Error('Hook snapshot not captured');
      }
      const activeCount = snapshot.liveWaveform.filter(value => value > 0.01).length;
      expect(activeCount).toBeGreaterThan(4);
      expect(snapshot.liveWaveform[47]).toBeLessThan(0.08);
    } finally {
      vi.useRealTimers();
    }
  });
});
