// Tests for STT batch capture chunk handler.
import { describe, expect, it, vi } from 'vitest';
import type { AudioChunk } from 'shared/audio/types';
import { createSttBatchCaptureChunkHandler } from '../../capture/captureChunkHandler';

const createChunk = (): AudioChunk => ({
  data: new Int16Array([1, 2, 3, 4]),
  format: {
    sampleRate: 16_000,
    channels: 1,
    bitDepth: 16,
  },
  source: 'system',
  timestamp: Date.now(),
});

const createLevelChunk = (sample: number): AudioChunk => ({
  data: new Int16Array([sample, sample, sample, sample]),
  format: {
    sampleRate: 16_000,
    channels: 1,
    bitDepth: 16,
  },
  source: 'system',
  timestamp: Date.now(),
});

describe('captureChunkHandler', () => {
  it('forks normalized PCM to audio evidence capture before VAD filtering', () => {
    const appendEvidenceChunk = vi.fn();
    const normalizedChunk: AudioChunk = {
      ...createChunk(),
      data: new Int16Array([7, 8]),
      source: 'device',
    };
    const { handleChunk } = createSttBatchCaptureChunkHandler({
      isListening: () => true,
      getSessionMode: () => 'continuous_stream',
      appendBuffer: vi.fn(),
      appendEvidenceChunk,
      getResampleStats: () => ({
        inputSampleRate: null,
        normalizedSampleRate: null,
        resampledFrames: 0,
        droppedFrames: 0,
      }),
      setResampleStats: vi.fn(),
      getTimelineCursorMs: () => 0,
      setTimelineCursorMs: vi.fn(),
      timelineChunks: [],
      sentenceWindowSeconds: () => 60,
      onlineVadProcess: () => [],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      emitTelemetry: vi.fn(),
      shouldForceResample: () => true,
      resampleChunk: () => ({
        chunk: normalizedChunk,
        inputSampleRate: 48_000,
        inputFrames: 4,
        outputFrames: normalizedChunk.data.length,
        droppedFrames: 0,
      }),
    });

    handleChunk(createLevelChunk(0));

    expect(appendEvidenceChunk).toHaveBeenCalledWith(normalizedChunk);
  });

  it('skips processing when listener is inactive', () => {
    const appendBuffer = vi.fn();
    const emitTelemetry = vi.fn();
    const { handleChunk: handler } = createSttBatchCaptureChunkHandler({
      isListening: () => false,
      getSessionMode: () => 'continuous_stream',
      appendBuffer,
      getResampleStats: () => ({
        inputSampleRate: null,
        normalizedSampleRate: null,
        resampledFrames: 0,
        droppedFrames: 0,
      }),
      setResampleStats: vi.fn(),
      getTimelineCursorMs: () => 0,
      setTimelineCursorMs: vi.fn(),
      timelineChunks: [],
      sentenceWindowSeconds: () => 60,
      onlineVadProcess: () => [],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      emitTelemetry,
      shouldForceResample: () => false,
      resampleChunk: () => {
        throw new Error('should not resample');
      },
    });

    handler(createLevelChunk(2000));
    expect(appendBuffer).not.toHaveBeenCalled();
    expect(emitTelemetry).not.toHaveBeenCalled();
  });

  it('processes tencent chunk and appends cloud segment when event-driven off', () => {
    const appendBuffer = vi.fn();
    const appendCloudSegment = vi.fn();
    const emitTelemetry = vi.fn();
    const timelineChunks: Array<{ startMs: number; endMs: number; samples: Int16Array }> = [];
    let timelineCursorMs = 0;

    const { handleChunk: handler } = createSttBatchCaptureChunkHandler({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      appendBuffer,
      getResampleStats: () => ({
        inputSampleRate: null,
        normalizedSampleRate: null,
        resampledFrames: 0,
        droppedFrames: 0,
      }),
      setResampleStats: vi.fn(),
      getTimelineCursorMs: () => timelineCursorMs,
      setTimelineCursorMs: (value: number) => {
        timelineCursorMs = value;
      },
      timelineChunks,
      sentenceWindowSeconds: () => 60,
      onlineVadProcess: () => [{ startMs: 0, endMs: 10 }],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment,
      emitTelemetry,
      shouldForceResample: () => false,
      resampleChunk: () => {
        throw new Error('should not resample');
      },
    });

    const speechChunk = createLevelChunk(2000);
    handler(speechChunk);

    expect(appendBuffer).toHaveBeenCalledTimes(1);
    expect(appendCloudSegment).toHaveBeenCalledTimes(1);
    expect(emitTelemetry).toHaveBeenCalledTimes(1);
    expect(timelineChunks.length).toBe(1);
    expect(timelineChunks[0]?.samples).toBe(speechChunk.data);
  });

  it('uses adaptive gate to avoid noisy false positives and detect speech bursts', () => {
    const speechActiveHistory: boolean[] = [];
    const { handleChunk: handler } = createSttBatchCaptureChunkHandler({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      appendBuffer: vi.fn(),
      getResampleStats: () => ({
        inputSampleRate: null,
        normalizedSampleRate: null,
        resampledFrames: 0,
        droppedFrames: 0,
      }),
      setResampleStats: vi.fn(),
      getTimelineCursorMs: () => 0,
      setTimelineCursorMs: vi.fn(),
      timelineChunks: [],
      sentenceWindowSeconds: () => 60,
      onlineVadProcess: (input: { tsMs: number; speechActive: boolean }) => {
        speechActiveHistory.push(input.speechActive);
        return [];
      },
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      emitTelemetry: vi.fn(),
      shouldForceResample: () => false,
      adaptiveGateEnabled: () => true,
      resampleChunk: () => {
        throw new Error('should not resample');
      },
    } as any);

    for (let i = 0; i < 12; i += 1) {
      handler(createLevelChunk(1_100));
    }
    handler(createLevelChunk(4_000));

    expect(speechActiveHistory.length).toBe(13);
    expect(speechActiveHistory.slice(0, 12).every(value => value === false)).toBe(
      true
    );
    expect(speechActiveHistory[12]).toBe(true);
  });

  it('emits speech-active telemetry when energy gate is disabled', () => {
    const emitTelemetry = vi.fn();
    const { handleChunk: handler } = createSttBatchCaptureChunkHandler({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      appendBuffer: vi.fn(),
      getResampleStats: () => ({
        inputSampleRate: null,
        normalizedSampleRate: null,
        resampledFrames: 0,
        droppedFrames: 0,
      }),
      setResampleStats: vi.fn(),
      getTimelineCursorMs: () => 0,
      setTimelineCursorMs: vi.fn(),
      timelineChunks: [],
      sentenceWindowSeconds: () => 60,
      onlineVadProcess: () => [],
      eventDrivenEnabled: () => false,
      energyGateEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      emitTelemetry,
      shouldForceResample: () => false,
      resampleChunk: () => {
        throw new Error('should not resample');
      },
    } as any);

    handler(createLevelChunk(10));
    handler(createLevelChunk(20));

    expect(emitTelemetry).toHaveBeenNthCalledWith(1, {
      level: expect.any(Number),
      speechActive: true,
    });
    expect(emitTelemetry).toHaveBeenNthCalledWith(2, {
      level: expect.any(Number),
      speechActive: true,
    });
  });

  it('bypasses vad segmentation and appends raw chunks to cloud when energy gate is disabled', () => {
    const appendCloudSegment = vi.fn();
    const onlineVadProcess = vi.fn().mockReturnValue([]);
    const timelineChunks: Array<{ startMs: number; endMs: number; samples: Int16Array }> = [];
    let timelineCursorMs = 0;
    const { handleChunk: handler } = createSttBatchCaptureChunkHandler({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      appendBuffer: vi.fn(),
      getResampleStats: () => ({
        inputSampleRate: null,
        normalizedSampleRate: null,
        resampledFrames: 0,
        droppedFrames: 0,
      }),
      setResampleStats: vi.fn(),
      getTimelineCursorMs: () => timelineCursorMs,
      setTimelineCursorMs: (value: number) => {
        timelineCursorMs = value;
      },
      timelineChunks,
      sentenceWindowSeconds: () => 60,
      onlineVadProcess,
      eventDrivenEnabled: () => false,
      energyGateEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment,
      emitTelemetry: vi.fn(),
      shouldForceResample: () => false,
      resampleChunk: () => {
        throw new Error('should not resample');
      },
    } as any);

    const firstChunk = createLevelChunk(2);
    const secondChunk = createLevelChunk(3);
    handler(firstChunk);
    handler(secondChunk);

    expect(onlineVadProcess).not.toHaveBeenCalled();
    expect(appendCloudSegment).toHaveBeenCalledTimes(2);
    expect(appendCloudSegment.mock.calls[0]?.[0]).toBe(firstChunk.data);
    expect(appendCloudSegment.mock.calls[1]?.[0]).toBe(secondChunk.data);
    expect(timelineChunks).toHaveLength(0);
  });

  it('does not append low-energy VAD segments when energy gate is enabled', () => {
    const appendCloudSegment = vi.fn();
    const { handleChunk: handler } = createSttBatchCaptureChunkHandler({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      appendBuffer: vi.fn(),
      getResampleStats: () => ({
        inputSampleRate: null,
        normalizedSampleRate: null,
        resampledFrames: 0,
        droppedFrames: 0,
      }),
      setResampleStats: vi.fn(),
      getTimelineCursorMs: () => 0,
      setTimelineCursorMs: vi.fn(),
      timelineChunks: [],
      sentenceWindowSeconds: () => 60,
      onlineVadProcess: () => [{ startMs: 0, endMs: 10 }],
      eventDrivenEnabled: () => false,
      energyGateEnabled: () => true,
      adaptiveGateEnabled: () => true,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment,
      emitTelemetry: vi.fn(),
      shouldForceResample: () => false,
      resampleChunk: () => {
        throw new Error('should not resample');
      },
    } as any);

    handler(createLevelChunk(20));

    expect(appendCloudSegment).not.toHaveBeenCalled();
  });
});
