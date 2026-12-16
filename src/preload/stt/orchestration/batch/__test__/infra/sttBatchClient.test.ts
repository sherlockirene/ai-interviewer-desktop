// Unit tests for STT batch client control-plane orchestration.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SttAudioInput } from 'shared/stt/types';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttProviderAdapter } from 'preload/ai/request/stt/sttProviderAdapter';
import type { SttServerExecution } from 'preload/ai/request/stt/sttExecutionTypes';
import type {
  MeteredOperationDescriptor,
  MeteredControlPlane,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import { getSttProviderCapability } from 'shared/stt/providerCapabilities';
import {
  createSttBatchClient,
  type SttBatchClientConfig,
} from '../../infra/client';
import {
  createSttProviderRegistry,
} from '../../../../../ai/request/stt/sttProviderRegistry';
import { testSttProviderRegistry } from 'preload/ai/request/__test__/testkit/sttProviderRegistry.testkit';

const {
  reserveUsageIntentMock,
  authorizeEgressCallMock,
  reportEgressOutcomeMock,
  reportUsageSettleMock,
  cancelUsageIntentMock,
  transcribeMock,
  openAiTranscribeMock,
  createEgressRequestDigestMock,
} = vi.hoisted(() => ({
  reserveUsageIntentMock: vi.fn(),
  authorizeEgressCallMock: vi.fn(),
  reportEgressOutcomeMock: vi.fn(),
  reportUsageSettleMock: vi.fn(),
  cancelUsageIntentMock: vi.fn(),
  transcribeMock: vi.fn(),
  openAiTranscribeMock: vi.fn(),
  createEgressRequestDigestMock: vi.fn(() => 'digest-1'),
}));

vi.mock('../../../../../logger', () => ({
  preloadLogger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock('../../../../../ai/usage/aiUsageReserve', () => ({
  reserveUsageIntent: reserveUsageIntentMock,
}));

vi.mock('../../../../../ai/egress/aiEgressAuthorize', () => ({
  authorizeEgressCall: authorizeEgressCallMock,
}));

vi.mock('../../../../../ai/egress/aiEgressReport', () => ({
  reportEgressOutcome: reportEgressOutcomeMock,
}));

vi.mock('../../../../../ai/usage/aiUsageSettle', () => ({
  reportUsageSettle: reportUsageSettleMock,
}));

vi.mock('../../../../../ai/usage/aiUsageCancel', () => ({
  cancelUsageIntent: cancelUsageIntentMock,
}));

vi.mock('../../../../../ai/egress/aiEgressDigest', () => ({
  createEgressRequestDigest: createEgressRequestDigestMock,
}));

vi.mock('lib/stt/providers/TencentAsrSentenceProvider', () => ({
  TencentAsrSentenceProvider: vi.fn().mockImplementation(() => ({
    transcribe: transcribeMock,
  })),
}));

vi.mock('lib/stt/providers/OpenAiSttProvider', () => ({
  OpenAiSttProvider: vi.fn().mockImplementation(() => ({
    transcribe: openAiTranscribeMock,
  })),
}));

const input: SttAudioInput = {
  audio: new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]),
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  mimeType: 'audio/wav',
  source: 'system',
};

/**
 * 中文：创建 batch client 测试使用的冻结路由，保证 Provider 和来源只从请求路由读取。
 *
 * @param providerId 中文：本次测试使用的 STT Provider。
 * @param source 中文：本次测试使用 BYOK 还是 Server 来源。
 */
const createRoute = (
  /** 中文：测试请求冻结的 Provider。 */
  providerId: 'openai' | 'tencent-asr',
  /** 中文：测试请求冻结的执行来源。 */
  source: 'byok' | 'server',
  /** 中文：设置边界冻结的 Provider 专属参数；公共客户端不读取其字段。 */
  providerConfig?: Readonly<Record<string, unknown>>
): SttCapabilityRoute => {
  const resolvedProviderConfig =
    providerConfig ??
    (providerId === 'openai' && source === 'byok'
      ? {
          /** 中文：OpenAI BYOK 测试配置位于 Provider 专属 route 配置。 */
          apiKey: 'test-key',
          baseUrl: 'https://api.openai.com/v1',
        }
      : undefined);
  return Object.freeze({
    /** 中文：测试路由固定属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：测试请求冻结的 Provider。 */
    providerId,
    /** 中文：测试路由冻结 Provider 下的当前 STT 服务。 */
    serviceId:
      providerId === 'tencent-asr' ? 'tencent-sentence' : 'openai-window',
    /** 中文：当前测试服务采用单次请求执行形态。 */
    executionKind: 'unary',
    /** 中文：测试请求冻结的执行来源。 */
    source,
    /** 中文：Tencent 使用句窗模式，OpenAI 使用连续窗口模式。 */
    mode:
      providerId === 'tencent-asr'
        ? 'sentence_window_commit'
        : 'continuous_stream',
    /** 中文：Batch 测试冻结设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：Tencent 使用句级模型，OpenAI 使用 Whisper 模型。 */
    model: providerId === 'tencent-asr' ? 'SentenceRecognition' : 'whisper-1',
    /** 中文：测试请求的稳定选择身份。 */
    selectionKey: `stt:${providerId}:${source}`,
    /** 中文：测试不模拟设置阶段的自动降级。 */
    fallbackReason: null,
    ...(resolvedProviderConfig
      ? { providerConfig: Object.freeze({ ...resolvedProviderConfig }) }
      : {}),
  });
};

describe('createSttBatchClient (tencent-asr)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reserveUsageIntentMock.mockResolvedValue({
      usageIntentId: 'intent-1',
      traceId: 'trace-1',
    });
    authorizeEgressCallMock.mockResolvedValue({
      egressTicket: 'ticket-1',
      nonce: 'nonce-1',
      expiresAt: '2026-02-16T00:00:00.000Z',
      binding: {
        provider: 'real-tencent-asr',
        method: 'POST',
        path: '/',
        hash: 'hash-1',
        providerType: 'STT',
        providerId: 'real-tencent-asr',
        operation: 'onesentence',
        requestDigest: 'digest-1',
      },
      providerAuth: {
        delivery: 'none',
        authMode: 'tencent_tc3_temp',
        credentials: {
          tencentTemp: {
            tmpSecretId: 'tmp-id',
            tmpSecretKey: 'tmp-key',
            token: 'tmp-token',
            expiredAt: '2026-02-16T00:00:00.000Z',
            service: 'asr',
            region: 'ap-guangzhou',
            endpoint: 'asr.tencentcloudapi.com',
            action: 'SentenceRecognition',
            version: '2019-06-14',
          },
        },
      },
    });
    reportEgressOutcomeMock.mockResolvedValue({ ok: true });
    reportUsageSettleMock.mockResolvedValue({ ok: true, deferred: false });
    cancelUsageIntentMock.mockResolvedValue({ ok: true });
    transcribeMock.mockResolvedValue({
      text: 'partial result',
      providerRequestId: 'req-1',
      usageSeconds: 3,
    });
  });

  it('runs reserve-authorize-report-settle chain on success', async () => {
    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：测试显式注入生产装配根创建的 Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    const result = await client.transcribe(input);

    expect(result).toEqual({ text: 'partial result' });
    expect(reserveUsageIntentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        providerType: 'STT',
        providerId: 'real-tencent-asr',
        operation: 'onesentence',
        usageUnit: 'call',
        usageQuantity: 1,
      })
    );
    expect(authorizeEgressCallMock).toHaveBeenCalledWith(
      expect.objectContaining({
        providerType: 'STT',
        providerId: 'real-tencent-asr',
        operation: 'onesentence',
      })
    );
    expect(reportEgressOutcomeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        providerType: 'STT',
        providerId: 'real-tencent-asr',
        operation: 'onesentence',
        finishReason: 'success',
        evidenceLevel: 'strong',
      })
    );
    await vi.waitFor(() => {
      expect(reportUsageSettleMock).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: 'real-tencent-asr',
          finishReason: 'success',
          evidenceLevel: 'strong',
          usage: {
            unit: 'call',
            quantity: 1,
          },
        })
      );
    });
  });

  it('passes shared control-plane client through server Tencent lifecycle without audio payload', async () => {
    const controlPlaneClient = { request: vi.fn() };
    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：控制面回归使用同一份显式 Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
      controlPlaneClient,
    });

    await expect(client.transcribe(input)).resolves.toEqual({
      text: 'partial result',
    });

    expect(reserveUsageIntentMock).toHaveBeenCalledWith(
      expect.objectContaining({ controlPlaneClient })
    );
    expect(authorizeEgressCallMock).toHaveBeenCalledWith(
      expect.objectContaining({ controlPlaneClient })
    );
    expect(reportEgressOutcomeMock).toHaveBeenCalledWith(
      expect.objectContaining({ controlPlaneClient })
    );
    expect(reportUsageSettleMock).toHaveBeenCalledWith(
      expect.objectContaining({ controlPlaneClient })
    );
    expect(
      JSON.stringify([
        reserveUsageIntentMock.mock.calls,
        authorizeEgressCallMock.mock.calls,
        reportEgressOutcomeMock.mock.calls,
        reportUsageSettleMock.mock.calls,
      ])
    ).not.toContain('82,73,70,70');
  });

  it('Provider 网络失败也走报告和结算，不取消已授权用量', async () => {
    transcribeMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：Provider 失败回归使用显式 STT Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).rejects.toMatchObject({
      code: 'retryable',
      reason: 'network_unreachable',
    });
    expect(cancelUsageIntentMock).not.toHaveBeenCalled();
    expect(reportEgressOutcomeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'provider_call',
      })
    );
    expect(reportUsageSettleMock).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'provider_call',
      })
    );
  });

  it('fails fast when authorize response misses temporary credential', async () => {
    authorizeEgressCallMock.mockResolvedValueOnce({
      egressTicket: 'ticket-1',
      nonce: 'nonce-1',
      expiresAt: '2026-02-16T00:00:00.000Z',
      binding: {
        provider: 'real-tencent-asr',
        method: 'POST',
        path: '/',
        hash: 'hash-1',
        providerType: 'STT',
        providerId: 'real-tencent-asr',
        operation: 'onesentence',
        requestDigest: 'digest-1',
      },
      providerAuth: {
        delivery: 'none',
        authMode: 'none',
      },
    });

    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：凭证缺失回归使用显式 STT Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'tencent_egress_credentials_missing',
    });
    expect(transcribeMock).not.toHaveBeenCalled();
    expect(cancelUsageIntentMock).toHaveBeenCalledTimes(1);
    expect(reportUsageSettleMock).not.toHaveBeenCalled();
  });

  it('propagates ticket_expired when authorize fails before provider call', async () => {
    authorizeEgressCallMock.mockRejectedValueOnce({
      code: 'ticket_expired',
      reason: 'ticket_expired',
    });

    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：票据过期回归使用显式 STT Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).rejects.toMatchObject({
      code: 'ticket_expired',
      reason: 'ticket_expired',
    });
    expect(transcribeMock).not.toHaveBeenCalled();
    expect(reportEgressOutcomeMock).not.toHaveBeenCalled();
    expect(reportUsageSettleMock).not.toHaveBeenCalled();
    expect(cancelUsageIntentMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to settle when cancel fails after authorize failure', async () => {
    authorizeEgressCallMock.mockRejectedValueOnce({
      code: 'ticket_expired',
      reason: 'ticket_expired',
    });
    cancelUsageIntentMock.mockResolvedValueOnce({
      ok: false,
      error: { code: 'retryable', reason: 'usage_cancel_pending' },
    });

    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：取消收口回归使用显式 STT Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).rejects.toMatchObject({
      code: 'ticket_expired',
      reason: 'ticket_expired',
    });
    expect(cancelUsageIntentMock).toHaveBeenCalledTimes(1);
    expect(reportUsageSettleMock).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'control_plane',
      })
    );
  });

  it('reports cancelled and settles partial usage when provider aborts', async () => {
    const abortError = new Error('aborted');
    abortError.name = 'AbortError';
    transcribeMock.mockRejectedValueOnce(abortError);

    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：取消错误回归使用显式 STT Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).rejects.toMatchObject({
      code: 'retryable',
      reason: 'cancelled',
    });
    expect(reportEgressOutcomeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'cancelled',
        cancelReason: 'user_interrupt',
        evidenceLevel: 'weak',
      })
    );
    expect(reportUsageSettleMock).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'cancelled',
        cancelReason: 'user_interrupt',
        evidenceLevel: 'weak',
        usage: {
          unit: 'call',
          quantity: 1,
        },
      })
    );
  });

  it('reports and settles failed path for timeout-like provider error', async () => {
    transcribeMock.mockRejectedValueOnce({
      code: 'retryable',
      reason: 'timeout',
    });

    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：超时回归使用显式 STT Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).rejects.toMatchObject({
      code: 'retryable',
      reason: 'timeout',
    });
    expect(cancelUsageIntentMock).not.toHaveBeenCalled();
    expect(reportEgressOutcomeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        evidenceLevel: 'weak',
      })
    );
    expect(reportUsageSettleMock).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        evidenceLevel: 'weak',
        usage: {
          unit: 'call',
          quantity: 1,
        },
      })
    );
  });

  it('keeps success flow when report returns idempotency_conflict', async () => {
    reportEgressOutcomeMock.mockResolvedValueOnce({
      ok: false,
      error: {
        code: 'idempotency_conflict',
        reason: 'idempotency_conflict',
      },
    });

    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：结算证据回归使用显式 STT Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).resolves.toEqual({
      text: 'partial result',
    });
    await vi.waitFor(() => {
      expect(reportUsageSettleMock).toHaveBeenCalledWith(
        expect.objectContaining({
          finishReason: 'success',
          evidenceLevel: 'strong',
        })
      );
    });
  });

  it('returns the Provider result when a terminal settle error occurs after delivery', async () => {
    reportUsageSettleMock.mockResolvedValueOnce({
      ok: false,
      deferred: false,
      error: {
        code: 'provider_not_configured',
        reason: 'server_pricing_misconfigured',
      },
    });

    const client = createSttBatchClient({
      executionRoute: createRoute('tencent-asr', 'server'),
      /** 中文：价格配置回归使用显式 STT Registry。 */
      registry: testSttProviderRegistry,
      language: 'zh-CN',
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 60,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).resolves.toEqual({
      text: 'partial result',
    });
    await vi.waitFor(() => {
      expect(reportEgressOutcomeMock).toHaveBeenCalledTimes(1);
      expect(reportEgressOutcomeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          finishReason: 'success',
        })
      );
      expect(reportUsageSettleMock).toHaveBeenCalledTimes(1);
    });
    expect(cancelUsageIntentMock).not.toHaveBeenCalled();
  });
});

