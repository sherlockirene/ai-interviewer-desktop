import { describe, expect, it, vi } from 'vitest';

import { encodeWav } from 'lib/audio/recording/encodeWav';
import type { SttServiceDefinition } from 'preload/ai/request/stt/sttProviderRegistry';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import type { SttFileTranscriptionRequest } from 'shared/stt/fileTranscription';
import { createSttFileTranscriptionCoordinator } from '../sttFileTranscriptionCoordinator';

const request: SttFileTranscriptionRequest = {
  /** 中文：文件任务稳定请求 ID，用于错误、取消和计费关联。 */
  requestId: 'file-request-stage-test',
  /** 中文：测试保存的音频文件引用。 */
  storageRef: '/recordings/sherpa.wav',
  /** 中文：文件转写启动时冻结的本地模型路由。 */
  route: {
    domain: 'stt',
    providerId: 'macos',
    serviceId: 'macos-native',
    executionKind: 'local_session',
    audioSource: 'recording',
    source: 'local',
    mode: 'continuous_stream',
    model: null,
    selectionKey: 'stt:macos:local:macos-native:recording',
    fallbackReason: null,
  },
};

const createLocalService = (): SttServiceDefinition => ({
  /** 中文：测试文件转写使用的本地 Provider。 */
  providerId: 'macos',
  /** 中文：测试文件转写使用的本地 Service。 */
  serviceId: 'macos-native',
  /** 中文：本地模型通过公共 Session 执行。 */
  executionKind: 'local_session',
  /** 中文：测试 Service 允许本地来源。 */
  supportedSources: ['local'],
  /** 中文：本地模型不进入 Server 计费。 */
  serverBillingKind: null,
  /** 中文：能力声明来自共享 STT 能力目录。 */
  capability: getSttServiceCapability('macos', 'macos-native'),
  /** 中文：读取失败测试不会真正启动模型，但保留合法 Session Adapter。 */
  sessionAdapter: {
    providerId: 'macos',
    startListening: vi.fn(),
    sendAudio: vi.fn(),
    onEvent: vi.fn(() => () => undefined),
    stop: vi.fn(),
  },
});

describe('createSttFileTranscriptionCoordinator', () => {
  it('保留保存音频读取阶段和底层原因，而不是压成通用转写失败', async () => {
    const cause = new Error('recording file is unavailable');
    const providerRegistry = {
      /** 中文：协调器只能通过冻结 Provider + Service 查询 Registry。 */
      resolve: vi.fn().mockReturnValue(createLocalService()),
    };
    const readFile = vi.fn().mockRejectedValue(cause);
    const coordinator = createSttFileTranscriptionCoordinator({
      providerRegistry,
      /** 中文：读取失败发生在创建 recording 输入源之前。 */
      audioSourceRegistry: {
        resolve: vi.fn(),
        create: vi.fn(),
      },
      readFile,
      createUnaryClient: vi.fn(),
    });

    await expect(coordinator.transcribeBoundAudio(request)).rejects.toMatchObject(
      {
        code: 'stt_file_transcription_failed',
        stage: 'read',
        providerId: 'macos',
        serviceId: 'macos-native',
        requestId: request.requestId,
        causeMessage: 'recording file is unavailable',
      }
    );
    expect(readFile).toHaveBeenCalledWith(
      request.storageRef,
      expect.any(AbortSignal)
    );
  });

  it('保存音频的本地 Session 请求携带公共会话上下文后才能完成执行', async () => {
    const audio = encodeWav(new Int16Array([1, 2, 3]), {
      /** 中文：测试本地 Session 使用公共 16k 单声道格式。 */
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
    });
    type TestChunk = {
      /** 中文：测试来源交付的 PCM16 格式。 */
      format: { sampleRate: number; channels: number; bitDepth: 16 };
      /** 中文：测试来源交付的 PCM16 数据。 */
      data: Int16Array;
      /** 中文：测试来源交付的时间戳。 */
      timestamp: number;
      /** 中文：测试来源交付的物理设备来源。 */
      source: 'device';
    };
    const listeners = new Set<(chunk: TestChunk) => void>();
    const service = createLocalService();
    const adapter = service.sessionAdapter;
    const audioInput = {
      /** 中文：保存音频输入注册监听器，不读取 Provider。 */
      onData: (listener: (chunk: TestChunk) => void) => {
        listeners.add(listener);
      },
      /** 中文：保存音频输入按同一引用移除监听器。 */
      offData: (listener: (chunk: TestChunk) => void) => {
        listeners.delete(listener);
      },
      /** 中文：开始保存音频输入时交付一个公共 PCM 片段。 */
      start: async () => {
        for (const listener of listeners) {
          listener({
            format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
            data: new Int16Array([1, 2, 3]),
            timestamp: 1,
            source: 'device',
          });
        }
      },
      /** 中文：停止保存音频输入。 */
      stop: vi.fn().mockResolvedValue(undefined),
    };
    const coordinator = createSttFileTranscriptionCoordinator({
      providerRegistry: {
        /** 中文：协调器只按请求冻结的 Provider + Service 解析实现。 */
        resolve: vi.fn().mockReturnValue(service),
      },
      audioSourceRegistry: {
        /** 中文：测试来源不携带任何 Provider 分支。 */
        create: vi.fn().mockReturnValue(audioInput),
        resolve: vi.fn(),
      },
      readFile: vi.fn().mockResolvedValue(audio),
      createUnaryClient: vi.fn(),
    });

    await expect(
      coordinator.transcribeBoundAudio({
        ...request,
        requestId: 'file-request-local-session-test',
      })
    ).resolves.toEqual({
      requestId: 'file-request-local-session-test',
      text: '',
    });
    expect(adapter?.startListening).toHaveBeenCalledOnce();
    expect(adapter?.sendAudio).toHaveBeenCalledOnce();
    expect(adapter?.stop).toHaveBeenCalledOnce();
  });
});
