import { describe, expect, it, vi } from 'vitest';
import type { SttAudioInput, SttProvider, SttTranscript } from 'shared/stt/types';
import {
  createOpenAiSttAdapter,
  type OpenAiSttProviderFactory,
} from '../stt/openAiSttAdapter';
import {
  createTencentSttAdapter,
  type TencentSttProviderFactory,
} from '../stt/tencentSttAdapter';
import {
  createSttExecutionSelectionKey,
  type SttExecutionRequest,
  type SttExecutionRoute,
} from '../stt/sttExecutionTypes';

const audio: SttAudioInput = {
  /** 中文：测试用音频输入，验证 Adapter 原样转交音频。 */
  audio: new Uint8Array([1, 2, 3]),
  /** 中文：测试音频格式。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  /** 中文：统一音频 MIME 类型。 */
  mimeType: 'audio/wav',
  /** 中文：音频来源。 */
  source: 'system',
};

const createContext = (
  /** 中文：本次测试所选的来源和 Provider。 */
  input: Pick<SttExecutionRequest['route'], 'providerId' | 'source'>
) => ({
  /** 中文：统一 STT 能力域。 */
  domain: 'stt' as const,
  /** 中文：测试阶段名称。 */
  operation: 'transcribe_final',
  /** 中文：冻结后的 Provider 标识。 */
  providerId: input.providerId,
  /** 中文：测试使用的模型。 */
  model: 'test-model',
  /** 中文：冻结后的请求来源。 */
  source: input.source,
  /** 中文：测试请求关联键。 */
  requestKey: 'stt-adapter-test',
  /** 中文：测试上下文没有额外会话隔离。 */
  scopeKey: undefined,
  /** 中文：测试没有取消信号。 */
  signal: undefined,
});

const request = (
  /** 中文：构造测试请求时覆盖的 Provider 路由。 */
  route: Omit<
    SttExecutionRoute,
    | 'domain'
    | 'selectionKey'
    | 'fallbackReason'
    | 'serviceId'
    | 'executionKind'
    | 'mode'
    | 'audioSource'
  >
): SttExecutionRequest => ({
  requestId: 'stt-adapter-request',
  mode: 'continuous_stream',
  operation: 'final',
  route: {
    ...route,
    /** 中文：测试请求统一使用 STT 能力域标识。 */
    domain: 'stt',
    /** 中文：测试路由按 Provider 选择当前已注册的 STT 服务。 */
    serviceId:
      route.providerId === 'tencent-asr' ? 'tencent-sentence' : 'openai-window',
    /** 中文：当前内置云端服务均以单次请求执行。 */
    executionKind: 'unary',
    /** 中文：Tencent 使用句窗模式，OpenAI 使用连续窗口模式。 */
    mode:
      route.providerId === 'tencent-asr'
        ? 'sentence_window_commit'
        : 'continuous_stream',
    /** 中文：Adapter 测试统一冻结设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：测试路由的 Provider/source/model 组成稳定选择身份。 */
    selectionKey: createSttExecutionSelectionKey(
      route.providerId,
      route.source,
      route.model,
      route.providerId === 'tencent-asr' ? 'tencent-sentence' : 'openai-window'
    ),
    /** 中文：测试路由没有发生设置层降级。 */
    fallbackReason: null,
  },
  audio,
});

const createProvider = (
  /** 中文：测试 Provider 返回的原始 STT 结果。 */
  result: { text?: string; providerRequestId?: string; usageSeconds?: number }
): SttProvider => ({
  transcribe: vi.fn(async input => ({
    ...result,
    /** 中文：测试确认原始 Provider 收到同一份音频输入。 */
    source: input.source,
  })),
});