describe('createSttBatchClient (openai byok)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    openAiTranscribeMock.mockResolvedValue({ text: 'hello' });
  });

  it('rejects openai stt without an explicit byok api key', async () => {
    const client = createSttBatchClient({
      /** 中文：显式传入空 Provider 配置，验证缺少 BYOK 凭证的失败路径。 */
      executionRoute: createRoute('openai', 'byok', {}),
      /** 中文：BYOK 回归也必须显式提供运行时 Registry。 */
      registry: testSttProviderRegistry,
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'openai_stt_byok_key_required',
    });
    expect(openAiTranscribeMock).not.toHaveBeenCalled();
    expect(reserveUsageIntentMock).not.toHaveBeenCalled();
    expect(authorizeEgressCallMock).not.toHaveBeenCalled();
  });

  it('uses the shared runtime Registry instead of creating a private Provider path', async () => {
    const adapter: SttProviderAdapter = {
      /** 中文：验证批处理客户端消费调用方装配的统一适配器。 */
      providerId: 'openai',
      /** 中文：返回公共执行层可识别的统一文本结果。 */
      transcribe: vi.fn().mockResolvedValue({
        value: { text: 'shared-registry-result' },
      }),
    };
    const registry = {
      /** 中文：按冻结 Provider/Service 路由返回对应单次服务。 */
      resolve: vi.fn(() => ({
        providerId: 'openai',
        serviceId: 'openai-window',
        executionKind: 'unary' as const,
        supportedSources: ['byok'] as const,
        serverBillingKind: null,
        capability: getSttProviderCapability('openai').services[0]!,
        adapter,
      })),
    };

    const client = createSttBatchClient({
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
      registry,
      executionRoute: {
        domain: 'stt',
        providerId: 'openai',
        /** 中文：测试使用 OpenAI 当前窗口服务。 */
        serviceId: 'openai-window',
        /** 中文：OpenAI 当前窗口服务采用单次执行形态。 */
        executionKind: 'unary',
        source: 'byok',
        /** 中文：测试使用连续音频调度模式。 */
        mode: 'continuous_stream',
        /** 中文：测试路由冻结设备音频来源。 */
        audioSource: 'audio_device',
        model: 'whisper-1',
        selectionKey: 'stt:openai:byok:whisper-1',
        fallbackReason: null,
        /** 中文：测试适配器从不透明 Provider 配置读取连接参数。 */
        providerConfig: {
          apiKey: 'test-key',
          baseUrl: 'https://api.openai.com/v1',
        },
      },
    });

    await expect(client.transcribe(input)).resolves.toEqual({
      text: 'shared-registry-result',
    });
    expect(registry.resolve).toHaveBeenCalledWith({
      providerId: 'openai',
      serviceId: 'openai-window',
    });
    expect(openAiTranscribeMock).not.toHaveBeenCalled();
  });

  it('uses the Registry Server execution dependency and the shared unary entry', async () => {
    const serverExecution = {
      /** 中文：测试 Server 执行依赖复用本文件已有的公共计费替身。 */
      descriptor: {
        /** 中文：测试计费描述固定属于 STT 能力域。 */
        domain: 'stt',
        /** 中文：测试控制面使用统一 STT 类型标识。 */
        providerType: 'STT',
        /** 中文：测试 Server 执行依赖归属 Tencent Provider。 */
        providerId: 'real-tencent-asr',
        /** 中文：测试 Server 一句话操作。 */
        operation: 'onesentence',
        /** 中文：测试 Provider 出站使用直连模式。 */
        mode: 'direct',
        /** 中文：测试该执行依赖必须进入公共计费生命周期。 */
        isServerManaged: true,
        reserve: {
          /** 中文：测试按次预留一条调用用量。 */
          usageUnit: 'call',
          usageQuantity: 1,
          /** 中文：测试预留幂等键前缀。 */
          idempotencyKeyPrefix: 'stt-reserve',
        },
        authorize: {
          /** 中文：测试授权阶段使用固定请求摘要。 */
          requestDigest: 'test-digest',
        },
      } satisfies MeteredOperationDescriptor,
      /** 中文：测试控制面只提供公共生命周期所需的五个端口。 */
      controlPlane: {
        /** 中文：模拟创建一次 Server 用量预留。 */
        reserve: vi.fn(async () => ({
          usageIntentId: 'test-intent',
          traceId: 'test-trace',
        })),
        /** 中文：模拟签发 Provider 授权上下文。 */
        authorize: vi.fn(async () => ({
          egressTicket: 'test-ticket',
          nonce: 'test-nonce',
          expiresAt: new Date(Date.now() + 30_000).toISOString(),
          providerAuth: { delivery: 'none' as const },
        })),
        /** 中文：模拟上报 Provider 完成结果。 */
        report: vi.fn(async () => ({ ok: true })),
        /** 中文：模拟完成最终用量结算。 */
        settle: vi.fn(async () => ({ ok: true })),
        /** 中文：模拟取消未出站的预留。 */
        cancel: vi.fn(async () => ({ ok: true })),
      } satisfies MeteredControlPlane,
    } as SttServerExecution;
    const serverExecutionFactory = {
      /** 中文：Server 工厂属于 Tencent 一句话 Service，而不是 Provider 默认入口。 */
      providerId: 'tencent-asr',
      create: vi.fn(() => serverExecution),
    };
    const adapter: SttProviderAdapter = {
      /** 中文：Provider 协议适配器由公共 STT 执行器调用。 */
      providerId: 'tencent-asr',
      transcribe: vi.fn(async () => ({
        /** 中文：测试适配器返回统一领域结果，不暴露 Provider 客户端。 */
        value: {
          text: 'registry-server-result',
          segments: [],
          createdAt: Date.now(),
          source: input.source,
        },
      })),
    };
    const registry = {
      /** 中文：按冻结 Provider/Service 路由返回对应 Server 服务。 */
      resolve: vi.fn(() => ({
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        executionKind: 'unary' as const,
        supportedSources: ['server'] as const,
        serverBillingKind: 'per_request' as const,
        capability: getSttProviderCapability('tencent-asr').services[0]!,
        adapter,
        serverExecutionFactory,
      })),
    };

    const client = createSttBatchClient({
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
      registry,
      executionRoute: createRoute('tencent-asr', 'server'),
    });

    await expect(client.transcribe(input)).resolves.toEqual({
      text: 'registry-server-result',
    });
    expect(serverExecutionFactory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          route: expect.objectContaining({
            providerId: 'tencent-asr',
            serviceId: 'tencent-sentence',
            source: 'server',
          }),
        }),
      })
    );
    expect(adapter.transcribe).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          route: expect.objectContaining({ providerId: 'tencent-asr' }),
        }),
      })
    );
  });

  it('rejects an unknown Provider explicitly instead of selecting another protocol', () => {
    const route = {
      ...createRoute('openai', 'byok'),
      /** 中文：模拟设置路由中出现尚未注册的未来 Provider。 */
      providerId: 'future-stt-provider',
    } as unknown as SttCapabilityRoute;

    expect(() =>
      createSttBatchClient({
        executionRoute: route,
        /** 中文：未知 Provider 回归显式注入 Registry，验证查找失败不降级。 */
        registry: testSttProviderRegistry,
        reserveApiBaseUrl: 'http://localhost:8787',
        reserveAmount: 1,
        reserveExpiresInSeconds: 300,
      })
    ).toThrow('Unsupported STT service: future-stt-provider:openai-window');
  });

  it('优先使用冻结 Route 的模式，不读取 Provider 默认模式', async () => {
    const transcribe = vi.fn().mockResolvedValue({
      value: { text: 'route-mode-result' },
    });
    const adapter: SttProviderAdapter = {
      /** 中文：测试适配器返回统一的单次转写结果。 */
      providerId: 'openai',
      transcribe,
    };
    const providerCapability = getSttProviderCapability('openai');
    const serviceCapability = {
      ...providerCapability.services[0]!,
      /** 中文：测试服务同时声明两种模式，隔离默认值读取问题。 */
      supportedModes: ['continuous_stream', 'sentence_window_commit'] as const,
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 仍然只有一个显式注册标识。 */
        providerId: 'openai',
        services: [
          {
            /** 中文：Service 与测试适配器属于同一 Provider。 */
            providerId: 'openai',
            /** 中文：测试使用 OpenAI 当前窗口服务。 */
            serviceId: 'openai-window',
            /** 中文：OpenAI 当前窗口服务采用单次执行形态。 */
            executionKind: 'unary',
            /** 中文：测试服务允许 BYOK 来源。 */
            supportedSources: ['byok'],
            /** 中文：测试服务按服务能力声明允许的模式运行。 */
            capability: serviceCapability,
            /** 中文：测试服务不进入 Server 会话计费。 */
            serverBillingKind: null,
            /** 中文：测试服务绑定唯一协议适配器。 */
            adapter,
          },
        ],
      },
    ]);
    const route = createRoute('openai', 'byok');
    const config: SttBatchClientConfig = {
      /** 中文：测试使用冻结的 OpenAI Service Route。 */
      executionRoute: route,
      registry,
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    };
    const client = createSttBatchClient(config);

    await expect(client.transcribe(input)).resolves.toEqual({
      text: 'route-mode-result',
    });
    expect(adapter.transcribe).toHaveBeenCalledTimes(1);
    expect(transcribe.mock.calls[0]?.[0].request.mode).toBe(
      'continuous_stream'
    );
  });

  it('本地 unary 模型通过公共单次执行入口且不进入 Server 计费', async () => {
    const localTranscribe = vi.fn().mockResolvedValue({
      /** 中文：本地模型返回公共执行层可识别的统一结果。 */
      value: { text: 'local-whisper-result' },
    });
    const localAdapter: SttProviderAdapter = {
      /** 中文：本地 Whisper 按音频窗口执行，不携带 Server 凭证。 */
      providerId: 'local-whisper',
      transcribe: localTranscribe,
    };
    const capability = {
      ...getSttProviderCapability('openai').services[0]!,
      /** 中文：测试本地模型的单次执行形态。 */
      serviceId: 'local-whisper-window',
      executionKind: 'unary' as const,
      /** 中文：本地模型只允许 local 来源。 */
      supportedSources: ['local'] as const,
      /** 中文：本地模型不进入 Server 计费。 */
      serverBillingKind: null,
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Provider 只注册一个本地单次 Service。 */
        providerId: 'local-whisper',
        services: [
          {
            /** 中文：Service 与本地 Adapter 使用同一 Provider 标识。 */
            providerId: 'local-whisper',
            /** 中文：本地 Whisper 单次 Service 的稳定标识。 */
            serviceId: 'local-whisper-window',
            /** 中文：请求一次完整音频窗口并等待结果。 */
            executionKind: 'unary',
            /** 中文：本次测试只允许本地来源。 */
            supportedSources: ['local'],
            /** 中文：能力声明与运行时 Service 保持一致。 */
            capability,
            /** 中文：本地服务没有 Server 计费。 */
            serverBillingKind: null,
            /** 中文：绑定本地模型协议 Adapter。 */
            adapter: localAdapter,
          },
        ],
      },
    ]);
    const client = createSttBatchClient({
      /** 中文：冻结本地模型的 unary Route。 */
      executionRoute: Object.freeze({
        domain: 'stt',
        providerId: 'local-whisper',
        serviceId: 'local-whisper-window',
        executionKind: 'unary',
        mode: 'continuous_stream',
        /** 中文：本地文件测试冻结保存音频来源。 */
        audioSource: 'recording',
        source: 'local',
        model: 'base',
        selectionKey: 'stt:local-whisper:local:base:local-whisper-window',
        fallbackReason: null,
      }),
      /** 中文：注入与生产相同的共享 Registry 结构。 */
      registry,
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });

    await expect(client.transcribe(input)).resolves.toEqual({
      text: 'local-whisper-result',
    });
    expect(localTranscribe).toHaveBeenCalledOnce();
    expect(reserveUsageIntentMock).not.toHaveBeenCalled();
    expect(authorizeEgressCallMock).not.toHaveBeenCalled();
  });

  it('在公共单次客户端创建阶段拒绝不支持的来源且不调用 Adapter', () => {
    const localTranscribe = vi.fn();
    const localAdapter: SttProviderAdapter = {
      /** 中文：测试适配器不应收到非法来源的请求。 */
      providerId: 'local-whisper',
      transcribe: localTranscribe,
    };
    const capability = {
      ...getSttProviderCapability('openai').services[0]!,
      /** 中文：测试本地模型只允许 local 来源。 */
      serviceId: 'local-whisper-window',
      executionKind: 'unary' as const,
      supportedSources: ['local'] as const,
      /** 中文：本地模型不进入 Server 计费。 */
      serverBillingKind: null,
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试 Registry 只装配本地单次 Service。 */
        providerId: 'local-whisper',
        services: [
          {
            /** 中文：Service 与 Adapter 归属同一 Provider。 */
            providerId: 'local-whisper',
            /** 中文：本地单次 Service 的稳定标识。 */
            serviceId: 'local-whisper-window',
            /** 中文：非法测试仍声明 unary 执行形态。 */
            executionKind: 'unary',
            /** 中文：Service 能力拒绝 BYOK 来源。 */
            supportedSources: ['local'],
            /** 中文：能力描述和运行时注册保持一致。 */
            capability,
            /** 中文：本地服务没有 Server 计费工厂。 */
            serverBillingKind: null,
            /** 中文：绑定本地模型协议 Adapter。 */
            adapter: localAdapter,
          },
        ],
      },
    ]);

    let error: unknown;
    try {
      createSttBatchClient({
        /** 中文：故意使用 Service 不支持的 BYOK 来源。 */
        executionRoute: Object.freeze({
          domain: 'stt',
          providerId: 'local-whisper',
          serviceId: 'local-whisper-window',
          executionKind: 'unary',
          mode: 'continuous_stream',
          /** 中文：非法来源测试仍冻结保存音频来源。 */
          audioSource: 'recording',
          source: 'byok',
          model: 'base',
          selectionKey: 'stt:local-whisper:byok:base:local-whisper-window',
          fallbackReason: null,
        }),
        /** 中文：注入测试 Registry，避免读取默认设置。 */
        registry,
        reserveApiBaseUrl: 'http://localhost:8787',
        reserveAmount: 1,
        reserveExpiresInSeconds: 300,
      });
    } catch (caught) {
      error = caught;
    }

    expect(error).toMatchObject({
      /** 中文：非法来源属于配置/能力错误，不应伪装为网络失败。 */
      code: 'provider_not_configured',
      /** 中文：错误原因稳定表达来源与 Service 能力不匹配。 */
      reason: 'stt_execution_source_unsupported',
    });
    expect(localTranscribe).not.toHaveBeenCalled();
  });
});
