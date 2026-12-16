import { describe, expect, it, vi } from 'vitest';
import type {
  SttLocalProviderSessionEvent,
  SttLocalSessionAdapter,
} from '../sttProviderAdapter';
import { encodeWav } from 'lib/audio/recording/encodeWav';
import type {
  SttExecutionDependencies,
  SttExecutionRequest,
  SttSessionContext,
} from '../sttExecutionTypes';
import type { SttServiceDefinition } from '../sttProviderRegistry';
import type { SttTextProjector } from '../sttTextProjector';
import { createSttLocalSessionProvider } from '../sttLocalSessionProvider';

describe('sttLocalSessionProvider', () => {
  it('将本地 Adapter 事件投影为公共会话事件并复用真实停止动作', async () => {
    let providerListener:
      | ((event: SttLocalProviderSessionEvent) => void)
      | undefined;
    const adapter: SttLocalSessionAdapter = {
      /** 中文：测试本地适配器声明其 Provider 归属。 */
      providerId: 'local-test',
      /** 中文：测试适配器记录公共会话启动参数。 */
      startListening: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试适配器接收公共音频片段。 */
      sendAudio: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试适配器向公共包装层发送归一化事件。 */
      onEvent: vi.fn(listener => {
        providerListener = listener;
        return () => {
          providerListener = undefined;
        };
      }),
      /** 中文：测试适配器在停止响应中补交迟到的最终事件。 */
      stop: vi.fn().mockResolvedValue({
        events: [
          {
            /** 中文：停止阶段补交的最终事件必须进入同一公共会话。 */
            phase: 'final',
            text: '停止时最终文本',
            context: {
              sessionGeneration: 2,
              scopeKey: 'local-scope',
              sessionId: 'local-session-1',
            },
            segmentIdentity: {
              sessionId: 'local-session-1',
              segmentId: 1,
              revision: 2,
            },
          },
        ],
      } as unknown),
    };
    const route = {
      domain: 'stt' as const,
      providerId: 'local-test',
      serviceId: 'local-session',
      executionKind: 'local_session' as const,
      mode: 'continuous_stream' as const,
      audioSource: 'recording' as const,
      source: 'local' as const,
      selectionKey: 'stt:local-test:local:local-session:recording',
      fallbackReason: null,
    };
    const request = {
      requestId: 'local-request-1',
      mode: 'continuous_stream' as const,
      route,
    } as SttExecutionRequest;
    const sessionContext: SttSessionContext = {
      route,
      scopeKey: 'local-scope',
      generation: 2,
      sessionId: 'local-session-1',
    };
    const service = {
      providerId: 'local-test',
      serviceId: 'local-session',
      executionKind: 'local_session',
      supportedSources: ['local'],
      serverBillingKind: null,
      capability: {
        serviceId: 'local-session',
        executionKind: 'local_session',
        supportedSources: ['local'],
        supportedModes: ['continuous_stream'],
        textNormalization: {
          partialTextIsCumulative: false,
          finalTextIsCumulative: false,
        },
        maxAudioBytes: 1024,
      },
      sessionAdapter: adapter,
    } as unknown as SttServiceDefinition;
    const textProjector: SttTextProjector = {
      /** 中文：测试投影器保留适配器已经归一化的文本。 */
      project: vi.fn(input => ({ text: input.text })),
      /** 中文：测试投影器支持会话边界重置。 */
      reset: vi.fn(),
    };
    const initialAudio: SttExecutionRequest['audio'] = {
      /** 中文：测试会话打开阶段使用空音频占位。 */
      audio: new Uint8Array(),
      /** 中文：测试输入使用统一 PCM 格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试输入使用 WAV 协议。 */
      mimeType: 'audio/wav',
      /** 中文：测试输入来自设备。 */
      source: 'device',
    };
    const provider = await createSttLocalSessionProvider({
      request,
      service,
      sessionContext,
      initialAudio,
      textProjector,
      dependencies: {} as SttExecutionDependencies,
    });
    const onEvent = vi.fn();

    expect(adapter.startListening).toHaveBeenCalledWith(
      expect.objectContaining({
        /** 中文：音频证据回放必须把冻结路由的录音来源传给本地 Adapter。 */
        config: expect.objectContaining({ audioSource: 'recording' }),
      })
    );

    providerListener?.({
      /** 中文：测试本地 Provider 交付一个带会话身份的 partial。 */
      phase: 'partial',
      text: '候选答案',
      context: {
        sessionGeneration: sessionContext.generation,
        scopeKey: sessionContext.scopeKey,
        sessionId: sessionContext.sessionId,
      },
    });
    provider.onEvent(onEvent);

    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        phase: 'partial',
        value: expect.objectContaining({ text: '候选答案' }),
      })
    );
    expect(onEvent).toHaveBeenCalledTimes(1);
    const result = await provider.stop();
    expect(adapter.stop).toHaveBeenCalledTimes(1);
    expect(result.value?.text).toBe('停止时最终文本');
  });

  it('停止本地会话时汇总多个最终分段而不是只返回最后一句', async () => {
    let providerListener:
      | ((event: SttLocalProviderSessionEvent) => void)
      | undefined;
    const adapter: SttLocalSessionAdapter = {
      /** 中文：测试本地模型适配器的 Provider 标识。 */
      providerId: 'local-test',
      /** 中文：测试适配器记录启动动作。 */
      startListening: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试适配器接收公共音频。 */
      sendAudio: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试适配器向公共层发送多个最终分段。 */
      onEvent: vi.fn(listener => {
        providerListener = listener;
        return () => {
          providerListener = undefined;
        };
      }),
      /** 中文：测试适配器记录停止动作。 */
      stop: vi.fn().mockResolvedValue(undefined),
    };
    const route = {
      domain: 'stt' as const,
      providerId: 'local-test',
      serviceId: 'local-session',
      executionKind: 'local_session' as const,
      mode: 'continuous_stream' as const,
      audioSource: 'recording' as const,
      source: 'local' as const,
      selectionKey: 'stt:local-test:local:local-session:recording',
      fallbackReason: null,
    };
    const sessionContext: SttSessionContext = {
      /** 中文：多个最终分段共享同一个会话身份。 */
      route,
      scopeKey: 'local-scope-full-transcript',
      generation: 4,
      sessionId: 'local-session-full-transcript',
    };
    const service = {
      providerId: 'local-test',
      serviceId: 'local-session',
      executionKind: 'local_session',
      supportedSources: ['local'],
      serverBillingKind: null,
      capability: {
        serviceId: 'local-session',
        executionKind: 'local_session',
        supportedSources: ['local'],
        supportedModes: ['continuous_stream'],
        textNormalization: {
          partialTextIsCumulative: false,
          finalTextIsCumulative: false,
        },
        maxAudioBytes: 1024,
      },
      sessionAdapter: adapter,
    } as unknown as SttServiceDefinition;
    const provider = await createSttLocalSessionProvider({
      request: {
        requestId: 'local-request-full-transcript',
        mode: 'continuous_stream',
        route,
      } as SttExecutionRequest,
      service,
      sessionContext,
      initialAudio: {
        /** 中文：测试会话初始化不需要实际音频。 */
        audio: new Uint8Array(),
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        /** 中文：录音回放在公共音频输入中仍使用 device 物理来源字段。 */
        source: 'device',
      },
      textProjector: {
        /** 中文：测试投影器保留本地 Adapter 的最终文本。 */
        project: vi.fn(input => ({ text: input.text })),
        /** 中文：测试投影器支持会话边界重置。 */
        reset: vi.fn(),
      },
      dependencies: {} as SttExecutionDependencies,
    });

    providerListener?.({
      /** 中文：第一句最终结果必须进入完整转写。 */
      phase: 'final',
      text: '第一句',
      context: {
        sessionGeneration: sessionContext.generation,
        scopeKey: sessionContext.scopeKey,
        sessionId: sessionContext.sessionId,
      },
    });
    providerListener?.({
      /** 中文：第二句最终结果不能覆盖第一句。 */
      phase: 'final',
      text: '第二句',
      context: {
        sessionGeneration: sessionContext.generation,
        scopeKey: sessionContext.scopeKey,
        sessionId: sessionContext.sessionId,
      },
    });

    const result = await provider.stop();

    expect(result.value?.text).toBe('第一句\n第二句');
  });

  it('把绕过公共运行时的本地 Session 输入也归一化为 16k 单声道', async () => {
    let providerListener:
      | ((event: SttLocalProviderSessionEvent) => void)
      | undefined;
    const adapter: SttLocalSessionAdapter = {
      /** 中文：测试本地模型适配器的启动和音频接收端口。 */
      providerId: 'local-test',
      startListening: vi.fn().mockResolvedValue(undefined),
      sendAudio: vi.fn().mockResolvedValue(undefined),
      onEvent: vi.fn(listener => {
        providerListener = listener;
        return () => {
          providerListener = undefined;
        };
      }),
      stop: vi.fn().mockResolvedValue(undefined),
    };
    const route = {
      domain: 'stt' as const,
      providerId: 'local-test',
      serviceId: 'local-session',
      executionKind: 'local_session' as const,
      mode: 'continuous_stream' as const,
      audioSource: 'audio_device' as const,
      source: 'local' as const,
      selectionKey: 'stt:local-test:local:local-session',
      fallbackReason: null,
    };
    const request = {
      requestId: 'local-request-normalize',
      mode: 'continuous_stream' as const,
      route,
    } as SttExecutionRequest;
    const sessionContext: SttSessionContext = {
      /** 中文：本地模型输入归一化测试的会话身份。 */
      route,
      scopeKey: 'local-scope-normalize',
      generation: 3,
      sessionId: 'local-session-normalize',
    };
    const service = {
      providerId: 'local-test',
      serviceId: 'local-session',
      executionKind: 'local_session',
      supportedSources: ['local'],
      serverBillingKind: null,
      capability: {
        serviceId: 'local-session',
        executionKind: 'local_session',
        supportedSources: ['local'],
        supportedModes: ['continuous_stream'],
        textNormalization: {
          partialTextIsCumulative: false,
          finalTextIsCumulative: false,
        },
        maxAudioBytes: 1024,
      },
      sessionAdapter: adapter,
    } as unknown as SttServiceDefinition;
    const initialAudio: SttExecutionRequest['audio'] = {
      /** 中文：本地 Session 启动占位不携带实际音频。 */
      audio: new Uint8Array(),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav',
      source: 'device',
    };
    const provider = await createSttLocalSessionProvider({
      request,
      service,
      sessionContext,
      initialAudio,
      textProjector: {
        project: vi.fn(input => ({ text: input.text })),
        reset: vi.fn(),
      },
      dependencies: {} as SttExecutionDependencies,
    });

    await provider.send({
      /** 中文：模拟本地模型绕过 streaming runtime 收到的双声道音频。 */
      audio: encodeWav(
        new Int16Array([1_000, -1_000, 2_000, 0, 3_000, 1_000, 4_000, 2_000]),
        { sampleRate: 32_000, channels: 2, bitDepth: 16 }
      ),
      format: { sampleRate: 32_000, channels: 2, bitDepth: 16 },
      mimeType: 'audio/wav',
      source: 'device',
      audioSource: 'audio_device',
    });

    expect(adapter.sendAudio).toHaveBeenCalledWith(
      expect.objectContaining({
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      })
    );
    expect(providerListener).toBeDefined();
    await provider.cancel();
  });
});