describe('STT Provider Adapter', () => {
  it('各 Provider 通过同一个通用端口校验凭证', async () => {
    const openAiAdapter = createOpenAiSttAdapter();
    await expect(
      openAiAdapter.validateCredentials?.({
        /** 中文：通用校验请求固定携带 Provider 身份。 */
        providerId: 'openai',
        /** 中文：通用校验请求固定携带具体 Service 身份。 */
        serviceId: 'openai-window',
        /** 中文：测试校验用户自己的 BYOK 凭证。 */
        source: 'byok',
        /** 中文：字段由 OpenAI Adapter 解释，公共校验器不拆解。 */
        credentials: { apiKey: 'openai-key' },
      })
    ).resolves.toEqual({ ok: true });

    const tencentAdapter = createTencentSttAdapter();
    await expect(
      tencentAdapter.validateCredentials?.({
        /** 中文：通用校验请求固定携带 Tencent Provider 身份。 */
        providerId: 'tencent-asr',
        /** 中文：通用校验请求固定携带 Tencent 一句话 Service 身份。 */
        serviceId: 'tencent-sentence',
        /** 中文：测试校验用户自己的 BYOK 凭证。 */
        source: 'byok',
        /** 中文：不完整凭证由 Tencent Adapter 映射为配置错误。 */
        credentials: { secretId: '', secretKey: '' },
      })
    ).resolves.toMatchObject({
      ok: false,
      error: { code: 'provider_not_configured' },
    });
  });

  it('OpenAI Adapter 将原始结果归一化为公共转写结果', async () => {
    const provider = createProvider({
      text: 'openai text',
      providerRequestId: 'openai-request-1',
    });
    const createProviderMock: OpenAiSttProviderFactory = vi.fn(() => provider);
    const adapter = createOpenAiSttAdapter({
      createProvider: createProviderMock,
    });

    const result = await adapter.transcribe({
      request: request({
        providerId: 'openai',
        source: 'byok',
        model: 'whisper-1',
        providerConfig: {
          apiKey: 'openai-key',
          baseUrl: 'https://provider.example/v1',
        },
        language: 'zh',
      }),
      context: createContext({ providerId: 'openai', source: 'byok' }),
    });

    expect(createProviderMock).toHaveBeenCalledWith({
      apiKey: 'openai-key',
      model: 'whisper-1',
      baseUrl: 'https://provider.example/v1',
      language: 'zh',
      signal: undefined,
    });
    expect(result).toEqual({
      value: expect.objectContaining({
        text: 'openai text',
        segments: [],
        source: 'system',
      }),
      providerRequestId: 'openai-request-1',
    });
  });

  it('OpenAI Server 路由从公共授权上下文读取凭证', async () => {
    const provider = createProvider({ text: 'server text' });
    const createProviderMock: OpenAiSttProviderFactory = vi.fn(() => provider);
    const adapter = createOpenAiSttAdapter({
      createProvider: createProviderMock,
    });

    await adapter.transcribe({
      request: request({
        providerId: 'openai',
        source: 'server',
        model: 'whisper-1',
      }),
      context: {
        ...createContext({ providerId: 'openai', source: 'server' }),
        authorize: {
          egressTicket: 'ticket-1',
          nonce: 'nonce-1',
          expiresAt: '2026-09-02T00:00:00.000Z',
          providerAuth: {
            delivery: 'headers',
            headers: { Authorization: 'Bearer server-key' },
          },
        },
      },
    });

    expect(createProviderMock).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'server-key',
      })
    );
  });

  it('OpenAI BYOK 只从 Provider 专属 route 配置读取凭证和地址', async () => {
    const provider = createProvider({ text: 'settings-configured text' });
    const createProviderMock: OpenAiSttProviderFactory = vi.fn(() => provider);
    const adapter = createOpenAiSttAdapter({
      createProvider: createProviderMock,
    });

    await adapter.transcribe({
      request: request({
        providerId: 'openai',
        source: 'byok',
        model: 'whisper-1',
        providerConfig: {
          apiKey: 'settings-openai-key',
          baseUrl: 'https://settings.example/v1',
        },
      }),
      context: createContext({ providerId: 'openai', source: 'byok' }),
    });

    expect(createProviderMock).toHaveBeenCalledWith({
      apiKey: 'settings-openai-key',
      model: 'whisper-1',
      baseUrl: 'https://settings.example/v1',
      language: undefined,
      signal: undefined,
    });
  });

  it('Tencent Adapter 从 BYOK 路由构造凭证，输出与 OpenAI 相同的领域结果', async () => {
    const provider = createProvider({
      text: 'tencent text',
      providerRequestId: 'tencent-request-1',
      usageSeconds: 2,
    });
    const createProviderMock: TencentSttProviderFactory = vi.fn(() => provider);
    const adapter = createTencentSttAdapter({
      createProvider: createProviderMock,
    });

    const result = await adapter.transcribe({
      request: {
        ...request({
          providerId: 'tencent-asr',
          source: 'byok',
          language: 'zh-CN',
          providerConfig: {
            secretId: 'AKID-test',
            secretKey: 'tencent-secret-key-123456789012345',
          },
        }),
        mode: 'sentence_window_commit',
      },
      context: createContext({ providerId: 'tencent-asr', source: 'byok' }),
    });

    expect(createProviderMock).toHaveBeenCalledWith(
      expect.objectContaining({
        language: 'zh-CN',
        signal: undefined,
        credential: expect.objectContaining({
          tmpSecretId: 'AKID-test',
          tmpSecretKey: 'tencent-secret-key-123456789012345',
          service: 'asr',
          action: 'SentenceRecognition',
        }),
      })
    );
    expect(result).toEqual({
      value: expect.objectContaining({
        text: 'tencent text',
        segments: [],
        source: 'system',
      }),
      providerRequestId: 'tencent-request-1',
      usage: { seconds: 2 },
    });
  });

  it('Tencent Adapter 从 Server 授权上下文读取临时凭证，不读取设置状态', async () => {
    const provider = createProvider({ text: 'server text' });
    const createProviderMock: TencentSttProviderFactory = vi.fn(() => provider);
    const adapter = createTencentSttAdapter({
      createProvider: createProviderMock,
    });

    await adapter.transcribe({
      request: {
        ...request({ providerId: 'tencent-asr', source: 'server' }),
        mode: 'sentence_window_commit',
      },
      context: {
        ...createContext({ providerId: 'tencent-asr', source: 'server' }),
        authorize: {
          egressTicket: 'ticket-1',
          nonce: 'nonce-1',
          expiresAt: '2026-09-02T00:00:00.000Z',
          providerAuth: {
            delivery: 'none',
            authMode: 'tencent_tc3_temp',
            credentials: {
              tencentTemp: {
                tmpSecretId: 'tmp-id',
                tmpSecretKey: 'tmp-key',
                token: 'tmp-token',
                expiredAt: '2026-09-02T00:00:00.000Z',
                service: 'asr',
                region: 'ap-shanghai',
                endpoint: 'asr.tencentcloudapi.com',
                action: 'SentenceRecognition',
                version: '2019-06-14',
              },
            },
          },
        },
      },
    });

    expect(createProviderMock).toHaveBeenCalledWith(
      expect.objectContaining({
        credential: expect.objectContaining({
          tmpSecretId: 'tmp-id',
          tmpSecretKey: 'tmp-key',
        }),
      })
    );
  });

  it('Provider 返回空文本时仍保留归一化结果，不由 Adapter 伪造内容', async () => {
    const provider = createProvider({ text: '' });
    const adapter = createOpenAiSttAdapter({
      createProvider: () => provider,
    });

    const result = await adapter.transcribe({
      request: request({
        providerId: 'openai',
        source: 'byok',
        providerConfig: { apiKey: 'openai-key' },
      }),
      context: createContext({ providerId: 'openai', source: 'byok' }),
    });

    expect((result.value as SttTranscript).text).toBe('');
  });
});
