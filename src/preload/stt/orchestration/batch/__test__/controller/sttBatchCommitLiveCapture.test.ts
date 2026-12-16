import { describe, expect, it, vi } from 'vitest';

import {
  baseChunk,
  cloudSnapshotRef,
  createSession,
  createTestSttBatchController,
  createTestSttRoute,
  createTestWavPcm16,
  runCommitTranscriptionMock,
  refineQueueInstanceMock,
  setupSttBatchControllerTestEnv,
} from '../testkit/batchController.testkit';

describe('句窗发送边界与持续采集', () => {
  setupSttBatchControllerTestEnv();

  it('首段识别请求进行中，边界后的音频仍进入对方证据', async () => {
    const { session, emitChunk } = createSession();
    const appendChunk = vi.fn();
    let finishRequest: ((text: string) => void) | undefined;
    runCommitTranscriptionMock.mockImplementationOnce(
      () => new Promise<string>(resolve => { finishRequest = resolve; })
    );
    cloudSnapshotRef.current = {
      audio: createTestWavPcm16(new Int16Array([700, -700])),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav',
      source: 'system',
    };
    const controller = createTestSttBatchController({
      session: session as never,
      eventHandlers: {
        emitPartial: vi.fn(), emitFinal: vi.fn(), emitError: vi.fn(),
        emitLevel: vi.fn(), handlePartial: vi.fn(), handleFinal: vi.fn(),
        handleError: vi.fn(), handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
      audioEvidenceCapture: { appendChunk } as never,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
    await controller.start({ sttTuningConfig: { sileroRefineEnabled: false } });
    emitChunk({ ...baseChunk, timestamp: 100 });

    const commit = controller.commitNow();
    await vi.waitFor(() => expect(runCommitTranscriptionMock).toHaveBeenCalledOnce());
    // 中文：毫秒时间戳可能与前一片段相同，不能仅凭时间戳丢弃新音频。
    emitChunk({ ...baseChunk, timestamp: 100, data: new Int16Array([333, -333]) });
    finishRequest?.('第一题');
    await commit;

    expect(appendChunk).toHaveBeenCalledTimes(2);
    expect(appendChunk.mock.calls[1]?.[0].data).toEqual(new Int16Array([333, -333]));
    await controller.stop();
  });

  it('精炼等待期间采集的音频在切换后按序交付', async () => {
    const { session, emitChunk } = createSession();
    const appendChunk = vi.fn();
    let finishRefine: (() => void) | undefined;
    refineQueueInstanceMock.drain.mockImplementationOnce(() => new Promise<void>(resolve => { finishRefine = resolve; }));
    cloudSnapshotRef.current = {
      audio: createTestWavPcm16(new Int16Array([700, -700])),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav', source: 'system',
    };
    const controller = createTestSttBatchController({
      session: session as never,
      eventHandlers: {
        emitPartial: vi.fn(), emitFinal: vi.fn(), emitError: vi.fn(),
        emitLevel: vi.fn(), handlePartial: vi.fn(), handleFinal: vi.fn(),
        handleError: vi.fn(), handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787', reserveAmount: 1, reserveExpiresInSeconds: 300,
      audioEvidenceCapture: { appendChunk } as never,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
    await controller.start({ sttTuningConfig: { sileroRefineEnabled: false } });
    emitChunk({ ...baseChunk, timestamp: 100 });
    const commit = controller.commitNow();
    await vi.waitFor(() => expect(refineQueueInstanceMock.drain).toHaveBeenCalled());
    emitChunk({ ...baseChunk, timestamp: 500, data: new Int16Array([333, -333]) });
    expect(appendChunk).toHaveBeenCalledTimes(1);
    finishRefine?.();
    await commit;
    expect(appendChunk).toHaveBeenCalledTimes(2);
    expect(appendChunk.mock.calls[1]?.[0].data).toEqual(new Int16Array([333, -333]));
    await controller.stop();
  });

  it('停止并重新开始后，不会重试上一个会话的失败音频', async () => {
    const { session, emitChunk } = createSession();
    runCommitTranscriptionMock.mockResolvedValueOnce(undefined).mockResolvedValueOnce('新会话');
    const controller = createTestSttBatchController({
      session: session as never,
      eventHandlers: {
        emitPartial: vi.fn(), emitFinal: vi.fn(), emitError: vi.fn(), emitLevel: vi.fn(),
        handlePartial: vi.fn(), handleFinal: vi.fn(), handleError: vi.fn(), handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787', reserveAmount: 1, reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
    const snapshot = (sample: number) => ({
      audio: createTestWavPcm16(new Int16Array([sample, -sample])),
      format: { sampleRate: 16000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav', source: 'system' as const,
    });
    await controller.start();
    cloudSnapshotRef.current = snapshot(100);
    emitChunk({ ...baseChunk, timestamp: 100 });
    await controller.commitNow();
    await controller.stop();
    await controller.start();
    cloudSnapshotRef.current = snapshot(200);
    emitChunk({ ...baseChunk, timestamp: 200 });
    await controller.commitNow();
    expect(runCommitTranscriptionMock.mock.calls[1]?.[0].preferredInput.audio).toEqual(snapshot(200).audio);
    await controller.stop();
  });
});
