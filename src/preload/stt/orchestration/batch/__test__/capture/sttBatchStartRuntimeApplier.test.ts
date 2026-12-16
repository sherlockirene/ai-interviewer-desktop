// Tests for start-runtime applier in STT batch controller.
import { describe, expect, it, vi } from 'vitest';
import { applySttBatchStartRuntime } from '../../capture/startRuntimeApplier';

describe('startRuntimeApplier', () => {
  it('applies resolved runtime configs and updates dependencies', () => {
    const setTuningConfig = vi.fn();
    const setSentenceWindowConfig = vi.fn();
    const setSentenceVadConfig = vi.fn();
    const setOnlineProcessing = vi.fn();
    const setRefineAnalyzer = vi.fn();
    const applySentenceVad = vi.fn();
    const setBufferMaxSeconds = vi.fn();

    const createOnlineProcessing = vi.fn().mockReturnValue('online-processing');

    applySttBatchStartRuntime({
      startRuntimeConfig: {
        tuningConfig: {
          eventDrivenEnabled: true,
          sileroRefineEnabled: true,
          preRollMs: 220,
          hangoverMs: 360,
          mergeGapMs: 280,
        } as any,
        sentenceWindowConfig: {
          windowSeconds: 45,
          trimLeadingSilence: true,
          minSpeechMs: 280,
        },
        sentenceVadConfig: {
          engine: 'silero',
          compactEnabled: true,
        },
        captureSource: 'device',
      },
      setTuningConfig,
      setSentenceWindowConfig,
      setSentenceVadConfig,
      resetRefineHealth: vi.fn(),
      applySentenceVad,
      setBufferMaxSeconds,
      createOnlineProcessing,
      setOnlineProcessing,
      setRefineAnalyzer,
    });

    expect(setTuningConfig).toHaveBeenCalledTimes(1);
    expect(setSentenceWindowConfig).toHaveBeenCalledWith(
      expect.objectContaining({ windowSeconds: 45 })
    );
    expect(setSentenceVadConfig).toHaveBeenCalledWith(
      expect.objectContaining({ engine: 'silero' })
    );
    expect(setBufferMaxSeconds).toHaveBeenCalledWith(45);
    expect(createOnlineProcessing).toHaveBeenCalledWith({
      maxSeconds: 45,
      source: 'device',
      sileroRefineEnabled: true,
      minSpeechMs: 280,
      preRollMs: 220,
      hangoverMs: 360,
      mergeGapMs: 280,
    });
    expect(setOnlineProcessing).toHaveBeenCalledWith('online-processing');
    expect(setRefineAnalyzer).toHaveBeenCalledWith({
      source: 'device',
      minSpeechMs: 280,
    });
  });
});
