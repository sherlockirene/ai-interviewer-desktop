import * as React from 'react';

const CAPTURE_AUTO_COMMIT_STORAGE_KEY = 'stt.capture.autoCommit.enabled';
const SILENCE_AUDIO_LEVEL_THRESHOLD = 0.025;
const MIN_CAPTURE_AUTO_COMMIT_SILENCE_MS = 2000;
const AUTO_COMMIT_LOOP_INTERVAL_MS = 100;

type UsePendingAutoCommitInput = {
  sttState: string;
  sttCommitInFlight: boolean;
  effectiveCaptureBufferedSec: number;
  effectiveSttSpeechActive: boolean;
  effectiveSttAudioLevel: number;
  sttAutoCommitSilenceMs: number;
  onCommitWindow: () => void;
};

export const usePendingAutoCommit = (input: UsePendingAutoCommitInput) => {
  const {
    sttState,
    sttCommitInFlight,
    effectiveCaptureBufferedSec,
    effectiveSttSpeechActive,
    effectiveSttAudioLevel,
    sttAutoCommitSilenceMs,
    onCommitWindow,
  } = input;

  const [captureAutoCommitEnabled, setCaptureAutoCommitEnabled] =
    React.useState<boolean>(() => {
      if (typeof window === 'undefined') return false;
      return (
        window.localStorage.getItem(CAPTURE_AUTO_COMMIT_STORAGE_KEY) === '1'
      );
    });

  const autoCommitSilentStartAtRef = React.useRef<number | null>(null);
  const autoCommitLastTriggeredAtRef = React.useRef<number | null>(null);

  // Persist auto-commit preference
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      CAPTURE_AUTO_COMMIT_STORAGE_KEY,
      captureAutoCommitEnabled ? '1' : '0'
    );
  }, [captureAutoCommitEnabled]);

  // Auto-commit silence timer
  React.useEffect(() => {
    if (
      !captureAutoCommitEnabled ||
      sttState !== 'capturing' ||
      sttCommitInFlight ||
      effectiveCaptureBufferedSec <= 0
    ) {
      autoCommitSilentStartAtRef.current = null;
      return;
    }
    const silenceThresholdMs = Math.max(
      MIN_CAPTURE_AUTO_COMMIT_SILENCE_MS,
      sttAutoCommitSilenceMs
    );
    const timerId = window.setInterval(() => {
      const hasSpeech =
        effectiveSttSpeechActive ||
        effectiveSttAudioLevel > SILENCE_AUDIO_LEVEL_THRESHOLD;
      const now = Date.now();
      if (hasSpeech) {
        autoCommitSilentStartAtRef.current = null;
        return;
      }
      const silenceStartAt = autoCommitSilentStartAtRef.current;
      if (silenceStartAt === null) {
        autoCommitSilentStartAtRef.current = now;
        return;
      }
      const silenceDuration = now - silenceStartAt;
      if (silenceDuration < silenceThresholdMs) return;
      const lastTriggeredAt = autoCommitLastTriggeredAtRef.current;
      if (
        typeof lastTriggeredAt === 'number' &&
        now - lastTriggeredAt < silenceThresholdMs
      )
        return;
      autoCommitLastTriggeredAtRef.current = now;
      autoCommitSilentStartAtRef.current = null;
      onCommitWindow();
    }, AUTO_COMMIT_LOOP_INTERVAL_MS);
    return () => window.clearInterval(timerId);
  }, [
    captureAutoCommitEnabled,
    sttState,
    sttCommitInFlight,
    effectiveCaptureBufferedSec,
    effectiveSttSpeechActive,
    effectiveSttAudioLevel,
    sttAutoCommitSilenceMs,
    onCommitWindow,
  ]);

  return { captureAutoCommitEnabled, setCaptureAutoCommitEnabled };
};
