import * as React from 'react';
import {
  clamp01,
  normalizeWaveformBins,
  resolvePendingMask,
  resolveStableMaskFromSeconds,
  STT_WAVE_BIN_COUNT,
} from './waveformSemantics';

type PendingSttState = 'idle' | 'capturing' | 'error';

type UseSttWaveformInput = {
  sttState: PendingSttState;
  sttAudioLevel: number;
  sttSpeechActive: boolean;
  sttWindowBufferedSec: number;
  sttStableBufferedSec?: number;
  sttWindowDurationSec: number;
  sttWaveformBins?: number[];
  sttRefineState?: 'idle' | 'running' | 'patched' | 'degraded';
  sttRefinePatchBins?: {
    start: number;
    end: number;
    kind: 'drop' | 'tighten' | 'unchanged';
  };
};

type UseSttWaveformOutput = {
  cumulativeWaveform: number[];
  liveWaveform: number[];
  speechActivity: boolean[];
  stableWaveform: boolean[];
  pendingWaveform: boolean[];
};

const LIVE_WAVE_TICK_INTERVAL_MS = 24;
const LIVE_INPUT_EPSILON = 0.02;
const LIVE_LEVEL_FALLBACK_THRESHOLD = 0.25;
const LIVE_WAVE_RELEASE_FACTOR = 0.5;
const LIVE_WAVE_CLEAR_EPSILON = 0.015;

const EMPTY_WAVEFORM = Array.from({ length: STT_WAVE_BIN_COUNT }, () => 0);
const EMPTY_ACTIVITY = Array.from({ length: STT_WAVE_BIN_COUNT }, () => false);

const hasNonZero = (values: number[]): boolean => {
  for (const value of values) {
    if (value > 0) {
      return true;
    }
  }
  return false;
};

export const useSttWaveform = ({
  sttState,
  sttAudioLevel,
  sttSpeechActive,
  sttWindowBufferedSec,
  sttStableBufferedSec,
  sttWindowDurationSec,
  sttWaveformBins,
}: UseSttWaveformInput): UseSttWaveformOutput => {
  const [liveWaveform, setLiveWaveform] = React.useState<number[]>(() =>
    [...EMPTY_WAVEFORM]
  );
  const [decayArmed, setDecayArmed] = React.useState(false);
  const liveTargetLevelRef = React.useRef(0);
  const liveEnvelopeLevelRef = React.useRef(0);

  const durationSec = Math.max(1, sttWindowDurationSec);
  const cumulativeWaveform = React.useMemo(() => {
    if (sttState !== 'capturing') {
      return [...EMPTY_WAVEFORM];
    }
    return normalizeWaveformBins(sttWaveformBins);
  }, [sttState, sttWaveformBins]);

  const stableWaveform = React.useMemo(
    () =>
      resolveStableMaskFromSeconds({
        stableSec: sttStableBufferedSec,
        durationSec,
        active: sttState === 'capturing',
      }),
    [sttState, sttStableBufferedSec, durationSec]
  );
  const pendingWaveform = React.useMemo(() => {
    return resolvePendingMask({
      cumulative: cumulativeWaveform,
      stableMask: stableWaveform,
    });
  }, [cumulativeWaveform, stableWaveform]);

  const speechActivity = React.useMemo(() => {
    const next = cumulativeWaveform.map(value => value > 0);
    if (sttState !== 'capturing' || !sttSpeechActive) {
      return next;
    }
    const bufferedSec = Math.max(0, Math.min(durationSec, sttWindowBufferedSec));
    const index = Math.min(
      STT_WAVE_BIN_COUNT - 1,
      Math.max(
        0,
        Math.floor((bufferedSec / durationSec) * (STT_WAVE_BIN_COUNT - 1))
      )
    );
    next[index] = true;
    return next;
  }, [
    cumulativeWaveform,
    sttState,
    sttSpeechActive,
    sttWindowBufferedSec,
    durationSec,
  ]);

  React.useEffect(() => {
    if (sttState !== 'capturing') {
      setLiveWaveform(state => (hasNonZero(state) ? [...EMPTY_WAVEFORM] : state));
      setDecayArmed(false);
      liveTargetLevelRef.current = 0;
      liveEnvelopeLevelRef.current = 0;
      return;
    }
    const normalizedLevel = clamp01(sttAudioLevel);
    const hasLiveInput =
      (sttSpeechActive && normalizedLevel > LIVE_INPUT_EPSILON) ||
      normalizedLevel >= LIVE_LEVEL_FALLBACK_THRESHOLD;
    liveTargetLevelRef.current = hasLiveInput ? normalizedLevel : 0;
    if (!hasLiveInput) {
      return;
    }
    liveEnvelopeLevelRef.current = Math.max(
      liveEnvelopeLevelRef.current,
      normalizedLevel
    );
    setDecayArmed(previous => (previous ? previous : true));
    setLiveWaveform(state => {
      const next = state.slice(1);
      next.push(normalizedLevel);
      return next;
    });
  }, [sttState, sttAudioLevel, sttSpeechActive]);

  React.useEffect(() => {
    if (sttState !== 'capturing' || !decayArmed) {
      return;
    }
    const timerId = window.setInterval(() => {
      let shouldDisarm = false;
      setLiveWaveform(state => {
        if (!hasNonZero(state)) {
          shouldDisarm = true;
          return state;
        }
        const targetLevel = liveTargetLevelRef.current;
        const currentEnvelope = liveEnvelopeLevelRef.current;
        const nextEnvelope =
          targetLevel >= currentEnvelope
            ? targetLevel
            : currentEnvelope * LIVE_WAVE_RELEASE_FACTOR <= LIVE_WAVE_CLEAR_EPSILON
              ? 0
              : currentEnvelope * LIVE_WAVE_RELEASE_FACTOR;
        liveEnvelopeLevelRef.current = nextEnvelope;
        const next = state.slice(1);
        next.push(nextEnvelope);
        if (!hasNonZero(next)) {
          shouldDisarm = true;
        }
        return next;
      });
      if (shouldDisarm && decayArmed) {
        setDecayArmed(false);
      }
    }, LIVE_WAVE_TICK_INTERVAL_MS);
    return () => {
      window.clearInterval(timerId);
    };
  }, [decayArmed, sttState]);

  return {
    cumulativeWaveform,
    liveWaveform,
    speechActivity,
    stableWaveform,
    pendingWaveform,
  };
};
