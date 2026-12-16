import { describe, expect, it, vi } from 'vitest';

import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttAudioInput, SttSessionEventContext } from 'shared/stt/types';
import {
  createMacosSttAdapter,
  createMacosSttStoredAudioProviderAdapter,
  createMacosSttSessionProviderAdapter,
} from '../stt/macosSttAdapter';
import { createSttExecutionRoute } from '../stt/sttExecutionTypes';

const {
  startMacosListening,
  sendMacosAudio,
  stopMacosListening,
  cancelMacosListening,
  transcribeMacosFile,
  cancelMacosFileTranscription,
  subscribeMacosSttSessionEvents,
  rotateMacosTranscriptSegmentAtSend,
} = vi.hoisted(() => ({
  startMacosListening: vi.fn().mockResolvedValue(undefined),
  sendMacosAudio: vi.fn().mockResolvedValue(undefined),
  stopMacosListening: vi.fn().mockResolvedValue(undefined),
  cancelMacosListening: vi.fn().mockResolvedValue(undefined),
  transcribeMacosFile: vi.fn().mockResolvedValue({
    requestId: 'file-request-1',
    text: '完整文件结果',
  }),
  cancelMacosFileTranscription: vi.fn(),
  subscribeMacosSttSessionEvents: vi.fn(() => () => undefined),
  rotateMacosTranscriptSegmentAtSend: vi.fn().mockResolvedValue(null),
}));

vi.mock('preload/stt/api/sttIpcBridge', () => ({
  startMacosListening,
  sendMacosAudio,
  stopMacosListening,
  cancelMacosListening,
  transcribeMacosFile,
  cancelMacosFileTranscription,
  subscribeMacosSttSessionEvents,
  rotateMacosTranscriptSegmentAtSend,
  updateMacosConfig: vi.fn().mockResolvedValue(undefined),
  listMacosDevices: vi.fn().mockResolvedValue([]),
}));

const localRoute: SttCapabilityRoute = Object.freeze({
  /** 中文：测试路由固定属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：测试使用 macOS 原生 Provider。 */
  providerId: 'macos',
  /** 中文：测试使用 macOS 原生 STT 服务。 */
  serviceId: 'macos-native',
  /** 中文：原生服务采用本地会话执行形态。 */
  executionKind: 'local_session',
  /** 中文：原生会话使用连续音频调度模式。 */
  mode: 'continuous_stream',
  /** 中文：本地测试路由冻结设备音频来源。 */
  audioSource: 'audio_device',
  /** 中文：原生能力不进入云端计费。 */
  source: 'local',
  /** 中文：macOS 原生能力没有模型。 */
  model: null,
  /** 中文：本次测试路由的稳定选择身份。 */
  selectionKey: 'stt:macos:local:',
  /** 中文：测试不模拟设置阶段自动降级。 */
  fallbackReason: null,
});

const localExecutionRoute = createSttExecutionRoute(localRoute);

const sessionContext: SttSessionEventContext = Object.freeze({
  /** 中文：测试会话的 Renderer 代次。 */
  sessionGeneration: 3,
  /** 中文：测试会话的并发隔离作用域。 */
  scopeKey: 'interview-session-1',
  /** 中文：测试会话的跨进程唯一标识。 */
  sessionId: 'stt-session-3',
});

