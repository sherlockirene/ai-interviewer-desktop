// Unit tests for core provider behavior in batchController.
import { describe, expect, it, vi } from 'vitest';
import {
  baseChunk,
  cloudSnapshotRef,
  cloudTrackFactoryMock,
  cloudTrackInstanceMock,
  createSession,
  createTestSttBatchController as createSttBatchController,
  createTestSttRoute,
  createTestWavPcm16,
  refineQueueInstanceMock,
  runCommitTranscriptionMock,
  runFinalTranscriptionMock,
  schedulerDepsRef,
  setupSttBatchControllerTestEnv,
  vadStateMachineInstanceMock,
} from '../testkit/batchController.testkit';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttAudioInput } from 'shared/stt/types';

const createSttBatchClientMock = vi.hoisted(() =>
  vi.fn(() => ({ transcribe: vi.fn() }))
);

vi.mock('../../infra/client', async importOriginal => ({
  ...(await importOriginal()),
  createSttBatchClient: createSttBatchClientMock,
}));

describe('createSttBatchController', () => {
  setupSttBatchControllerTestEnv();

  it('在底层配置缺少来源时继承已冻结 Route 的来源身份', async () => {
    const { session } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('openai'));

    await controller.start({ deviceId: 'route-mic' });

    expect(session.start).toHaveBeenCalledWith(
      expect.objectContaining({
        audioSource: 'audio_device',
        deviceId: 'route-mic',
      })
    );
    await controller.stop();
  });

  it('让调度器不再暴露会话身份回调', () => {
    const { session } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    const schedulerDeps = schedulerDepsRef.current;
    expect(schedulerDeps?.getScopeKey).toBeUndefined();
    expect(schedulerDeps?.getSessionGeneration).toBeUndefined();
    expect(schedulerDeps?.getSessionContext).toBeUndefined();
  });

  it('keeps an explicitly configured Provider id instead of mapping it to OpenAI', () => {
    const { session } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    const futureProviderRoute = {
      ...createTestSttRoute('openai'),
      /** 中文：模拟尚未加入当前联合类型的未来 Provider。 */
      providerId: 'future-stt-provider' as any,
    } as SttCapabilityRoute;
    controller.setExecutionRoute?.(futureProviderRoute);

    const getProviderId = schedulerDepsRef.current?.getProviderId as
      | (() => string)
      | undefined;

    expect(getProviderId?.()).toBe('future-stt-provider');
  });

  it('让调度器的音频请求经过活动会话执行器', async () => {
    const { session } = createSession();
    const route = createTestSttRoute('openai', 'byok');
    const transcribe = vi.fn().mockResolvedValue({ text: 'session-result' });
    createSttBatchClientMock.mockReturnValue({ transcribe });
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(route);

    await controller.start();
    const executeTranscription = schedulerDepsRef.current
      ?.executeTranscription as
      | ((
          input: SttAudioInput,
          options: {
            requestId: string;
            mode: 'continuous_stream';
            operation: 'partial';
          },
          requestContext: {
            requestId: string;
            signal: AbortSignal;
            isCurrent: () => boolean;
            release: () => void;
          }
        ) => Promise<{ text: string }>)
      | undefined;
    expect(executeTranscription).toBeDefined();
    const audio: SttAudioInput = {
      /** 中文：测试用的最小音频输入。 */
      audio: new Uint8Array([1, 2, 3]),
      /** 中文：测试音频格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：STT 请求使用 WAV。 */
      mimeType: 'audio/wav',
      /** 中文：测试音频来自系统。 */
      source: 'system',
    };
    const requestContext = {
      /** 中文：调度器分配的稳定请求 ID。 */
      requestId: 'stt-batch-test-1',
      /** 中文：测试请求属于当前会话作用域。 */
      signal: new AbortController().signal,
      /** 中文：测试请求仍属于活动队列。 */
      isCurrent: () => true,
      /** 中文：测试结束时释放请求槽位。 */
      release: vi.fn(),
    };

    await expect(
      executeTranscription?.(
        audio,
        {
          requestId: requestContext.requestId,
          mode: 'continuous_stream',
          operation: 'partial',
        },
        requestContext
      )
    ).resolves.toEqual({ text: 'session-result' });
    expect(createSttBatchClientMock).toHaveBeenCalledWith(
      expect.objectContaining({
        executionRoute: route,
        signal: expect.any(AbortSignal),
      })
    );
    expect(transcribe).toHaveBeenCalledWith(
      audio,
      expect.objectContaining({
        requestId: requestContext.requestId,
        mode: 'continuous_stream',
        operation: 'partial',
      })
    );

    await controller.stop();
  });

  it('调度器使用活动 Route 的模式，不读取 Provider 默认模式', async () => {
    const { session } = createSession();
    const route = createTestSttRoute('openai', 'byok');
    const transcribe = vi.fn().mockResolvedValue({ text: 'route-mode-result' });
    createSttBatchClientMock.mockReturnValue({ transcribe });
    const registry = {
      /** 中文：该用例不执行真实 Service 查找，但提供文本投影所需的能力声明。 */
      resolve: vi.fn(() => ({
        capability: {
          /** 中文：模拟当前 Service 的累计文本归一化规则。 */
          textNormalization: {
            /** 中文：partial 事件重复携带当前分段的累计文本。 */
            partialTextIsCumulative: true,
            /** 中文：final 事件重复携带当前分段的累计文本。 */
            finalTextIsCumulative: true,
          },
        },
      })),
    } as any;
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      registry,
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(route);
    await controller.start();
    const executeTranscription = schedulerDepsRef.current
      ?.executeTranscription as
      | ((
          input: SttAudioInput,
          options: { requestId: string; operation: 'final' },
          requestContext: {
            requestId: string;
            signal: AbortSignal;
            isCurrent: () => boolean;
            release: () => void;
          }
        ) => Promise<unknown>)
      | undefined;

    await executeTranscription?.(
      {
        /** 中文：测试请求交给当前活动 STT 会话的音频。 */
        audio: new Uint8Array([1, 2, 3]),
        /** 中文：测试音频采用单声道 16kHz PCM。 */
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        /** 中文：测试请求使用 WAV 容器。 */
        mimeType: 'audio/wav',
        /** 中文：测试音频来自系统采集。 */
        source: 'system',
      },
      { requestId: 'route-mode-controller-test', operation: 'final' },
      {
        /** 中文：测试请求属于当前控制器会话。 */
        requestId: 'route-mode-controller-test',
        signal: new AbortController().signal,
        isCurrent: () => true,
        release: vi.fn(),
      }
    );

    expect(transcribe).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ mode: 'continuous_stream' })
    );
    await controller.stop();
  });

  it('云端 Provider 失败终态会停止采集并清理实时会话', async () => {
    const { session } = createSession();
    const audioEvidenceCapture = {
      /** 中文：失败终态必须封存当前公共音频证据。 */
      stop: vi.fn().mockResolvedValue(null),
    };
    const onSessionTerminal = vi.fn(async () => {
      await audioEvidenceCapture.stop();
    });
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
      /** 中文：注入终态通知，证据保存仍由协调器负责。 */
      onSessionTerminal,
    });
    controller.setExecutionRoute?.(createTestSttRoute('openai'));

    await controller.start();
    const publishEvent = schedulerDepsRef.current?.publishEvent as
      | ((event: {
          /** 中文：模拟 Provider 已进入执行后的失败终态。 */
          phase: 'failed';
          /** 中文：失败终态不携带可交付文本。 */
          text: string;
        }) => boolean)
      | undefined;

    expect(
      publishEvent?.({
        phase: 'failed',
        text: '',
      })
    ).toBe(true);
    await vi.waitFor(() => {
      expect(session.stop).toHaveBeenCalledTimes(1);
      expect(onSessionTerminal).toHaveBeenCalledWith('failed');
    });
    expect(session.offData).toHaveBeenCalled();
    expect(audioEvidenceCapture.stop).toHaveBeenCalledTimes(1);

    await controller.stop();
  });

  it('keeps the active session route after later configuration changes', async () => {
    const { session } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('openai'));
    controller.setLanguage('zh-CN');

    await controller.start();
    createSttBatchClientMock.mockClear();
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
    controller.setLanguage('en-US');

    const executeTranscription = schedulerDepsRef.current
      ?.executeTranscription as
      | ((
          input: SttAudioInput,
          options: {
            requestId: string;
            mode: 'continuous_stream';
            operation: 'partial';
          },
          requestContext: {
            requestId: string;
            signal: AbortSignal;
            isCurrent: () => boolean;
            release: () => void;
          }
        ) => Promise<unknown>)
      | undefined;
    expect(executeTranscription).toBeDefined();
    await executeTranscription?.(
      {
        /** 中文：验证执行器接线的最小音频输入。 */
        audio: new Uint8Array([1, 2, 3]),
        /** 中文：测试音频的采样格式。 */
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        /** 中文：测试音频使用 WAV 格式。 */
        mimeType: 'audio/wav',
        /** 中文：测试音频来自设备采集。 */
        source: 'device',
      },
      {
        /** 中文：调度器为本次操作生成的稳定请求 ID。 */
        requestId: 'active-route-test',
        /** 中文：OpenAI 连续识别使用流式模式。 */
        mode: 'continuous_stream',
        /** 中文：本次测试模拟增量阶段。 */
        operation: 'partial',
      },
      {
        /** 中文：与操作一致的请求身份。 */
        requestId: 'active-route-test',
        /** 中文：测试取消信号尚未触发。 */
        signal: new AbortController().signal,
        /** 中文：测试请求仍属于当前调度代次。 */
        isCurrent: () => true,
        /** 中文：测试请求结束时释放调度槽位。 */
        release: vi.fn(),
      }
    );

    expect(createSttBatchClientMock).toHaveBeenCalledWith(
      expect.objectContaining({
        executionRoute: createTestSttRoute('openai'),
        language: 'zh-CN',
      })
    );

    await controller.stop();
    expect(runFinalTranscriptionMock).toHaveBeenCalledTimes(1);
  });

  it('freezes the explicit capability route for the active session client', async () => {
    const { session } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    const route: SttCapabilityRoute = Object.freeze({
      /** 中文：测试路由属于 STT 能力域。 */
      domain: 'stt',
      /** 中文：本次实时会话使用 OpenAI Provider。 */
      providerId: 'openai',
      /** 中文：本次实时会话使用 OpenAI 当前窗口服务。 */
      serviceId: 'openai-window',
      /** 中文：OpenAI 当前窗口服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：本次实时会话使用 BYOK 来源。 */
      source: 'byok',
      /** 中文：本次实时会话使用连续音频调度模式。 */
      mode: 'continuous_stream',
      /** 中文：本次实时会话冻结设备音频来源。 */
      audioSource: 'audio_device',
      /** 中文：本次实时会话使用的模型。 */
      model: 'whisper-large-v3',
      /** 中文：本次实时会话的稳定选择身份。 */
      selectionKey: 'stt:openai:byok:whisper-large-v3',
      /** 中文：本次实时会话没有设置降级原因。 */
      fallbackReason: null,
    });
    controller.setExecutionRoute?.(route);

    await controller.start();
    controller.setExecutionRoute?.({
      ...route,
      providerId: 'tencent-asr',
      source: 'server',
      /** 中文：本次切换使用 Tencent 一句话服务。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 一句话服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：本次切换使用句窗提交模式。 */
      mode: 'sentence_window_commit',
      selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
    });
    createSttBatchClientMock.mockClear();
    const executeTranscription = schedulerDepsRef.current
      ?.executeTranscription as
      | ((
          input: SttAudioInput,
          options: {
            requestId: string;
            mode: 'continuous_stream';
            operation: 'partial';
          },
          requestContext: {
            requestId: string;
            signal: AbortSignal;
            isCurrent: () => boolean;
            release: () => void;
          }
        ) => Promise<unknown>)
      | undefined;
    expect(executeTranscription).toBeDefined();
    await executeTranscription?.(
      {
        /** 中文：验证活动会话仍使用启动时冻结的音频输入。 */
        audio: new Uint8Array([1, 2, 3]),
        /** 中文：测试音频的采样格式。 */
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        /** 中文：测试音频使用 WAV 格式。 */
        mimeType: 'audio/wav',
        /** 中文：测试音频来自设备采集。 */
        source: 'device',
      },
      {
        /** 中文：验证设置变化后仍可执行原活动会话。 */
        requestId: 'frozen-route-test',
        /** 中文：活动会话仍是 OpenAI 连续识别。 */
        mode: 'continuous_stream',
        /** 中文：本次测试模拟增量阶段。 */
        operation: 'partial',
      },
      {
        /** 中文：与操作一致的请求身份。 */
        requestId: 'frozen-route-test',
        /** 中文：测试取消信号尚未触发。 */
        signal: new AbortController().signal,
        /** 中文：测试请求仍属于当前调度代次。 */
        isCurrent: () => true,
        /** 中文：测试请求结束时释放调度槽位。 */
        release: vi.fn(),
      }
    );

    expect(createSttBatchClientMock).toHaveBeenCalledWith(
      expect.objectContaining({
        executionRoute: route,
      })
    );

    await controller.stop();
  });

  it('forwards live normalized chunks to the shared audio evidence capture port', async () => {
    const { session, emitChunk } = createSession();
    const audioEvidenceCapture = {
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(null),
    };
    const controller = createSttBatchController({
      session: session as any,
      audioEvidenceCapture,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    controller.setExecutionRoute?.(createTestSttRoute('openai'));
    await controller.start();
    emitChunk(baseChunk);

    expect(audioEvidenceCapture.appendChunk).toHaveBeenCalledWith(baseChunk);
  });

  it('公共证据追加失败通过控制器回调交付，不中断 Batch 采集', async () => {
    const { session, emitChunk } = createSession();
    const evidenceError = new Error('batch evidence append failed');
    const audioEvidenceCapture = {
      /** 中文：测试公共证据捕获启动端口。 */
      start: vi.fn(),
      /** 中文：模拟追加时写入失败。 */
      appendChunk: vi.fn(() => {
        throw evidenceError;
      }),
      /** 中文：测试没有发送边界片段。 */
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      /** 中文：测试停止边界正常结束。 */
      stop: vi.fn().mockResolvedValue(null),
    };
    const onAudioEvidenceError = vi.fn();
    const controller = createSttBatchController({
      session: session as any,
      audioEvidenceCapture,
      /** 中文：控制器只把证据错误交给协调器，不决定 UI。 */
      onAudioEvidenceError,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    controller.setExecutionRoute?.(createTestSttRoute('openai'));
    await controller.start();
    emitChunk(baseChunk);

    expect(onAudioEvidenceError).toHaveBeenCalledWith('append', evidenceError);
    await controller.stop();
  });

  it('runs final transcription on stop for openai provider', async () => {
    const { session } = createSession();
    const emitLevel = vi.fn();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    controller.setExecutionRoute?.(createTestSttRoute('openai'));
    await controller.start();
    cloudTrackInstanceMock.reset.mockClear();
    vadStateMachineInstanceMock.reset.mockClear();
    await controller.stop();

    expect(runFinalTranscriptionMock).toHaveBeenCalledTimes(1);
    expect(cloudTrackInstanceMock.reset).toHaveBeenCalledTimes(1);
    expect(vadStateMachineInstanceMock.reset).toHaveBeenCalledTimes(1);
    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 0,
        bufferedSeconds: 0,
        cloudBufferedSeconds: 0,
        refine: {
          state: 'idle',
        },
      })
    );
  });

  it('does not run final transcription on stop for tencent-asr', async () => {
    const { session } = createSession();
    const emitLevel = vi.fn();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));

    await controller.start();
    cloudTrackInstanceMock.reset.mockClear();
    vadStateMachineInstanceMock.reset.mockClear();
    await controller.stop();

    expect(runFinalTranscriptionMock).not.toHaveBeenCalled();
    expect(cloudTrackInstanceMock.reset).toHaveBeenCalledTimes(1);
    expect(vadStateMachineInstanceMock.reset).toHaveBeenCalledTimes(1);
    expect(refineQueueInstanceMock.clear).toHaveBeenCalledTimes(1);
    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 0,
        bufferedSeconds: 0,
        cloudBufferedSeconds: 0,
        speechActive: false,
      })
    );
  });

  it('discards capture pending audio on stop to prevent restart residue', async () => {
    const { session, discardPendingAudio } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));

    await controller.start();
    await controller.stop();

    expect(discardPendingAudio).toHaveBeenCalledTimes(1);
  });

  it('clears capture buffers immediately on clearNow while listening', async () => {
    const { session } = createSession();
    const emitLevel = vi.fn();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));

    await controller.start();
    cloudTrackInstanceMock.reset.mockClear();
    vadStateMachineInstanceMock.reset.mockClear();
    refineQueueInstanceMock.clear.mockClear();

    await controller.clearNow?.();

    expect(refineQueueInstanceMock.clear).toHaveBeenCalledTimes(1);
    expect(cloudTrackInstanceMock.reset).toHaveBeenCalledTimes(1);
    expect(vadStateMachineInstanceMock.reset).toHaveBeenCalledTimes(1);
    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        bufferedSeconds: 0,
        cloudBufferedSeconds: 0,
      })
    );
  });

  it('emits level updates and commits sentence window for tencent-asr', async () => {
    const { session, emitChunk } = createSession();
    const emitLevel = vi.fn();
    cloudSnapshotRef.current = {
      audio: new Uint8Array([7, 7, 7]),
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      mimeType: 'audio/wav',
      source: 'system',
    };
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));

    await controller.start({
      sentenceWindowSec: 120,
      sentenceTrimLeadingSilence: false,
      sentenceMinSpeechMs: 20_000,
    });
    emitChunk(baseChunk);
    await controller.commitNow();

    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        level: expect.any(Number),
        bufferedSeconds: expect.any(Number),
        cloudBufferedSeconds: expect.any(Number),
        speechActive: expect.any(Boolean),
      })
    );
    expect(runCommitTranscriptionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        windowSeconds: 60,
        trimLeadingSilence: false,
        minSpeechMs: 10_000,
        audioCoreMetrics: expect.objectContaining({
          normalizedSampleRate: 16_000,
        }),
      })
    );
    expect(emitLevel).toHaveBeenLastCalledWith(
      expect.objectContaining({
        bufferedSeconds: 0,
        cloudBufferedSeconds: 0,
        speechActive: false,
      })
    );
  });

  it('keeps cloud track version monotonic across commit reset and recapture', async () => {
    const { session, emitChunk } = createSession();
    const emitLevel = vi.fn();
    cloudSnapshotRef.current = {
      audio: new Uint8Array([7, 7, 7]),
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      mimeType: 'audio/wav',
      source: 'system',
    };
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));

    await controller.start();
    emitChunk(baseChunk);
    await controller.commitNow();
    emitChunk(baseChunk);

    const versions = emitLevel.mock.calls
      .map(call => call[0]?.cloudTrackVersion)
      .filter(
        (value): value is number =>
          typeof value === 'number' && Number.isFinite(value)
      );
    expect(versions.length).toBeGreaterThanOrEqual(2);
    for (let index = 1; index < versions.length; index += 1) {
      expect(versions[index]).toBeGreaterThanOrEqual(versions[index - 1] ?? 0);
    }
  });

  it('drops late stale chunk after clear reset and only accepts newer chunk', async () => {
    vi.useFakeTimers();
    try {
      const { session, emitChunk } = createSession();
      const controller = createSttBatchController({
        session: session as any,
        eventHandlers: {
          emitPartial: vi.fn(),
          emitFinal: vi.fn(),
          emitError: vi.fn(),
          emitLevel: vi.fn(),
          handlePartial: vi.fn(),
          handleFinal: vi.fn(),
          handleError: vi.fn(),
          handleLevel: vi.fn(),
        },
        reserveApiBaseUrl: 'http://localhost:8787',
        reserveAmount: 1,
        reserveExpiresInSeconds: 300,
      });
      controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
      (
        vadStateMachineInstanceMock.process as unknown as {
          mockReturnValue: (value: Array<{
            startMs: number;
            endMs: number;
            durationMs: number;
          }>) => void;
        }
      ).mockReturnValue([{ startMs: 0, endMs: 20, durationMs: 20 }]);
      cloudSnapshotRef.current = {
        audio: createTestWavPcm16(new Int16Array([1000, -1000])),
        format: {
          sampleRate: 16_000,
          channels: 1,
          bitDepth: 16,
        },
        mimeType: 'audio/wav',
        source: 'system',
      };

      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      await controller.start();
      emitChunk({ ...baseChunk, timestamp: 100 });
      await controller.clearNow();

      cloudTrackInstanceMock.appendSegment.mockClear();
      // Move beyond arrival guard to focus this case on timestamp stale filtering.
      vi.setSystemTime(new Date('2026-01-01T00:00:00.320Z'));
      emitChunk({
        ...baseChunk,
        timestamp: 90,
        data: new Int16Array([900, -900]),
      });
      emitChunk({
        ...baseChunk,
        timestamp: 1400,
        data: new Int16Array([1200, -1200]),
      });

      expect(cloudTrackInstanceMock.appendSegment).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops stale chunk when delayed chunk timestamp equals reset cutoff', async () => {
    vi.useFakeTimers();
    try {
      const { session, emitChunk } = createSession();
      const controller = createSttBatchController({
        session: session as any,
        eventHandlers: {
          emitPartial: vi.fn(),
          emitFinal: vi.fn(),
          emitError: vi.fn(),
          emitLevel: vi.fn(),
          handlePartial: vi.fn(),
          handleFinal: vi.fn(),
          handleError: vi.fn(),
          handleLevel: vi.fn(),
        },
        reserveApiBaseUrl: 'http://localhost:8787',
        reserveAmount: 1,
        reserveExpiresInSeconds: 300,
      });
      controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
      (
        vadStateMachineInstanceMock.process as unknown as {
          mockReturnValue: (value: Array<{
            startMs: number;
            endMs: number;
            durationMs: number;
          }>) => void;
        }
      ).mockReturnValue([{ startMs: 0, endMs: 20, durationMs: 20 }]);
      cloudSnapshotRef.current = {
        audio: createTestWavPcm16(new Int16Array([700, -700])),
        format: {
          sampleRate: 16_000,
          channels: 1,
          bitDepth: 16,
        },
        mimeType: 'audio/wav',
        source: 'system',
      };

      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      await controller.start();
      emitChunk({ ...baseChunk, timestamp: 200 });
      await controller.clearNow();

      cloudTrackInstanceMock.appendSegment.mockClear();
      vi.setSystemTime(new Date('2026-01-01T00:00:00.320Z'));
      emitChunk({
        ...baseChunk,
        timestamp: 200,
        data: new Int16Array([500, -500]),
      });
      emitChunk({
        ...baseChunk,
        timestamp: 1400,
        data: new Int16Array([1000, -1000]),
      });

      expect(cloudTrackInstanceMock.appendSegment).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('交接完成后立即接收下一轮音频，无需等待固定窗口', async () => {
    vi.useFakeTimers();
    try {
      const { session, emitChunk } = createSession();
      const controller = createSttBatchController({
        session: session as any,
        eventHandlers: {
          emitPartial: vi.fn(),
          emitFinal: vi.fn(),
          emitError: vi.fn(),
          emitLevel: vi.fn(),
          handlePartial: vi.fn(),
          handleFinal: vi.fn(),
          handleError: vi.fn(),
          handleLevel: vi.fn(),
        },
        reserveApiBaseUrl: 'http://localhost:8787',
        reserveAmount: 1,
        reserveExpiresInSeconds: 300,
      });
      controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
      (
        vadStateMachineInstanceMock.process as unknown as {
          mockReturnValue: (value: Array<{
            startMs: number;
            endMs: number;
            durationMs: number;
          }>) => void;
        }
      ).mockReturnValue([{ startMs: 0, endMs: 20, durationMs: 20 }]);
      cloudSnapshotRef.current = {
        audio: createTestWavPcm16(new Int16Array([600, -600])),
        format: {
          sampleRate: 16_000,
          channels: 1,
          bitDepth: 16,
        },
        mimeType: 'audio/wav',
        source: 'system',
      };

      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      await controller.start();
      emitChunk({ ...baseChunk, timestamp: 1000 });
      await controller.commitNow();

      cloudTrackInstanceMock.appendSegment.mockClear();
      vi.setSystemTime(new Date('2026-01-01T00:00:00.320Z'));
      emitChunk({
        ...baseChunk,
        timestamp: 1010,
        data: new Int16Array([450, -450]),
      });
      emitChunk({
        ...baseChunk,
        timestamp: 1400,
        data: new Int16Array([1200, -1200]),
      });

      expect(cloudTrackInstanceMock.appendSegment).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('交接后不因抵达时间丢弃新音频', async () => {
    vi.useFakeTimers();
    try {
      const { session, emitChunk } = createSession();
      const controller = createSttBatchController({
        session: session as any,
        eventHandlers: {
          emitPartial: vi.fn(),
          emitFinal: vi.fn(),
          emitError: vi.fn(),
          emitLevel: vi.fn(),
          handlePartial: vi.fn(),
          handleFinal: vi.fn(),
          handleError: vi.fn(),
          handleLevel: vi.fn(),
        },
        reserveApiBaseUrl: 'http://localhost:8787',
        reserveAmount: 1,
        reserveExpiresInSeconds: 300,
      });
      controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
      (
        vadStateMachineInstanceMock.process as unknown as {
          mockReturnValue: (value: Array<{
            startMs: number;
            endMs: number;
            durationMs: number;
          }>) => void;
        }
      ).mockReturnValue([{ startMs: 0, endMs: 20, durationMs: 20 }]);
      cloudSnapshotRef.current = {
        audio: createTestWavPcm16(new Int16Array([400, -400])),
        format: {
          sampleRate: 16_000,
          channels: 1,
          bitDepth: 16,
        },
        mimeType: 'audio/wav',
        source: 'system',
      };

      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      await controller.start();
      emitChunk({ ...baseChunk, timestamp: 1000 });
      await controller.commitNow();

      cloudTrackInstanceMock.appendSegment.mockClear();

      // 中文：已确认刷新后，立即到达的帧属于新采集。
      vi.setSystemTime(new Date('2026-01-01T00:00:00.080Z'));
      emitChunk({
        ...baseChunk,
        timestamp: 10_000,
        data: new Int16Array([700, -700]),
      });
      // 中文：稍后到达的帧同样属于新采集。
      vi.setSystemTime(new Date('2026-01-01T00:00:00.320Z'));
      emitChunk({
        ...baseChunk,
        timestamp: 10_020,
        data: new Int16Array([1300, -1300]),
      });

      expect(cloudTrackInstanceMock.appendSegment).toHaveBeenCalledTimes(2);
      expect(
        Array.from(
          cloudTrackInstanceMock.appendSegment.mock.calls[0]?.[0] as Int16Array
        )
      ).toEqual([700, -700]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('提交前交付尾音，不丢弃下一轮音频', async () => {
    const { session, discardPendingAudio, flushPendingAudio } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
    cloudSnapshotRef.current = {
      audio: createTestWavPcm16(new Int16Array([300, -300])),
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      mimeType: 'audio/wav',
      source: 'system',
    };

    await controller.start();
    await controller.commitNow();

    expect(flushPendingAudio).toHaveBeenCalledTimes(1);
    expect(discardPendingAudio).not.toHaveBeenCalled();
  });

  it('emits cloud buffered seconds from online track telemetry', async () => {
    const { session, emitChunk } = createSession();
    const emitLevel = vi.fn();
    cloudTrackInstanceMock.getBufferedSeconds.mockReturnValueOnce(1.7);
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));

    await controller.start();
    emitChunk(baseChunk);

    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        cloudBufferedSeconds: 1.7,
      })
    );
  });

  it('keeps capture/cloud tracks clean across repeated clear-send-stop cycles', async () => {
    const { session, emitChunk } = createSession();
    const emitLevel = vi.fn();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
    const speechSegment = [{ startMs: 0, endMs: 20, durationMs: 20 }];
    (
      vadStateMachineInstanceMock.process as unknown as {
        mockReturnValue: (value: Array<{
          startMs: number;
          endMs: number;
          durationMs: number;
        }>) => void;
      }
    ).mockReturnValue(speechSegment);

    await controller.start();
    for (let round = 0; round < 6; round += 1) {
      cloudSnapshotRef.current = {
        audio: createTestWavPcm16(new Int16Array([1_000, -1_000, 900, -900])),
        format: {
          sampleRate: 16_000,
          channels: 1,
          bitDepth: 16,
        },
        mimeType: 'audio/wav',
        source: 'system',
      };
      emitChunk(baseChunk);
      await controller.commitNow();
      await controller.clearNow?.();
    }

    const resetCallsBeforeStop = cloudTrackInstanceMock.reset.mock.calls.length;
    const queueClearBeforeStop = refineQueueInstanceMock.clear.mock.calls.length;
    expect(resetCallsBeforeStop).toBeGreaterThanOrEqual(12);
    expect(queueClearBeforeStop).toBeGreaterThanOrEqual(12);

    await controller.stop();
    const lastTelemetry = emitLevel.mock.calls[emitLevel.mock.calls.length - 1]?.[0] as
      | {
          bufferedSeconds?: number;
          cloudBufferedSeconds?: number;
          speechActive?: boolean;
        }
      | undefined;
    expect(lastTelemetry).toEqual(
      expect.objectContaining({
        bufferedSeconds: 0,
        cloudBufferedSeconds: 0,
        speechActive: false,
      })
    );

    const appendCountBeforeRestart = cloudTrackInstanceMock.appendSegment.mock.calls.length;
    await controller.start();
    emitChunk(baseChunk);
    const appendCountAfterRestart = cloudTrackInstanceMock.appendSegment.mock.calls.length;
    expect(appendCountAfterRestart - appendCountBeforeRestart).toBe(1);
    await controller.stop();
  });

  it('uses tuning captureWindowSec as sentence window when provided', async () => {
    const { session } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));

    await controller.start({
      sentenceWindowSec: 60,
      sttTuningConfig: {
        captureWindowSec: 30,
      },
    });
    cloudSnapshotRef.current = {
      audio: createTestWavPcm16(new Int16Array([1, 2, 3, 4])),
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      mimeType: 'audio/wav',
      source: 'system',
    };
    await controller.commitNow();

    expect(cloudTrackFactoryMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        maxSeconds: 30,
      })
    );
    expect(runCommitTranscriptionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        windowSeconds: 30,
      })
    );
  });

  it('applies sentence VAD config from listen options', async () => {
    const { session } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));

    await controller.start({
      vadEngine: 'silero',
      vadCompactEnabled: false,
    });

    expect(process.env.AUDIO_VAD_ENGINE).toBe('silero');
    expect(process.env['audio.vad.engine']).toBe('silero');
    expect(process.env.AUDIO_VAD_COMPACT_ENABLED).toBe('false');
    expect(process.env['audio.vad.compact']).toBe('false');
  });
});
