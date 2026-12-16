// Tests for STT batch session lifecycle orchestration.
import { describe, expect, it, vi } from 'vitest';
import { createSttBatchSessionLifecycle } from '../../infra/sessionLifecycle';

describe('sessionLifecycle', () => {
  it('rejects openai start without api key', async () => {
    const lifecycle = createSttBatchSessionLifecycle({
      canStart: () => false,
      getProviderId: () => 'openai',
      getSessionMode: () => 'continuous_stream',
      getActiveLanguage: () => undefined,
      setActiveLanguage: vi.fn(),
      isListening: () => false,
      setListening: vi.fn(),
      prepareBeforeStart: vi.fn(),
      applyStartRuntime: vi.fn(),
      session: {
        onData: vi.fn(),
        offData: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      },
      handleChunk: vi.fn(),
      resolveCaptureConfig: vi.fn(),
      mapCaptureError: vi.fn(),
      startFallbackRefineTimer: vi.fn(),
      stopFallbackRefineTimer: vi.fn(),
      startPartialTimer: vi.fn(),
      clearPartialTimer: vi.fn(),
      cancelPendingRequests: vi.fn(),
      runFinalTranscription: vi.fn(),
      releaseActivePreview: vi.fn(),
      resetAfterStop: vi.fn(),
      logInfo: vi.fn(),
      logWarn: vi.fn(),
    });

    await expect(lifecycle.start()).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('cleans up when session.start fails', async () => {
    const offData = vi.fn();
    const setListening = vi.fn();
    const mapCaptureError = vi.fn().mockReturnValue(new Error('mapped'));
    const lifecycle = createSttBatchSessionLifecycle({
      canStart: () => true,
      getProviderId: () => 'tencent-asr',
      getSessionMode: () => 'sentence_window_commit',
      getActiveLanguage: () => undefined,
      setActiveLanguage: vi.fn(),
      isListening: () => false,
      setListening,
      prepareBeforeStart: vi.fn(),
      applyStartRuntime: vi.fn(),
      session: {
        onData: vi.fn(),
        offData,
        start: vi.fn().mockRejectedValue(new Error('boom')),
        stop: vi.fn(),
      },
      handleChunk: vi.fn(),
      resolveCaptureConfig: vi.fn().mockReturnValue({ mode: 'system' }),
      mapCaptureError,
      startFallbackRefineTimer: vi.fn(),
      stopFallbackRefineTimer: vi.fn(),
      startPartialTimer: vi.fn(),
      clearPartialTimer: vi.fn(),
      cancelPendingRequests: vi.fn(),
      runFinalTranscription: vi.fn(),
      releaseActivePreview: vi.fn(),
      resetAfterStop: vi.fn(),
      logInfo: vi.fn(),
      logWarn: vi.fn(),
    });

    await expect(lifecycle.start()).rejects.toThrow('mapped');
    expect(offData).toHaveBeenCalledTimes(1);
    expect(setListening).toHaveBeenCalledWith(false);
    expect(mapCaptureError).toHaveBeenCalledTimes(1);
  });

  it('runs stop cleanup and final transcription for openai', async () => {
    let listening = true;
    const clearPartialTimer = vi.fn();
    const cancelPendingRequests = vi.fn();
    const runFinalTranscription = vi.fn().mockResolvedValue(undefined);
    const resetAfterStop = vi.fn();
    const lifecycle = createSttBatchSessionLifecycle({
      canStart: () => true,
      getProviderId: () => 'openai',
      getSessionMode: () => 'continuous_stream',
      getActiveLanguage: () => undefined,
      setActiveLanguage: vi.fn(),
      isListening: () => listening,
      setListening: value => {
        listening = value;
      },
      prepareBeforeStart: vi.fn(),
      applyStartRuntime: vi.fn(),
      session: {
        onData: vi.fn(),
        offData: vi.fn(),
        start: vi.fn(),
        stop: vi.fn().mockResolvedValue(undefined),
      },
      handleChunk: vi.fn(),
      resolveCaptureConfig: vi.fn(),
      mapCaptureError: vi.fn(),
      startFallbackRefineTimer: vi.fn(),
      stopFallbackRefineTimer: vi.fn(),
      startPartialTimer: vi.fn(),
      clearPartialTimer,
      runFinalTranscription,
      cancelPendingRequests,
      releaseActivePreview: vi.fn(),
      resetAfterStop,
      logInfo: vi.fn(),
      logWarn: vi.fn(),
    });

    await lifecycle.stop();
    expect(clearPartialTimer).toHaveBeenCalledTimes(1);
    expect(cancelPendingRequests).toHaveBeenCalledTimes(1);
    expect(cancelPendingRequests.mock.invocationCallOrder[0]).toBeLessThan(
      runFinalTranscription.mock.invocationCallOrder[0] ?? Number.MAX_SAFE_INTEGER
    );
    expect(runFinalTranscription).toHaveBeenCalledTimes(1);
    expect(resetAfterStop).toHaveBeenCalledTimes(1);
  });

  it('waits for in-flight stop cleanup before allowing restart', async () => {
    let listening = true;
    const stopResolver: { current?: () => void } = {};
    const stopPromise = new Promise<void>(resolve => {
      stopResolver.current = resolve;
    });
    const sessionStop = vi.fn().mockImplementation(() => stopPromise);
    const sessionStart = vi.fn().mockResolvedValue(undefined);
    const resetAfterStop = vi.fn();
    const lifecycle = createSttBatchSessionLifecycle({
      canStart: () => true,
      getProviderId: () => 'openai',
      getSessionMode: () => 'continuous_stream',
      getActiveLanguage: () => undefined,
      setActiveLanguage: vi.fn(),
      isListening: () => listening,
      setListening: value => {
        listening = value;
      },
      prepareBeforeStart: vi.fn(),
      applyStartRuntime: vi.fn(),
      session: {
        onData: vi.fn(),
        offData: vi.fn(),
        start: sessionStart,
        stop: sessionStop,
      },
      handleChunk: vi.fn(),
      resolveCaptureConfig: vi.fn().mockReturnValue({ mode: 'system' }),
      mapCaptureError: vi.fn(),
      startFallbackRefineTimer: vi.fn(),
      stopFallbackRefineTimer: vi.fn(),
      startPartialTimer: vi.fn(),
      clearPartialTimer: vi.fn(),
      cancelPendingRequests: vi.fn(),
      runFinalTranscription: vi.fn().mockResolvedValue(undefined),
      releaseActivePreview: vi.fn(),
      resetAfterStop,
      logInfo: vi.fn(),
      logWarn: vi.fn(),
    });

    const stopping = lifecycle.stop();
    await Promise.resolve();

    const restarting = lifecycle.start();
    await Promise.resolve();
    expect(sessionStart).not.toHaveBeenCalled();

    stopResolver.current?.();
    await stopping;
    await restarting;

    expect(sessionStart).toHaveBeenCalledTimes(1);
    expect(resetAfterStop).toHaveBeenCalledTimes(1);
    expect(resetAfterStop.mock.invocationCallOrder[0]).toBeLessThan(
      sessionStart.mock.invocationCallOrder[0] ?? Number.MAX_SAFE_INTEGER
    );
  });

  it('still resets stop state when discard pending audio fails', async () => {
    let listening = true;
    const releaseActivePreview = vi.fn();
    const resetAfterStop = vi.fn();
    const runFinalTranscription = vi.fn().mockResolvedValue(undefined);
    const lifecycle = createSttBatchSessionLifecycle({
      canStart: () => true,
      getProviderId: () => 'openai',
      getSessionMode: () => 'continuous_stream',
      getActiveLanguage: () => undefined,
      setActiveLanguage: vi.fn(),
      isListening: () => listening,
      setListening: value => {
        listening = value;
      },
      prepareBeforeStart: vi.fn(),
      applyStartRuntime: vi.fn(),
      session: {
        onData: vi.fn(),
        offData: vi.fn(),
        start: vi.fn(),
        stop: vi.fn().mockResolvedValue(undefined),
      },
      handleChunk: vi.fn(),
      resolveCaptureConfig: vi.fn(),
      mapCaptureError: vi.fn(),
      startFallbackRefineTimer: vi.fn(),
      stopFallbackRefineTimer: vi.fn(),
      startPartialTimer: vi.fn(),
      clearPartialTimer: vi.fn(),
      cancelPendingRequests: vi.fn(),
      runFinalTranscription,
      releaseActivePreview,
      discardPendingAudio: vi
        .fn()
        .mockRejectedValue(new Error('discard_failed')),
      resetAfterStop,
      logInfo: vi.fn(),
      logWarn: vi.fn(),
    });

    await expect(lifecycle.stop()).rejects.toThrow('discard_failed');
    expect(runFinalTranscription).toHaveBeenCalledTimes(1);
    expect(releaseActivePreview).toHaveBeenCalledTimes(1);
    expect(resetAfterStop).toHaveBeenCalledTimes(1);
  });
});