describe('createMacosSttAdapter', () => {
  it('不把 macOS 权限操作暴露给 STT Adapter 或公共 Session 扩展', () => {
    const adapter = createMacosSttAdapter();
    const binding = createMacosSttSessionProviderAdapter(adapter);

    expect(adapter).not.toHaveProperty('getAuthStatus');
    expect(adapter).not.toHaveProperty('requestAuthorization');
    expect(binding.extensions).not.toHaveProperty('getAuthStatus');
    expect(binding.extensions).not.toHaveProperty('requestAuthorization');
  });

  it('把保存音频交给 macOS 原生文件协议适配器', async () => {
    const adapter = createMacosSttStoredAudioProviderAdapter();
    const request = {
      /** 中文：文件协议测试使用稳定保存音频请求 ID。 */
      requestId: 'file-request-1',
      /** 中文：文件协议测试使用已经关闭的 WAV 路径。 */
      storageRef: '/recordings/answer.wav',
      /** 中文：文件协议沿用任务冻结的语言。 */
      language: 'zh-CN',
      /** 中文：Provider 文件协议入口仍携带完整冻结路由。 */
      route: localRoute,
    };

    await expect(
      adapter.transcribe({
        request,
        signal: new AbortController().signal,
        /** 中文：模拟公共执行器传入的最小 Provider 上下文。 */
        context: {
          domain: 'stt',
          operation: 'transcribe_stored_audio',
          providerId: 'macos',
          source: 'local',
          requestKey: request.requestId,
        },
      })
    ).resolves.toMatchObject({
      value: {
        requestId: request.requestId,
        text: '完整文件结果',
      },
      finishReason: 'succeeded',
    });

    expect(transcribeMacosFile).toHaveBeenCalledWith({
      requestId: request.requestId,
      storageRef: request.storageRef,
      language: request.language,
    });

    await adapter.cancel?.(request.requestId);
    expect(cancelMacosFileTranscription).toHaveBeenCalledWith(
      request.requestId
    );
  });

  it('rejects a non-local route before touching native IPC', async () => {
    const adapter = createMacosSttAdapter();

    await expect(
      adapter.startListening({
        ...localExecutionRoute,
        source: 'server',
      }, undefined, sessionContext)
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'invalid_macos_stt_route',
    });
    expect(startMacosListening).not.toHaveBeenCalled();
  });

  it('passes the frozen local route boundary to native start', async () => {
    const adapter = createMacosSttAdapter();

    await adapter.startListening(
      localExecutionRoute,
      { language: 'zh-CN' },
      sessionContext
    );

    expect(startMacosListening).toHaveBeenCalledWith({
      /** 中文：原生 Speech 只接收本地配置。 */
      config: { language: 'zh-CN' },
      /** 中文：公共会话身份必须跨 IPC 传递。 */
      context: sessionContext,
    });
  });

  it('把公共音频片段交给 macOS Speech Provider，而不是让 Provider 重新采集', async () => {
    const adapter = createMacosSttAdapter();
    const audio: SttAudioInput = {
      /** 中文：本次发送给 Provider 的统一音频字节。 */
      audio: Uint8Array.from([1, 2, 3, 4]),
      /** 中文：统一音频格式，供原生适配器还原采样参数。 */
      format: {
        /** 中文：音频采样率，单位为 Hz。 */
        sampleRate: 16_000,
        /** 中文：音频声道数，当前测试使用单声道。 */
        channels: 1,
        /** 中文：每个采样点的位深，当前测试使用 PCM16。 */
        bitDepth: 16,
      },
      /** 中文：统一传输格式，测试使用 WAV 容器。 */
      mimeType: 'audio/wav',
      /** 中文：音频来源由公共采集层标记为设备输入。 */
      source: 'device',
    };

    await adapter.sendAudio?.(audio);

    expect(sendMacosAudio).toHaveBeenCalledWith(audio);
  });

  it('把原生正常停止返回的最终事件交回公共本地会话链', async () => {
    const finalEvent = {
      /** 中文：原生停止阶段确认的最终分段事件。 */
      sessionId: 'native-session-1',
      segmentId: 2,
      revision: 4,
      kind: 'final' as const,
      text: '停止时最终问题',
    };
    vi.mocked(stopMacosListening).mockResolvedValueOnce(finalEvent);
    const binding = createMacosSttSessionProviderAdapter(
      createMacosSttAdapter()
    );

    await binding.adapter.startListening({
      route: localExecutionRoute,
      config: { audioSource: 'recording' },
      context: sessionContext,
    });

    await expect(binding.adapter.stop()).resolves.toEqual({
      events: [
        expect.objectContaining({
          phase: 'final',
          text: '停止时最终问题',
          context: sessionContext,
          segmentIdentity: {
            sessionId: sessionContext.sessionId,
            segmentId: 2,
            revision: 4,
          },
          raw: finalEvent,
        }),
      ],
    });
    expect(cancelMacosListening).not.toHaveBeenCalled();
  });

  it('在 Adapter 边界投影 macOS 累计改写，并保留公共分段身份', () => {
    const binding = createMacosSttSessionProviderAdapter(
      createMacosSttAdapter()
    );
    const project = binding.eventProjector;
    if (!project) throw new Error('macOS 事件投影器未装配');

    const partial = project({
      /** 中文：原生事件当前处于临时识别阶段。 */
      phase: 'partial',
      /** 中文：适配器会用原生快照投影覆盖该文本。 */
      text: '原始临时文本',
      /** 中文：事件沿用公共会话身份。 */
      context: sessionContext,
      /** 中文：原生 Speech 的第一版累计快照。 */
      raw: {
        sessionId: 'native-session-1',
        segmentId: 1,
        revision: 1,
        kind: 'partial' as const,
        text: '每层时间关联',
      },
      /** 中文：公共分段身份不能被原生内部会话 ID 替换。 */
      segmentIdentity: {
        sessionId: sessionContext.sessionId,
        segmentId: 1,
        revision: 1,
      },
    });
    const final = project({
      /** 中文：原生事件当前处于最终确认阶段。 */
      phase: 'final',
      /** 中文：适配器会用原生最终快照生成最终增量。 */
      text: '原始最终文本',
      /** 中文：最终事件仍属于同一个公共会话。 */
      context: sessionContext,
      /** 中文：原生 Speech 的确认快照。 */
      raw: {
        sessionId: 'native-session-1',
        segmentId: 1,
        revision: 2,
        kind: 'final' as const,
        text: '每层时间关联信息',
      },
      /** 中文：公共分段身份用于执行器去重和业务提交。 */
      segmentIdentity: {
        sessionId: sessionContext.sessionId,
        segmentId: 1,
        revision: 2,
      },
    });

    expect(partial).toMatchObject({
      phase: 'partial',
      text: '每层时间关联',
      segmentIdentity: {
        sessionId: sessionContext.sessionId,
        segmentId: 1,
        revision: 1,
      },
    });
    expect(final).toMatchObject({
      phase: 'final',
      text: '每层时间关联信息',
      segmentIdentity: {
        sessionId: sessionContext.sessionId,
        segmentId: 1,
        revision: 2,
      },
    });
    expect(
      project({
        /** 中文：重复最终事件不应再次进入公共执行器。 */
        phase: 'final',
        text: '重复文本',
        context: sessionContext,
        raw: {
          sessionId: 'native-session-1',
          segmentId: 1,
          revision: 3,
          kind: 'final' as const,
          text: '每层时间关联信息',
        },
        segmentIdentity: {
          sessionId: sessionContext.sessionId,
          segmentId: 1,
          revision: 3,
        },
      })
    ).toBeNull();
  });
});
